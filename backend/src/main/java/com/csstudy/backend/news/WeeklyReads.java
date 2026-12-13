package com.csstudy.backend.news;

import com.csstudy.backend.service.MattermostService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// "이번 주 읽을거리": 매주 한 번 LLM이 지난 일주일 기술블로그 글 중 취업 준비에 도움 될 글을 고르고 한 줄 이유를 붙인다.
// 고른 결과는 DB에 두고 화면은 읽기만 한다(사이트가 열릴 때마다 LLM을 부르지 않는다).
// 키가 없거나 호출이 실패하거나 고른 글이 3개보다 적으면 저장하지 않고, 화면은 지금처럼 최신 글을 보여 준다
@Slf4j
@Service
public class WeeklyReads {

    static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    static final int PICKS = 5;
    static final int MIN_PICKS = 3;
    static final int MAX_CANDIDATES = 60;
    static final int PER_COMPANY = 2;
    // 이 요일부터는 이번 주에 나온 글로 한 번 다시 고른다
    static final DayOfWeek MIDWEEK = DayOfWeek.THURSDAY;

    private final NewsArticleRepository articles;
    private final WeeklyPickRepository picks;
    private final ReadsCurator curator;
    private final MattermostService mattermost;
    private final TransactionTemplate tx;
    private final NewsHidden hidden;

    public WeeklyReads(NewsArticleRepository articles, WeeklyPickRepository picks, ReadsCurator curator,
                       MattermostService mattermost, TransactionTemplate tx, NewsHidden hidden) {
        this.hidden = hidden;
        this.articles = articles;
        this.picks = picks;
        this.curator = curator;
        this.mattermost = mattermost;
        this.tx = tx;
    }

    public record Item(Long id, String company, String source, String title, String url, String summary, Instant publishedAt,
                       String imageUrl, String reason, List<String> topics) {}

    /** 그 주 월요일(한국 시간) */
    public static LocalDate weekOf(Instant now) {
        return LocalDate.ofInstant(now, SEOUL).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    /**
     * 이번 주 추천이 아직 없으면 고른다. 새로 저장했으면 true.
     * 월요일에 고른 추천은 지난주 글이라 주 후반에는 오래돼 보인다. 그래서 목요일부터는 고른 글이 모두 이번 주 전에 나온 글이고
     * 이번 주에 새 글이 충분히 나왔으면, 이번 주 글에서 한 번 다시 고른다(다시 고른 뒤에는 이번 주 글이 들어 있어 더 부르지 않는다)
     */
    public boolean refreshIfMissing(Instant now) {
        LocalDate week = weekOf(now);
        if (!picks.existsByWeekStart(week)) return refresh(week, now);
        if (LocalDate.ofInstant(now, SEOUL).getDayOfWeek().getValue() < MIDWEEK.getValue()) return false;
        Instant weekStart = week.atStartOfDay(SEOUL).toInstant();
        List<Long> picked = picks.findByWeekStartOrderByRankAsc(week).stream().map(WeeklyPick::getArticleId).toList();
        boolean fresh = articles.findAllById(picked).stream().anyMatch(a -> a.getPublishedAt() != null && !a.getPublishedAt().isBefore(weekStart));
        if (fresh || !curator.available()) return false;
        List<NewsArticle> pool = recent(now, Duration.between(weekStart, now));
        return pool.size() >= MIN_PICKS && store(week, pool);
    }

    public boolean refresh(LocalDate week, Instant now) {
        if (!curator.available()) return false;
        List<NewsArticle> pool = recent(now, Duration.ofDays(7));
        if (pool.size() < MIN_PICKS) pool = recent(now, Duration.ofDays(14));
        // 지난주에 이미 추천한 글은 빼고 고른다(그러고도 고를 글이 모자라면 그대로 둔다)
        Set<Long> before = picks.findByWeekStartOrderByRankAsc(week.minusWeeks(1)).stream().map(WeeklyPick::getArticleId).collect(Collectors.toSet());
        List<NewsArticle> unseen = pool.stream().filter(a -> !before.contains(a.getId())).toList();
        if (unseen.size() >= MIN_PICKS) pool = unseen;
        if (pool.size() < MIN_PICKS) return false;
        return store(week, pool);
    }

    // 후보 글에서 골라 그 주 추천으로 저장한다. 고르지 못하면 있던 추천을 그대로 둔다
    private boolean store(LocalDate week, List<NewsArticle> pool) {

        List<ReadsCurator.Candidate> candidates = pool.stream()
                .map(a -> new ReadsCurator.Candidate(a.getId(), a.getCompany(), a.getTitle(), a.getSummary())).toList();
        List<ReadsCurator.Pick> chosen;
        try {
            chosen = curator.choose(candidates);
        } catch (Exception e) {
            log.warn("이번 주 읽을거리를 고르지 못했습니다: {}", e.getClass().getSimpleName());
            return false;
        }

        // 목록에 없는 글, 같은 글 두 번, 한 회사 3개 이상, 이유가 빈 것은 버린다
        Map<Long, NewsArticle> byId = pool.stream().collect(Collectors.toMap(NewsArticle::getId, Function.identity()));
        Set<Long> seen = new HashSet<>();
        Map<String, Integer> perCompany = new HashMap<>();
        List<WeeklyPick> rows = new ArrayList<>();
        for (ReadsCurator.Pick p : chosen == null ? List.<ReadsCurator.Pick>of() : chosen) {
            NewsArticle a = byId.get(p.id());
            String reason = clean(p.reason(), 200);
            if (a == null || reason.isEmpty() || !seen.add(a.getId())) continue;
            if (perCompany.merge(a.getCompany(), 1, Integer::sum) > PER_COMPANY) continue;
            String topics = (p.topics() == null ? List.<String>of() : p.topics()).stream()
                    // 저장할 때 쉼표로 잇고 읽을 때 쉼표로 나누므로, 주제 안의 쉼표도 먼저 나눠 개수를 맞춘다
                    .flatMap(t -> Arrays.stream(clean(t, 60).split(",")))
                    .map(t -> clean(t, 20)).filter(t -> !t.isEmpty()).distinct().limit(3).collect(Collectors.joining(", "));
            rows.add(WeeklyPick.builder().weekStart(week).rank(rows.size() + 1).articleId(a.getId()).reason(reason)
                    .topics(topics.length() > 120 ? topics.substring(0, 120) : topics).build());
            if (rows.size() == PICKS) break;
        }
        if (rows.size() < MIN_PICKS) {
            log.warn("이번 주 읽을거리로 쓸 만한 추천이 {}개뿐이라 저장하지 않았습니다", rows.size());
            return false;
        }
        tx.executeWithoutResult(status -> {
            picks.deleteWeek(week);
            picks.saveAll(rows);
        });
        log.info("이번 주 읽을거리 {}개를 골랐습니다({} 주)", rows.size(), week);
        notifyTeam(week, rows, byId);
        return true;
    }

    /** 가장 최근 주의 추천. 이번 주 것이 아직 없으면(월요일 아침 전 등) 지난주 것을 보여 준다 */
    public Map<String, Object> current(Instant now) {
        LocalDate week = weekOf(now);
        List<WeeklyPick> rows = picks.findByWeekStartOrderByRankAsc(week);
        if (rows.isEmpty()) {
            week = week.minusWeeks(1);
            rows = picks.findByWeekStartOrderByRankAsc(week);
        }
        Map<Long, NewsArticle> found = articles.findAllById(rows.stream().map(WeeklyPick::getArticleId).toList()).stream()
                .collect(Collectors.toMap(NewsArticle::getId, Function.identity()));
        List<Item> items = new ArrayList<>();
        for (WeeklyPick p : rows) {
            NewsArticle a = found.get(p.getArticleId());
            // 고른 뒤에 숨긴 글(NEWS_HIDDEN)은 이번 주 읽을거리에서도 뺀다
            if (a == null || hidden.hides(a)) continue;
            List<String> topics = p.getTopics() == null || p.getTopics().isBlank() ? List.of() : Arrays.asList(p.getTopics().split(",\\s*"));
            items.add(new Item(a.getId(), a.getCompany(), a.getSourceName(), a.getTitle(), a.getUrl(), a.getSummary(), a.getPublishedAt(),
                    a.getImageUrl(), p.getReason(), topics));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("weekStart", items.isEmpty() ? null : week.toString());
        out.put("items", items);
        return out;
    }

    private List<NewsArticle> recent(Instant now, Duration window) {
        List<String> keys = NewsSources.keys(NewsSources.Kind.TECH);
        Instant since = now.minus(window);
        Specification<NewsArticle> where = hidden.visible().and((root, q, cb) -> cb.and(root.get("sourceKey").in(keys), cb.greaterThanOrEqualTo(root.get("publishedAt"), since)));
        return articles.findAll(where, PageRequest.of(0, MAX_CANDIDATES, Sort.by(Sort.Order.desc("publishedAt"), Sort.Order.desc("id")))).getContent();
    }

    // 한 줄로, 가운뎃점은 쉼표로, 길이는 잘라서
    static String clean(String raw, int max) {
        if (raw == null) return "";
        String s = raw.replace('\n', ' ').replace("·", ", ").replaceAll("\\s+", " ").strip();
        return s.length() > max ? s.substring(0, max).strip() : s;
    }

    // 처음 몇 주는 고른 결과를 운영 알림으로 받아 확인한다(웹훅이 없으면 보내지 않는다)
    private void notifyTeam(LocalDate week, List<WeeklyPick> rows, Map<Long, NewsArticle> byId) {
        if (!mattermost.enabled()) return;
        StringBuilder text = new StringBuilder("#### 이번 주 읽을거리 (" + week + " 주)\n");
        for (WeeklyPick p : rows) {
            NewsArticle a = byId.get(p.getArticleId());
            text.append(p.getRank()).append(". [").append(a.getCompany()).append("] ").append(a.getTitle()).append("\n   ").append(p.getReason()).append("\n");
        }
        try {
            mattermost.postNotice(text.toString());
        } catch (RuntimeException e) {
            log.warn("이번 주 읽을거리 알림을 보내지 못했습니다: {}", e.getClass().getSimpleName());
        }
    }
}

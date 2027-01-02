package com.csstudy.backend.news;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

// 정해 둔 기업 피드를 한 번씩 읽어 새 글만 저장한다. 한 곳이 실패해도 다른 곳은 계속 읽는다.
// 소스 주소는 NewsSources에 적어 둔 것뿐이라(사용자 입력이 아님) 임의 주소를 요청하지 않는다.
// 글마다 대표 이미지 주소도 기억한다: 피드에 있으면 그것을, 없으면 그 글 페이지의 og:image를 한 번 읽는다.
// 글 페이지는 피드와 같은 호스트일 때만 읽는다(피드 내용이 내부 주소 같은 엉뚱한 곳을 가리켜도 따라가지 않게)
@Slf4j
@Service
public class NewsCollector {

    // 본문 전체를 담는 피드가 있어(인프랩 약 4MB) 넉넉히 둔다. 넘으면 경고를 남기고 그 소스만 건너뛴다
    static final int MAX_BODY = 8 * 1024 * 1024;
    // 글 페이지는 앞부분(head)의 대표 이미지만 보면 된다
    static final int PAGE_HEAD = 512 * 1024;
    // 예전에 모은 글의 대표 이미지는 수집할 때마다 이만큼씩만 채운다(사이트에 부담을 주지 않게)
    static final int BACKFILL_PER_RUN = 30;
    private static final String AGENT = "Mozilla/5.0 (compatible; MyCookieNewsBot/1.0; +https://mycookie.dev)";

    private final NewsArticleRepository articles;
    private final RestTemplate http;
    private final Clock clock;
    private final NewsHidden hidden;

    @Autowired
    public NewsCollector(NewsArticleRepository articles, NewsHidden hidden) {
        this(articles, defaultHttp(), Clock.systemUTC(), hidden);
    }

    NewsCollector(NewsArticleRepository articles, RestTemplate http, Clock clock) {
        this(articles, http, clock, new NewsHidden(""));
    }

    NewsCollector(NewsArticleRepository articles, RestTemplate http, Clock clock, NewsHidden hidden) {
        this.articles = articles;
        this.http = http;
        this.clock = clock;
        this.hidden = hidden;
    }

    private static RestTemplate defaultHttp() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(5).toMillis());
        factory.setReadTimeout((int) Duration.ofSeconds(15).toMillis());
        return new RestTemplate(factory);
    }

    /** 모든 소스를 읽고 새로 저장한 글 수를 돌려준다. */
    public int collectAll() {
        return collect(NewsSources.ALL);
    }

    /** 고른 소스만 읽고 새로 저장한 글 수를 돌려준다. 끝나면 예전 글의 대표 이미지를 조금 채운다 */
    public int collect(List<NewsSources.Source> sources) {
        int saved = 0;
        for (NewsSources.Source source : sources) {
            // 원문 회사가 내려 달라고 한 회사(NEWS_HIDDEN)는 피드를 읽지 않는다
            if (hidden.hidesSource(source)) continue;
            try {
                saved += collect(source);
            } catch (Exception e) {
                log.warn("기업 소식을 읽지 못했습니다: {} ({})", source.key(), e.getClass().getSimpleName());
            }
        }
        int filled = backfillImages();
        log.info("기업 소식 수집을 마쳤습니다: 새 글 {}개, 예전 글 대표 이미지 확인 {}개", saved, filled);
        return saved;
    }

    /** 대표 이미지 칸을 만들기 전에 모은 글이 남아 있는지 */
    public boolean needsImages() {
        return articles.existsByImageCheckedIsNull();
    }

    int collect(NewsSources.Source source) throws Exception {
        byte[] body = get(source.feedUrl(), List.of(MediaType.APPLICATION_RSS_XML, MediaType.APPLICATION_ATOM_XML, MediaType.APPLICATION_XML, MediaType.TEXT_XML));
        if (body == null || body.length == 0) return 0;
        if (body.length > MAX_BODY) {
            log.warn("피드가 너무 커서 건너뜁니다: {} ({}바이트)", source.key(), body.length);
            return 0;
        }

        Instant now = clock.instant();
        int saved = 0;
        for (NewsFeedParser.Item item : NewsFeedParser.parse(body, source.feedUrl())) {
            if (hidden.hides(null, null, item.url())) continue;
            String hash = NewsFeedParser.hash(item.url());
            Optional<NewsArticle> existing = articles.findByUrlHash(hash);
            if (existing.isPresent()) {
                // 대표 이미지 칸을 만들기 전에 모은 글이면 지금 피드로 채운다
                NewsArticle old = existing.get();
                boolean update = item.summary() != null && item.summary().length() > 200
                        && (old.getSummary() == null || old.getSummary().length() <= 200);
                if (update) old.setSummary(item.summary());
                if (old.getImageChecked() == null) {
                    old.setImageUrl(imageFor(item.imageUrl(), item.url(), source));
                    old.setImageChecked(true);
                    update = true;
                }
                if (update) articles.save(old);
                continue;
            }
            Instant published = item.publishedAt() == null || item.publishedAt().isAfter(now) ? now : item.publishedAt();
            try {
                articles.save(NewsArticle.builder()
                        .sourceKey(source.key()).company(source.company()).sourceName(source.name())
                        .urlHash(hash).url(item.url()).title(item.title()).summary(item.summary())
                        .publishedAt(published).fetchedAt(now)
                        .imageUrl(imageFor(item.imageUrl(), item.url(), source)).imageChecked(true).build());
                saved++;
            } catch (DataIntegrityViolationException duplicate) {
                // 같은 글이 동시에 들어왔다. 먼저 저장된 것을 그대로 둔다
            }
        }
        return saved;
    }

    /** 피드에서 지나간 예전 글의 대표 이미지를 글 페이지에서 찾아 채운다. 확인한 글 수를 돌려준다 */
    int backfillImages() {
        Map<String, NewsSources.Source> byKey = NewsSources.ALL.stream()
                .collect(Collectors.toMap(NewsSources.Source::key, Function.identity()));
        int done = 0;
        for (NewsArticle article : articles.findTop30ByImageCheckedIsNullOrderByPublishedAtDesc()) {
            if (done >= BACKFILL_PER_RUN) break;
            NewsSources.Source source = byKey.get(article.getSourceKey());
            article.setImageUrl(source == null ? null : imageFor(null, article.getUrl(), source));
            article.setImageChecked(true);
            articles.save(article);
            done++;
        }
        return done;
    }

    // 피드에 있던 이미지가 있으면 그것, 없으면 피드와 같은 호스트의 글 페이지에서 og:image
    String imageFor(String fromFeed, String articleUrl, NewsSources.Source source) {
        if (fromFeed != null) return fromFeed;
        // 뉴스룸 글은 화면에 썸네일로 쓰지 않으니 글 페이지를 읽지 않는다
        if (source.kind() != NewsSources.Kind.TECH || !sameHost(articleUrl, source.feedUrl())) return null;
        try {
            byte[] page = get(articleUrl, List.of(MediaType.TEXT_HTML));
            if (page == null || page.length == 0) return null;
            String head = new String(page, 0, Math.min(page.length, PAGE_HEAD), StandardCharsets.UTF_8);
            return NewsImages.fromPage(head, articleUrl);
        } catch (Exception e) {
            return null;
        }
    }

    static boolean sameHost(String url, String feedUrl) {
        try {
            URI a = new URI(url), b = new URI(feedUrl);
            if (!"https".equalsIgnoreCase(a.getScheme()) || a.getHost() == null || b.getHost() == null) return false;
            return bare(a.getHost()).equals(bare(b.getHost()));
        } catch (Exception e) {
            return false;
        }
    }

    private static String bare(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        return h.startsWith("www.") ? h.substring(4) : h;
    }

    private byte[] get(String url, List<MediaType> accept) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.USER_AGENT, AGENT);
        headers.setAccept(accept);
        return http.exchange(url, HttpMethod.GET, new HttpEntity<>(headers), byte[].class).getBody();
    }
}

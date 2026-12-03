package com.csstudy.backend.search;

import com.csstudy.backend.dto.SearchResponse;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.news.NewsSources;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

// PostgreSQL 검색. 자세한 설계와 실행 계획은 docs/search.md에 있다.
//  1) 띄어 쓴 단어가 모두 들어 있는 글을 찾는다(search_text LIKE '%단어%' AND ...). pg_trgm GIN 인덱스가 이 LIKE를 받는다.
//     제목에 단어가 많이 들어 있을수록, 그다음 word_similarity가 높을수록 앞에 둔다.
//  2) 하나도 없고 pg_trgm을 쓸 수 있으면 비슷한 단어가 있는 글(search_text %> 검색어)을 대신 보여 준다(오타 보정).
// 종류(kind): question(문제), note(전공노트), web(웹노트)은 search_documents에서, tech(기술블로그)는 news_articles에서 바로 찾는다.
// all이면 둘을 합쳐 제목 일치 순으로 섞는다. 종류별 맞는 수(counts)도 함께 돌려준다.
// pg_trgm이 없는 DB(시험용 H2, 확장 권한이 없는 DB)에서는 1)을 인덱스와 유사도 없이 돌린다.
//  3) 의미 검색(SemanticIndex, pgvector)을 쓸 수 있으면 뜻이 가까운 글도 찾아, 글자 검색 순위와 RRF(순위 역수 합)로 합친다.
//     글자로는 안 맞고 뜻으로만 찾은 글은 match=meaning으로 표시한다.
@Service
@RequiredArgsConstructor
public class SearchService {

    static final int MAX_QUERY = 100;
    static final int MAX_WORDS = 5;
    static final int LIMIT = 50;
    private static final int SNIPPET = 60;
    static final Set<String> KINDS = Set.of("all", "question", "note", "web", "tech");
    private static final Set<String> STUDY_BANKS = Set.of("practical", "java", "spring", "spring-practice", "webnote");
    private static final List<String> DOC_KINDS = List.of("question", "note", "web");

    private final JdbcTemplate jdbc;
    private final SearchIndexLoader index;
    private final SemanticIndex semantic;

    public record StudyQuestion(String title, String text, String explanation) {}

    public Set<String> studyBanks() {
        return index.ready() ? STUDY_BANKS : Set.of();
    }

    /** Exact lookup on the same (bank, ref_id) used by the search result links. */
    public Optional<StudyQuestion> studyQuestion(String bank, String id) {
        if (bank == null || id == null || id.length() > 80 || !studyBanks().contains(bank)) return Optional.empty();
        return jdbc.query("""
                SELECT title, study_context, study_answer FROM search_documents
                WHERE bank = ? AND ref_id = ? AND kind = 'question'
                    AND study_context IS NOT NULL AND study_answer IS NOT NULL
                """, (rs, row) -> new StudyQuestion(rs.getString(1), rs.getString(2), rs.getString(3)), bank, id)
                .stream().findFirst();
    }

    public SearchResponse search(String raw) {
        return search(raw, null);
    }

    public SearchResponse search(String raw, String rawKind) {
        String query = raw == null ? "" : raw.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        if (query.isEmpty() || query.length() > MAX_QUERY) throw new CookieException(CookieErrorCode.SEARCH_QUERY_INVALID);
        String kind = rawKind == null || rawKind.isBlank() ? "all" : rawKind.trim().toLowerCase(Locale.ROOT);
        if (!KINDS.contains(kind)) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        if (!index.ready()) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE);
        List<String> words = Arrays.stream(query.split(" ")).distinct().limit(MAX_WORDS).toList();

        Map<String, Long> counts = counts(words);
        List<Hit> hits = new ArrayList<>();
        if (!"tech".equals(kind)) hits.addAll(documents(query, words, "all".equals(kind) ? null : kind));
        if ("all".equals(kind) || "tech".equals(kind)) hits.addAll(tech(words));
        // 제목에 단어가 더 많이 든 글을 앞으로. 같으면 각 쿼리가 정한 순서(관련도, 최신순)를 지킨다(안정 정렬)
        hits.sort(Comparator.comparingInt(Hit::titleScore).reversed());

        // 뜻이 가까운 글을 더해 RRF로 순위를 합친다. 뜻으로만 찾은 글은 종류별 수에도 더한다
        List<Hit> near = semantic.ready() ? resolve(semantic.search(query, "all".equals(kind) ? null : kind, 30)) : List.of();
        List<Ranked> ranked = fuse(hits, near);
        for (Ranked r : ranked) if ("meaning".equals(r.match())) counts.merge(r.hit().kind(), 1L, Long::sum);
        long total = "all".equals(kind) ? counts.values().stream().mapToLong(Long::longValue).sum() : counts.getOrDefault(kind, 0L);

        boolean fuzzy = false;
        if (ranked.isEmpty() && !"tech".equals(kind) && index.trigram() && query.replace(" ", "").length() >= 3) {
            ranked = similar(query, "all".equals(kind) ? null : kind).stream().map(h -> new Ranked(h, "keyword")).toList();
            fuzzy = true;
            total = ranked.size();
        }
        List<SearchResponse.Item> items = ranked.stream().limit(LIMIT)
                .map(r -> new SearchResponse.Item(r.hit().kind(), r.hit().bank(), r.hit().id(), r.hit().title(),
                        snippet(r.hit().body(), words), r.hit().url(), r.match()))
                .toList();
        return new SearchResponse(query, kind, total, fuzzy, counts, items);
    }

    record Hit(String kind, String bank, String id, String title, String body, String url, int titleScore) {
        String key() { return kind + "|" + ("tech".equals(kind) ? "" : bank) + "|" + id; }
    }

    // match: keyword(글자로만), meaning(뜻으로만), both(둘 다)
    record Ranked(Hit hit, String match) {}

    static final int RRF_K = 60;

    // RRF: 두 목록에서의 순위 r마다 1/(60 + r)을 더한 점수로 다시 줄 세운다. 한쪽 목록만 있으면 그 순서를 그대로 지킨다
    static List<Ranked> fuse(List<Hit> keyword, List<Hit> meaning) {
        Map<String, Hit> hits = new LinkedHashMap<>();
        Map<String, Double> score = new HashMap<>();
        Map<String, String> match = new HashMap<>();
        for (int i = 0; i < keyword.size(); i++) {
            Hit h = keyword.get(i);
            if (hits.putIfAbsent(h.key(), h) != null) continue;
            score.put(h.key(), 1.0 / (RRF_K + i + 1));
            match.put(h.key(), "keyword");
        }
        for (int i = 0; i < meaning.size(); i++) {
            Hit h = meaning.get(i);
            double s = 1.0 / (RRF_K + i + 1);
            if (hits.putIfAbsent(h.key(), h) == null) {
                score.put(h.key(), s);
                match.put(h.key(), "meaning");
            } else if (!"both".equals(match.get(h.key())) && !"meaning".equals(match.get(h.key()))) {
                score.merge(h.key(), s, Double::sum);
                match.put(h.key(), "both");
            }
        }
        List<String> order = new ArrayList<>(hits.keySet());
        order.sort((a, b) -> Double.compare(score.get(b), score.get(a)));
        return order.stream().map(k -> new Ranked(hits.get(k), match.get(k))).toList();
    }

    // 의미 검색이 준 (종류, 번호)를 화면에 보여 줄 글로 바꾼다. 가까운 순서를 지킨다
    private List<Hit> resolve(List<SemanticIndex.Match> matches) {
        List<Hit> out = new ArrayList<>();
        for (SemanticIndex.Match m : matches) {
            List<Hit> found;
            if ("tech".equals(m.kind())) {
                found = jdbc.query("SELECT id, company, title, summary, url FROM news_articles WHERE id = ?",
                        (rs, n) -> new Hit("tech", rs.getString("company"), String.valueOf(rs.getLong("id")), rs.getString("title"),
                                rs.getString("summary"), rs.getString("url"), 0), Long.parseLong(m.ref()));
            } else {
                int cut = m.ref().indexOf(':');
                if (cut < 0) continue;
                found = jdbc.query("SELECT COALESCE(kind, 'question') AS kind, bank, ref_id, title, body, url FROM search_documents WHERE bank = ? AND ref_id = ?",
                        (rs, n) -> new Hit(rs.getString("kind"), rs.getString("bank"), rs.getString("ref_id"), rs.getString("title"),
                                rs.getString("body"), rs.getString("url"), 0), m.ref().substring(0, cut), m.ref().substring(cut + 1));
            }
            out.addAll(found);
        }
        return out;
    }

    // 단어마다 "LOWER(제목) LIKE ?"가 맞으면 1점씩 더한 식
    private static String titleScore(int n) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < n; i++) s.append(i > 0 ? " + " : "").append("CASE WHEN LOWER(title) LIKE ? ESCAPE '\\' THEN 1 ELSE 0 END");
        return s.toString();
    }

    // 모든 단어가 글에 들어 있는지 보는 조건
    private static String allWords(String textExpr, int n) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < n; i++) s.append(i > 0 ? " AND " : "").append(textExpr).append(" LIKE ? ESCAPE '\\'");
        return s.toString();
    }

    private static String placeholders(int n) {
        return String.join(", ", Collections.nCopies(n, "?"));
    }

    private List<Hit> documents(String query, List<String> words, String kind) {
        List<Object> args = new ArrayList<>();
        for (String w : words) args.add(like(w));
        boolean trigram = index.trigram();
        if (trigram) args.add(query);
        for (String w : words) args.add(like(w));
        if (kind != null) args.add(kind);
        args.add(LIMIT);
        String sql = "SELECT COALESCE(kind, 'question') AS kind, bank, ref_id, title, body, url, (" + titleScore(words.size()) + ") AS title_score"
                + (trigram ? ", word_similarity(?, search_text) AS score" : "")
                + " FROM search_documents WHERE " + allWords("search_text", words.size())
                + (kind != null ? " AND COALESCE(kind, 'question') = ?" : "")
                + " ORDER BY title_score DESC" + (trigram ? ", score DESC" : "") + ", id LIMIT ?";
        return jdbc.query(sql, (rs, n) -> new Hit(rs.getString("kind"), rs.getString("bank"), rs.getString("ref_id"), rs.getString("title"),
                rs.getString("body"), rs.getString("url"), rs.getInt("title_score")), args.toArray());
    }

    // 기술블로그 글(news_articles 중 기술 출처)의 제목과 요약에서 찾는다. 같은 점수면 최신 글이 먼저
    private List<Hit> tech(List<String> words) {
        List<String> keys = NewsSources.keys(NewsSources.Kind.TECH);
        if (keys.isEmpty()) return List.of();
        List<Object> args = new ArrayList<>();
        for (String w : words) args.add(like(w));
        for (String w : words) args.add(like(w));
        args.addAll(keys);
        args.add(LIMIT);
        String sql = "SELECT id, company, title, summary, url, (" + titleScore(words.size()) + ") AS title_score"
                + " FROM news_articles WHERE " + allWords(SearchIndexLoader.NEWS_TEXT, words.size())
                + " AND source_key IN (" + placeholders(keys.size()) + ")"
                + " ORDER BY title_score DESC, published_at DESC, id DESC LIMIT ?";
        return jdbc.query(sql, (rs, n) -> new Hit("tech", rs.getString("company"), String.valueOf(rs.getLong("id")), rs.getString("title"),
                rs.getString("summary"), rs.getString("url"), rs.getInt("title_score")), args.toArray());
    }

    // 종류별 맞는 수. 탭 숫자에 쓰므로 고른 종류와 상관없이 모두 센다
    private Map<String, Long> counts(List<String> words) {
        Map<String, Long> counts = new LinkedHashMap<>();
        for (String k : DOC_KINDS) counts.put(k, 0L);
        List<Object> args = new ArrayList<>();
        for (String w : words) args.add(like(w));
        jdbc.query("SELECT COALESCE(kind, 'question') AS kind, COUNT(*) AS n FROM search_documents WHERE " + allWords("search_text", words.size())
                + " GROUP BY COALESCE(kind, 'question')", rs -> { counts.put(rs.getString("kind"), rs.getLong("n")); }, args.toArray());
        List<String> keys = NewsSources.keys(NewsSources.Kind.TECH);
        long tech = 0;
        if (!keys.isEmpty()) {
            List<Object> techArgs = new ArrayList<>();
            for (String w : words) techArgs.add(like(w));
            techArgs.addAll(keys);
            Long n = jdbc.queryForObject("SELECT COUNT(*) FROM news_articles WHERE " + allWords(SearchIndexLoader.NEWS_TEXT, words.size())
                    + " AND source_key IN (" + placeholders(keys.size()) + ")", Long.class, techArgs.toArray());
            tech = n == null ? 0 : n;
        }
        counts.put("tech", tech);
        return counts;
    }

    // %> 는 word_similarity(검색어, 글)가 pg_trgm.word_similarity_threshold(기본 0.6) 이상인 글이다. GIN 인덱스를 탄다
    private List<Hit> similar(String query, String kind) {
        List<Object> args = new ArrayList<>(List.of(query, query));
        if (kind != null) args.add(kind);
        args.add(LIMIT);
        String sql = "SELECT COALESCE(kind, 'question') AS kind, bank, ref_id, title, body, url, word_similarity(?, search_text) AS score"
                + " FROM search_documents WHERE search_text %> ?" + (kind != null ? " AND COALESCE(kind, 'question') = ?" : "")
                + " ORDER BY score DESC, id LIMIT ?";
        return jdbc.query(sql, (rs, n) -> new Hit(rs.getString("kind"), rs.getString("bank"), rs.getString("ref_id"), rs.getString("title"),
                rs.getString("body"), rs.getString("url"), 0), args.toArray());
    }

    static String like(String word) {
        return "%" + word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }

    // 본문에서 첫 단어가 처음 나오는 곳 앞뒤를 잘라 보여 준다. 못 찾으면 본문 앞부분
    static String snippet(String body, List<String> words) {
        if (body == null || body.isEmpty()) return "";
        String flat = body.replace('\n', ' ');
        String lower = flat.toLowerCase(Locale.ROOT);
        int at = -1;
        for (String w : words) {
            at = lower.indexOf(w);
            if (at >= 0) break;
        }
        int start = Math.max(0, at < 0 ? 0 : at - SNIPPET / 2);
        int end = Math.min(flat.length(), start + SNIPPET * 2);
        return (start > 0 ? "…" : "") + flat.substring(start, end).trim() + (end < flat.length() ? "…" : "");
    }
}

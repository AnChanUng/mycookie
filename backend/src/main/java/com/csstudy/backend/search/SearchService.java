package com.csstudy.backend.search;

import com.csstudy.backend.dto.SearchResponse;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

// PostgreSQL 검색. 자세한 설계와 실행 계획은 docs/search.md에 있다.
//  1) 띄어 쓴 단어가 모두 들어 있는 글을 찾는다(search_text LIKE '%단어%' AND ...). pg_trgm GIN 인덱스가 이 LIKE를 받는다.
//     제목에 단어가 많이 들어 있을수록, 그다음 word_similarity가 높을수록 앞에 둔다.
//  2) 하나도 없고 pg_trgm을 쓸 수 있으면 비슷한 단어가 있는 글(search_text %> 검색어)을 대신 보여 준다(오타 보정).
// pg_trgm이 없는 DB(시험용 H2, 확장 권한이 없는 DB)에서는 1)을 인덱스와 유사도 없이 돌린다.
@Service
@RequiredArgsConstructor
public class SearchService {

    static final int MAX_QUERY = 100;
    static final int MAX_WORDS = 5;
    static final int LIMIT = 50;
    private static final int SNIPPET = 60;

    private final JdbcTemplate jdbc;
    private final SearchIndexLoader index;

    public SearchResponse search(String raw) {
        String query = raw == null ? "" : raw.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        if (query.isEmpty() || query.length() > MAX_QUERY) throw new CookieException(CookieErrorCode.SEARCH_QUERY_INVALID);
        if (!index.ready()) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE);
        List<String> words = Arrays.stream(query.split(" ")).distinct().limit(MAX_WORDS).toList();

        List<Hit> hits = exact(query, words);
        boolean fuzzy = false;
        if (hits.isEmpty() && index.trigram() && query.replace(" ", "").length() >= 3) {
            hits = similar(query);
            fuzzy = true;
        }
        long total = hits.isEmpty() ? 0 : hits.get(0).total();
        List<SearchResponse.Item> items = hits.stream()
                .map(h -> new SearchResponse.Item(h.bank(), h.id(), h.title(), snippet(h.body(), words)))
                .toList();
        return new SearchResponse(query, total, fuzzy, items);
    }

    record Hit(String bank, String id, String title, String body, long total) {}

    private List<Hit> exact(String query, List<String> words) {
        List<Object> args = new ArrayList<>();
        StringBuilder titleScore = new StringBuilder();
        StringBuilder where = new StringBuilder();
        for (int i = 0; i < words.size(); i++) {
            if (i > 0) { titleScore.append(" + "); where.append(" AND "); }
            titleScore.append("CASE WHEN LOWER(title) LIKE ? ESCAPE '\\' THEN 1 ELSE 0 END");
            where.append("search_text LIKE ? ESCAPE '\\'");
        }
        for (String w : words) args.add(like(w));
        boolean trigram = index.trigram();
        if (trigram) args.add(query);
        for (String w : words) args.add(like(w));
        args.add(LIMIT);
        String sql = "SELECT bank, ref_id, title, body, COUNT(*) OVER () AS total, (" + titleScore + ") AS title_score"
                + (trigram ? ", word_similarity(?, search_text) AS score" : "")
                + " FROM search_documents WHERE " + where
                + " ORDER BY title_score DESC" + (trigram ? ", score DESC" : "") + ", id LIMIT ?";
        return jdbc.query(sql, (rs, n) -> new Hit(rs.getString("bank"), rs.getString("ref_id"), rs.getString("title"),
                rs.getString("body"), rs.getLong("total")), args.toArray());
    }

    // %> 는 word_similarity(검색어, 글)가 pg_trgm.word_similarity_threshold(기본 0.6) 이상인 글이다. GIN 인덱스를 탄다
    private List<Hit> similar(String query) {
        String sql = "SELECT bank, ref_id, title, body, COUNT(*) OVER () AS total, word_similarity(?, search_text) AS score"
                + " FROM search_documents WHERE search_text %> ? ORDER BY score DESC, id LIMIT ?";
        return jdbc.query(sql, (rs, n) -> new Hit(rs.getString("bank"), rs.getString("ref_id"), rs.getString("title"),
                rs.getString("body"), rs.getLong("total")), query, query, LIMIT);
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

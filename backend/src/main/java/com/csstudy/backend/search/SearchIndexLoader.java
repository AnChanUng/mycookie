package com.csstudy.backend.search;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.io.InputStream;
import java.security.MessageDigest;
import java.sql.Connection;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;

// 서버가 뜰 때 search-bank.json(문제은행 문제, 전공노트, 웹노트에서 뽑은 검색용 글)을 search_documents 테이블에 넣는다.
// 파일 해시를 search_index_state에 적어 두고, 해시가 같고 이미 들어 있으면 다시 넣지 않는다(재시작이 잦아도 DB를 덜 건드린다).
// 넣을 때는 한 트랜잭션에서 지우고 넣으므로, 넣는 동안 들어온 검색은 PostgreSQL MVCC 덕분에 예전 내용을 그대로 본다.
// PostgreSQL이면 pg_trgm 확장과 GIN 인덱스도 여기서 만든다(ddl-auto는 확장과 연산자 클래스 인덱스를 만들지 못한다).
// 기술블로그 글은 news_articles를 바로 찾으므로 그 테이블에도 제목과 요약을 합친 식으로 trigram 인덱스를 건다.
// 확장을 만들 권한이 없거나 실패하면 경고만 남기고 인덱스 없는 LIKE 검색으로 돈다. 서버 시작은 막지 않는다.
@Slf4j
@Component
public class SearchIndexLoader implements ApplicationRunner {

    record Row(String kind, String bank, String id, String title, String body, String url,
               String studyContext, String studyAnswer) {}

    /** 기술블로그 검색 식. 인덱스와 쿼리가 같은 식을 써야 GIN 인덱스를 탄다. */
    static final String NEWS_TEXT = "LOWER(title || ' ' || COALESCE(summary, ''))";

    private final DataSource dataSource;
    private final TransactionTemplate tx;
    private final ObjectMapper json;
    private final Resource bank;
    private final boolean enabled;

    private volatile boolean ready;
    private volatile boolean trigram;

    public SearchIndexLoader(DataSource dataSource, TransactionTemplate tx, ObjectMapper json,
                             @Value("${app.search.bank:classpath:search-bank.json}") Resource bank,
                             @Value("${app.search.enabled:true}") boolean enabled) {
        this.dataSource = dataSource;
        this.tx = tx;
        this.json = json;
        this.bank = bank;
        this.enabled = enabled;
    }

    /** 색인을 다 넣어 검색할 수 있는지. 아직이면 화면이 브라우저 검색으로 대신한다. */
    public boolean ready() { return ready; }

    /** pg_trgm 확장과 GIN 인덱스가 있어 관련도 정렬과 오타 보정을 쓸 수 있는지. */
    public boolean trigram() { return trigram; }

    @Override
    public void run(ApplicationArguments args) {
        if (!enabled) {
            log.info("서버 검색 꺼짐(SEARCH_ENABLED=false). 화면은 브라우저 검색으로 찾는다");
            return;
        }
        try {
            load();
        } catch (Exception e) {
            log.warn("검색 색인을 넣지 못해 서버 검색을 끔: {}", e.getMessage());
        }
    }

    void load() throws Exception {
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        trigram = isPostgres() && prepareTrigram(jdbc);
        byte[] bytes;
        try (InputStream in = bank.getInputStream()) {
            bytes = in.readAllBytes();
        }
        String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        jdbc.execute("CREATE TABLE IF NOT EXISTS search_index_state (id INT PRIMARY KEY, hash VARCHAR(64) NOT NULL)");
        List<String> stored = jdbc.queryForList("SELECT hash FROM search_index_state WHERE id = 1", String.class);
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM search_documents", Long.class);
        if (!stored.isEmpty() && hash.equals(stored.get(0)) && count != null && count > 0) {
            ready = true;
            log.info("검색 색인 {}건이 최신이라 다시 넣지 않음(pg_trgm {})", count, trigram ? "사용" : "없음");
            return;
        }

        List<Row> rows = json.readValue(bytes, new TypeReference<List<Row>>() {});
        long started = System.currentTimeMillis();
        tx.executeWithoutResult(status -> {
            jdbc.update("DELETE FROM search_documents");
            jdbc.batchUpdate("INSERT INTO search_documents (kind, bank, ref_id, title, body, url, search_text, study_context, study_answer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    rows, 500, (ps, r) -> {
                        ps.setString(1, kindOf(r));
                        ps.setString(2, r.bank());
                        ps.setString(3, r.id());
                        ps.setString(4, r.title());
                        ps.setString(5, r.body());
                        ps.setString(6, r.url());
                        ps.setString(7, searchText(r));
                        ps.setString(8, r.studyContext());
                        ps.setString(9, r.studyAnswer());
                    });
            jdbc.update("DELETE FROM search_index_state");
            jdbc.update("INSERT INTO search_index_state (id, hash) VALUES (1, ?)", hash);
        });
        ready = true;
        log.info("검색 색인 {}건을 {}ms에 넣음(pg_trgm {})", rows.size(), System.currentTimeMillis() - started, trigram ? "사용" : "없음");
    }

    static String kindOf(Row r) {
        return r.kind() == null || r.kind().isBlank() ? "question" : r.kind();
    }

    static String searchText(Row r) {
        return (r.title() + "\n" + (r.body() == null ? "" : r.body())).toLowerCase(Locale.ROOT);
    }

    private boolean isPostgres() throws Exception {
        try (Connection c = dataSource.getConnection()) {
            return "PostgreSQL".equalsIgnoreCase(c.getMetaData().getDatabaseProductName());
        }
    }

    private boolean prepareTrigram(JdbcTemplate jdbc) {
        try {
            jdbc.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_search_documents_trgm ON search_documents USING gin (search_text gin_trgm_ops)");
        } catch (Exception e) {
            log.warn("pg_trgm 인덱스를 만들지 못해 인덱스 없는 검색으로 돈다: {}", e.getMessage());
            return false;
        }
        try {
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_news_articles_search_trgm ON news_articles USING gin ((" + NEWS_TEXT + ") gin_trgm_ops)");
        } catch (Exception e) {
            log.warn("기술블로그 검색 인덱스를 만들지 못해 인덱스 없이 찾는다: {}", e.getMessage());
        }
        return true;
    }
}

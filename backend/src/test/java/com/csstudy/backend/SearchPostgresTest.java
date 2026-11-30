package com.csstudy.backend;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 홈서버와 같은 PostgreSQL 이미지에서 실제 문제은행(search-bank.json)으로 pg_trgm 검색을 확인한다.
// Docker가 없으면 건너뛴다(CI에서는 돈다)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class SearchPostgresTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:18-alpine");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.jpa.properties.hibernate.dialect", () -> "org.hibernate.dialect.PostgreSQLDialect");
        registry.add("app.search.bank", () -> "classpath:search-bank.json");
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;

    @Test
    void loadsWholeBankAndCreatesTrigramIndex() {
        Integer rows = jdbc.queryForObject("SELECT COUNT(*) FROM search_documents", Integer.class);
        assertTrue(rows != null && rows > 2000, "문제은행 전체가 들어가야 한다: " + rows);
        Integer index = jdbc.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'idx_search_documents_trgm'", Integer.class);
        assertTrue(index != null && index == 1, "pg_trgm GIN 인덱스가 있어야 한다");
        Integer news = jdbc.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'idx_news_articles_search_trgm'", Integer.class);
        assertTrue(news != null && news == 1, "기술블로그 검색용 GIN 인덱스가 있어야 한다");
        Integer notes = jdbc.queryForObject("SELECT COUNT(*) FROM search_documents WHERE kind IN ('note', 'web')", Integer.class);
        assertTrue(notes != null && notes > 100, "전공노트와 웹노트도 들어가야 한다: " + notes);
    }

    @Test
    void likeSearchUsesTrigramIndex() {
        // 행 수가 적으면 플래너가 순차 탐색을 고르므로, 인덱스를 쓸 수 있는지만 보도록 순차 탐색을 끄고 계획을 본다
        List<String> plan = jdbc.execute((java.sql.Connection c) -> {
            try (var st = c.createStatement()) {
                st.execute("SET enable_seqscan = off");
                try (var rs = st.executeQuery("EXPLAIN SELECT id FROM search_documents WHERE search_text LIKE '%트랜잭션%'")) {
                    List<String> lines = new java.util.ArrayList<>();
                    while (rs.next()) lines.add(rs.getString(1));
                    st.execute("RESET enable_seqscan");
                    return lines;
                }
            }
        });
        assertTrue(plan != null && String.join("\n", plan).contains("idx_search_documents_trgm"), "실행 계획: " + plan);
    }

    @Test
    void ranksExactMatchesAndFallsBackToSimilarWords() throws Exception {
        mvc.perform(get("/api/v1/search").param("q", "교착상태"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fuzzy").value(false))
                .andExpect(jsonPath("$.total").isNumber())
                .andExpect(jsonPath("$.items[0].title").value(org.hamcrest.Matchers.containsString("교착")));

        // 글자 그대로는 없는 오타(데이터베이쓰)도 비슷한 글로 찾아 준다
        mvc.perform(get("/api/v1/search").param("q", "데이터베이쓰"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fuzzy").value(true))
                .andExpect(jsonPath("$.items").isNotEmpty());
    }
}

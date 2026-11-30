package com.csstudy.backend;

import com.csstudy.backend.search.SearchEmbedder;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 의미 검색: pgvector가 있는 PostgreSQL에서 글자가 달라도 뜻이 같은 글을 찾는다("데드락" → "교착상태" 문제).
// 임베딩은 외부 요청 없이 가짜로 만든다: 교착상태와 데드락은 같은 방향, 나머지는 서로 거의 직각인 벡터.
// Docker가 없으면 건너뛴다(CI에서는 돈다)
@SpringBootTest(properties = "app.search.bank=classpath:search-bank-test.json")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class SearchSemanticPostgresTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("pgvector/pgvector:pg18").asCompatibleSubstituteFor("postgres"));

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.jpa.properties.hibernate.dialect", () -> "org.hibernate.dialect.PostgreSQLDialect");
    }

    @TestConfiguration
    static class FakeEmbedder {
        @Bean
        @Primary
        SearchEmbedder searchEmbedder() {
            return new SearchEmbedder() {
                @Override public boolean available() { return true; }
                @Override public float[] embedQuery(String text) { return vector(text); }
                @Override public List<float[]> embedDocuments(List<String> texts) {
                    List<float[]> out = new ArrayList<>();
                    for (String t : texts) out.add(vector(t));
                    return out;
                }
            };
        }

        static float[] vector(String text) {
            float[] v = new float[DIMENSIONS];
            if (text.contains("교착") || text.contains("데드락")) {
                v[0] = 1f;
                return v;
            }
            Random random = new Random(text.hashCode());
            double norm = 0;
            for (int i = 1; i < DIMENSIONS; i++) { v[i] = (float) random.nextGaussian(); norm += v[i] * v[i]; }
            for (int i = 1; i < DIMENSIONS; i++) v[i] /= (float) Math.sqrt(norm);
            return v;
        }

        private static final int DIMENSIONS = SearchEmbedder.DIMENSIONS;
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;

    @Test
    void findsDocumentsByMeaningAndMarksThem() throws Exception {
        // 벡터는 서버가 뜬 뒤 백그라운드에서 채운다
        Integer filled = 0;
        for (int i = 0; i < 60 && (filled == null || filled == 0); i++) {
            Thread.sleep(500);
            filled = jdbc.queryForObject("SELECT COUNT(*) FROM search_vectors", Integer.class);
        }
        assertTrue(filled != null && filled > 0, "벡터가 채워져야 한다");
        Integer hnsw = jdbc.queryForObject("SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'idx_search_vectors_hnsw'", Integer.class);
        assertTrue(hnsw != null && hnsw == 1, "HNSW 인덱스가 있어야 한다");

        // "데드락"은 글자로는 어디에도 없지만 뜻이 같은 교착상태 문제를 찾는다
        mvc.perform(get("/api/v1/search").param("q", "데드락"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fuzzy").value(false))
                .andExpect(jsonPath("$.items[0].match").value("meaning"))
                .andExpect(jsonPath("$.items[0].title").value(org.hamcrest.Matchers.containsString("교착")));

        // 글자로도 맞고 뜻으로도 맞는 글은 both
        mvc.perform(get("/api/v1/search").param("q", "교착상태"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].match").value("both"));
    }
}

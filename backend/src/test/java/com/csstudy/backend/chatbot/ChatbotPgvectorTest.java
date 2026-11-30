package com.csstudy.backend.chatbot;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import static org.junit.jupiter.api.Assertions.*;

// 쿠키 도우미 색인을 pgvector로 옮기는 과정: 예전 real[] 칸의 임베딩을 다시 요청하지 않고 vector(768)로 바꾸고,
// HNSW 인덱스를 만들고, 쓰지 않는 조각을 지우고, 질문과 뜻이 가까운 조각을 DB에서 찾는다.
// 임베딩은 외부 요청 없이 글마다 정해진 가짜 벡터를 쓴다. Docker가 없으면 건너뛴다(CI에서는 돈다)
@Testcontainers(disabledWithoutDocker = true)
class ChatbotPgvectorTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("pgvector/pgvector:pg18").asCompatibleSubstituteFor("postgres"));

    // 문장부호만 있어 BM25 단어가 하나도 없다. 그래서 순위는 벡터 검색으로만 정해진다
    static final String TARGET = "?!?";

    static float[] vector(String text) {
        var random = new Random(text.hashCode());
        float[] v = new float[ChatbotIndex.DIMENSIONS];
        double norm = 0;
        for (int i = 0; i < v.length; i++) { v[i] = (float) random.nextGaussian(); norm += v[i] * v[i]; }
        for (int i = 0; i < v.length; i++) v[i] /= (float) Math.sqrt(norm);
        return v;
    }

    @Test
    void movesRealArrayEmbeddingsToPgvectorAndSearchesThere() throws Exception {
        var json = new ObjectMapper();
        List<HybridIndex.Chunk> chunks;
        try (var in = new ClassPathResource("chatbot/public.json").getInputStream()) {
            chunks = List.of(json.readValue(in, HybridIndex.Chunk[].class));
        }
        var target = chunks.get(chunks.size() / 2);
        var calls = new ArrayList<String>();
        var gemini = new GeminiClient(json, "test", "chat", "embed") {
            @Override float[] embed(String text, boolean query) {
                calls.add(text);
                return vector(query && TARGET.equals(text) ? target.text() : text);
            }
        };
        var db = new JdbcTemplate(new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));

        // 예전 방식으로 저장된 색인: 마지막 조각만 빠졌고, 지금은 쓰지 않는 조각 하나가 남아 있다
        db.execute("create table chatbot_chunks (hash varchar(64) primary key, source text not null, title text not null, body text not null, embedding real[] not null)");
        for (int i = 0; i < chunks.size() - 1; i++) {
            var c = chunks.get(i);
            String hash = ChatbotIndex.hash("embed|768|" + c.source() + "|" + c.text());
            db.update("insert into chatbot_chunks values (?,?,?,?,?::real[]) on conflict do nothing",
                    hash, c.source(), c.title(), c.text(), ChatbotIndex.literal(vector(c.text()), '{', '}'));
        }
        db.update("insert into chatbot_chunks values (?,?,?,?,?::real[])", "stale", "old.md", "old", "old",
                ChatbotIndex.literal(vector("old"), '{', '}'));

        var index = new ChatbotIndex(db, gemini, json, true);
        index.start();
        for (int i = 0; i < 60 && !index.complete(); i++) Thread.sleep(500);
        assertTrue(index.complete(), "색인이 끝나야 한다");
        assertEquals("pgvector", index.vectorStore());

        assertEquals(List.of(chunks.get(chunks.size() - 1).text()), calls, "빠진 조각만 새로 임베딩한다");
        assertEquals("vector", db.queryForObject(
                "select udt_name from information_schema.columns where table_name='chatbot_chunks' and column_name='embedding'", String.class));
        assertEquals(1, db.queryForObject("select count(*) from pg_indexes where indexname='idx_chatbot_chunks_hnsw'", Integer.class));
        assertEquals(0, db.queryForObject("select count(*) from chatbot_chunks where hash='stale'", Integer.class));

        // 글자로는 어떤 조각과도 겹치지 않는 질문이 뜻(벡터)으로 목표 조각을 찾는다
        var hits = index.search(TARGET, true);
        assertEquals(target.source(), hits.get(0).source());
    }
}

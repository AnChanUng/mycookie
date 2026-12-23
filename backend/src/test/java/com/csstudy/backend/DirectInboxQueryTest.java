package com.csstudy.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

// 1:1 대화 목록은 대화방이 늘어도 SQL 수가 늘지 않는다
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")
class DirectInboxQueryTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired EntityManagerFactory factory;

    private JsonNode call(MockHttpServletRequestBuilder request, String token, Object body) throws Exception {
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        var response = mvc.perform(request).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(200);
        return json.readTree(response.getContentAsString(StandardCharsets.UTF_8));
    }
    private String register(String name) throws Exception {
        return call(post("/api/v1/auth/register"), null, Map.of("nickname", name, "password", "test-password")).get("token").asText();
    }
    private long queries(String token) throws Exception {
        Statistics stats = factory.unwrap(SessionFactory.class).getStatistics();
        boolean was = stats.isStatisticsEnabled();
        stats.setStatisticsEnabled(true);
        long before = stats.getPrepareStatementCount();
        call(get("/api/v1/direct"), token, null);
        long count = stats.getPrepareStatementCount() - before;
        stats.setStatisticsEnabled(was);
        return count;
    }
    private long talk(String me, String peer) throws Exception {
        String token = register(peer);
        long id = call(post("/api/v1/direct"), me, Map.of("nickname", peer)).get("id").asLong();
        for (int i = 1; i <= 2; i++) call(post("/api/v1/direct/" + id + "/messages"), token, Map.of("text", peer + " " + i, "clientId", "m" + i));
        return id;
    }

    @Test void inboxQueriesDoNotGrowWithThreads() throws Exception {
        String me = register("inbox-me");
        talk(me, "inbox-1");
        long one = queries(me);
        for (int i = 2; i <= 8; i++) talk(me, "inbox-" + i);
        register("inbox-empty");
        call(post("/api/v1/direct"), me, Map.of("nickname", "inbox-empty"));
        assertThat(queries(me)).isEqualTo(one).isLessThanOrEqualTo(6);

        JsonNode list = call(get("/api/v1/direct"), me, null);
        assertThat(list).hasSize(9);
        assertThat(list.get(0).get("nickname").asText()).isEqualTo("inbox-8");
        assertThat(list.get(0).get("lastText").asText()).isEqualTo("inbox-8 2");
        assertThat(list.get(0).get("lastMine").asBoolean()).isFalse();
        assertThat(list.get(0).get("unread").asInt()).isEqualTo(2);
        assertThat(list.get(8).get("nickname").asText()).isEqualTo("inbox-empty");
        assertThat(list.get(8).has("lastText")).isFalse();
        assertThat(list.get(8).get("unread").asInt()).isZero();
    }
}

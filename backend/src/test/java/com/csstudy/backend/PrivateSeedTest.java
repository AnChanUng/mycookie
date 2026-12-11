package com.csstudy.backend;

import com.csstudy.backend.config.PrivateSeedLoader;
import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.entity.OwnerDocument;
import com.csstudy.backend.repository.OwnerDocumentRepository;
import com.csstudy.backend.service.RoleService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 서버가 뜰 때 소유자 전용 자료를 DB로 옮긴다. 이미 있는 문서는 그대로 두고, 옮긴 문서는 권한 있는 계정만 읽는다
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PrivateSeedTest {

    private static final List<String> DOCS = List.of("experiences", "interview-answers", "interview-snapshots", "answer-cores",
            "portfolio-followups", "portfolio-topics", "prep-focus", "prep-company", "prep-plan", "prep-plan-depth", "others-interviews");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired RoleService roles;
    @Autowired OwnerDocumentRepository docs;
    @Autowired PrivateSeedLoader loader;

    @Test
    void movesMissingDocumentsOnceAndKeepsExistingOnes() throws Exception {
        String owner = json.readTree(mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", "옮기기소유자", "password", "test-password"))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("token").asText();
        roles.grant("옮기기소유자", Role.OWNER);
        docs.deleteAll();
        docs.save(OwnerDocument.builder().key("experiences").json("{\"kept\":true}").updatedAt(Instant.now()).build());

        // 꺼 두면 아무것도 옮기지 않는다
        loader.load();
        assertEquals(1, docs.count());

        ReflectionTestUtils.setField(loader, "enabled", true);
        try {
            loader.load();
            assertEquals(DOCS.size() + 1, docs.count());
            // 이미 있던 문서는 덮어쓰지 않는다
            assertEquals("{\"kept\":true}", docs.findById("experiences").orElseThrow().getJson());
            for (String key : DOCS)
                mvc.perform(get("/api/v1/private/docs/" + key).header("Authorization", "Bearer " + owner))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.data").isMap());
            mvc.perform(get("/api/v1/private/bank-data").header("Authorization", "Bearer " + owner))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].banks").isArray());
            // 로그인하지 않으면 읽지 못한다
            mvc.perform(get("/api/v1/private/docs/prep-plan")).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/private/bank-data")).andExpect(status().isUnauthorized());

            // 다시 떠도 바뀌는 것이 없다
            Instant before = docs.findById("prep-plan").orElseThrow().getUpdatedAt();
            loader.load();
            assertEquals(before, docs.findById("prep-plan").orElseThrow().getUpdatedAt());
        } finally {
            ReflectionTestUtils.setField(loader, "enabled", false);
            docs.deleteAll();
        }
    }
}

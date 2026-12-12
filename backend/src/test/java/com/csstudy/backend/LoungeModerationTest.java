package com.csstudy.backend;

import com.csstudy.backend.repository.LoungeMessageRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 관리 권한(ADMIN) 계정이 채팅 화면에서 글을 가리는 기능. 권한은 서버가 확인하고, 가린 글의 내용은 어떤 응답에도 실리지 않는다
@SpringBootTest(properties = {"app.admin-key=test-admin-key", "app.security.trust-forwarded-for=true"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class LoungeModerationTest {

    private static final String SECRET = "가려질 내용 moderation-secret";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired LoungeMessageRepository messageRepository;

    private String register(String nickname) throws Exception {
        String body = mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", "pw123456"))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).get("token").asText();
    }

    private String admin(String nickname) throws Exception {
        String bearer = register(nickname);
        mvc.perform(post("/api/v1/admin/roles").header("X-Admin-Key", "test-admin-key").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "role", "ADMIN"))))
                .andExpect(status().isOk());
        return bearer;
    }

    private long say(String visitor, String text, String ip) throws Exception {
        String sent = mvc.perform(post("/api/v1/lounge/messages").contentType(MediaType.APPLICATION_JSON)
                        .header("X-Forwarded-For", ip)
                        .content(json.writeValueAsString(Map.of("visitorId", visitor, "nickname", "가림" + visitor.substring(visitor.length() - 1), "text", text))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(sent).get("id").asLong();
    }

    private String body(String path, String... headers) throws Exception {
        var request = get(path);
        for (int i = 0; i < headers.length; i += 2) request = request.header(headers[i], headers[i + 1]);
        return mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    @Test
    void onlyAnAdminAccountCanHideAMessage() throws Exception {
        long id = say("moderation-visitor-a", SECRET, "10.9.1.1");
        String member = register("mod-member");
        String owner = register("mod-other-role");
        mvc.perform(post("/api/v1/admin/roles").header("X-Admin-Key", "test-admin-key").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", "mod-other-role", "role", "TEAM"))))
                .andExpect(status().isOk());

        mvc.perform(delete("/api/v1/lounge/messages/" + id))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(delete("/api/v1/lounge/messages/" + id).header("Authorization", "Bearer not-a-token"))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/v1/lounge/messages/" + id).header("Authorization", member))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ROLE_REQUIRED"));
        mvc.perform(delete("/api/v1/lounge/messages/" + id).header("Authorization", owner))
                .andExpect(status().isForbidden());
        // 관리자 키만으로는 이 주소를 쓸 수 없다(계정 권한으로만 확인한다)
        mvc.perform(delete("/api/v1/lounge/messages/" + id).header("X-Admin-Key", "test-admin-key"))
                .andExpect(status().isUnauthorized());

        assertTrue(body("/api/v1/lounge/messages").contains(SECRET), "거절된 요청은 글을 건드리지 않는다");
    }

    @Test
    void hiddenMessageKeepsItsPlaceButItsTextIsGoneEverywhere() throws Exception {
        long before = say("moderation-visitor-b", "앞 글", "10.9.2.1");
        long id = say("moderation-visitor-c", SECRET, "10.9.2.2");
        long after = say("moderation-visitor-d", "뒤 글", "10.9.2.3");
        mvc.perform(post("/api/v1/lounge/messages/" + id + "/reactions").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("visitorId", "moderation-visitor-b", "emoji", "👍"))))
                .andExpect(status().isOk());
        String admin = admin("mod-admin");
        long epoch = json.readTree(body("/api/v1/lounge/messages")).get("epoch").asLong();

        mvc.perform(delete("/api/v1/lounge/messages/" + id).header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.deleted").value(true))
                .andExpect(jsonPath("$.text").value(""));

        String list = body("/api/v1/lounge/messages");
        assertFalse(list.contains("moderation-secret"), "목록 응답에 가린 내용이 없다");
        JsonNode tree = json.readTree(list);
        assertNotEquals(epoch, tree.get("epoch").asLong(), "몇 초마다 조회하는 화면도 목록을 다시 받는다");
        JsonNode hidden = null;
        boolean sawBefore = false, sawAfter = false;
        for (JsonNode m : tree.get("messages")) {
            if (m.get("id").asLong() == id) hidden = m;
            if (m.get("id").asLong() == before) sawBefore = true;
            if (m.get("id").asLong() == after) sawAfter = true;
        }
        assertNotNull(hidden, "자리는 남는다");
        assertTrue(sawBefore && sawAfter, "다른 글은 그대로다");
        assertTrue(hidden.get("deleted").asBoolean());
        assertEquals("", hidden.get("text").asText());
        assertEquals(0, hidden.get("reactions").size(), "달려 있던 반응도 지운다");

        // 실시간 연결의 첫 목록, 새 글만 묻는 조회, 관리자 목록에도 내용이 없다
        assertFalse(body("/api/v1/lounge/messages?after=" + (id - 1)).contains("moderation-secret"));
        assertFalse(body("/api/v1/admin/lounge/messages", "X-Admin-Key", "test-admin-key").contains("moderation-secret"));
        // DB에도 내용이 남지 않는다
        var stored = messageRepository.findById(id).orElseThrow();
        assertEquals("", stored.getText());
        assertNotNull(stored.getDeletedAt());

        // 가린 글에는 반응을 달 수 없고, 한 번 더 지워도 같은 결과다
        mvc.perform(post("/api/v1/lounge/messages/" + id + "/reactions").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("visitorId", "moderation-visitor-b", "emoji", "👍"))))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("LOUNGE_MESSAGE_NOT_FOUND"));
        mvc.perform(delete("/api/v1/lounge/messages/" + id).header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.deleted").value(true));
    }

    @Test
    void unknownMessageIsNotFound() throws Exception {
        String admin = admin("mod-admin-two");
        mvc.perform(delete("/api/v1/lounge/messages/999999999").header("Authorization", admin))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("LOUNGE_MESSAGE_NOT_FOUND"));
    }
}

package com.csstudy.backend.chatbot;

import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.entity.User;
import com.csstudy.backend.repository.UserRepository;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.RoleService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.mock.web.MockHttpServletRequest;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FriendUpdateTest {
    private static final String PATH = "/api/v1/chatbot/friend-update";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AuthService auth;
    @Autowired RoleService roles;
    @Autowired UserRepository users;
    @Autowired UpdateActivityRepository activity;

    @Test
    void generatesOnlyFromBearerOwnersTopicsInPeriodAndClearsOnlyTheirHistory() throws Exception {
        String owner = register("friend-update-owner");
        String other = register("friend-update-other");
        String member = register("friend-update-member");
        roles.grant("friend-update-owner", Role.OWNER);
        roles.grant("friend-update-other", Role.OWNER);
        var now = Instant.now();
        activity.save(new UpdateActivity(user(owner), now.minus(2, ChronoUnit.DAYS), UpdateTopic.DATABASES));
        activity.save(new UpdateActivity(user(owner), now.minus(15, ChronoUnit.DAYS), UpdateTopic.NETWORKS));
        activity.save(new UpdateActivity(user(owner), now.minus(45, ChronoUnit.DAYS), UpdateTopic.ALGORITHMS));
        activity.save(new UpdateActivity(user(other), now.minus(1, ChronoUnit.DAYS), UpdateTopic.SYSTEMS));

        mvc.perform(post(PATH).contentType("application/json").content("{}")).andExpect(status().isUnauthorized());
        mvc.perform(delete(PATH)).andExpect(status().isUnauthorized());
        generate(member, "{\"conversation\":\"공유할 이야기\",\"consent\":true}").andExpect(status().isForbidden());
        generate(member, "{}").andExpect(status().isForbidden());
        mvc.perform(delete(PATH).header("Authorization", member)).andExpect(status().isForbidden());
        generate(owner, "{\"days\":0}").andExpect(status().isBadRequest());
        generate(owner, "{\"depth\":\"UNKNOWN\"}").andExpect(status().isBadRequest());

        generate(owner, "{\"days\":7}")
                .andExpect(jsonPath("$.topics", contains("데이터베이스")));
        String draft = generate(owner, "{\"userId\":" + user(other).getId() + "}")
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.topics", contains("데이터베이스", "네트워크")))
                .andExpect(jsonPath("$.exclusions", hasSize(3)))
                .andExpect(jsonPath("$.text", not(containsString("운영체제"))))
                .andReturn().getResponse().getContentAsString();
        String candid = generate(owner, "{\"depth\":\"CANDID\"}").andReturn().getResponse().getContentAsString();
        String deep = generate(owner, "{\"depth\":\"DEEP\"}").andReturn().getResponse().getContentAsString();
        assertNotEquals(json.readTree(draft).path("text"), json.readTree(candid).path("text"));
        assertNotEquals(json.readTree(candid).path("text"), json.readTree(deep).path("text"));
        generate(owner, "{\"days\":90}")
                .andExpect(jsonPath("$.topics", contains("데이터베이스", "네트워크", "알고리즘")));

        mvc.perform(delete(PATH).header("Authorization", owner)).andExpect(status().isNoContent());
        generate(owner, "{}").andExpect(jsonPath("$.text").value("")).andExpect(jsonPath("$.topics", empty()));
        generate(other, "{}").andExpect(jsonPath("$.topics", contains("운영체제")));
    }

    private ResultActions generate(String token, String options) throws Exception {
        return mvc.perform(post(PATH).header("Authorization", token).contentType("application/json").content(options));
    }

    private String register(String nickname) throws Exception {
        var response = mvc.perform(post("/api/v1/auth/register").contentType("application/json")
                .content(json.writeValueAsString(java.util.Map.of("nickname", nickname, "password", "test-password"))))
                .andExpect(status().isOk()).andReturn().getResponse();
        return "Bearer " + json.readTree(response.getContentAsString()).get("token").asText();
    }

    private User user(String token) {
        var request = new MockHttpServletRequest();
        request.addHeader("Authorization", token);
        return users.findById(auth.requireUser(request).getId()).orElseThrow();
    }
}

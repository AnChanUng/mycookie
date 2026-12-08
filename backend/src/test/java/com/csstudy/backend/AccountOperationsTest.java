package com.csstudy.backend;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.util.Map;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.*;

@SpringBootTest(properties = "app.admin-key=test-admin-key-0123456789abcdef-xyz")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AccountOperationsTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired com.csstudy.backend.repository.TierAwardRepository awards;
    static final String KEY = "test-admin-key-0123456789abcdef-xyz";

    @Test void testProfilesHaveSeparateTiersAndOnlyFirstTwoAreAdmins() throws Exception {
        String[] tiers = {"BRONZE", "SILVER", "GOLD", "DIAMOND", "RUBY"};
        mvc.perform(post("/api/v1/admin/test-accounts").contentType(MediaType.APPLICATION_JSON)
            .content("{\"nickname\":\"admin1\",\"password\":\"ck9\"}"))
            .andExpect(status().isUnauthorized());
        for (int i = 1; i <= 5; i++) {
            String name = "admin" + i;
            var result = mvc.perform(post("/api/v1/admin/test-accounts").header("X-Admin-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("nickname", name, "password", "ck9"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tier").value(tiers[i-1]));
            if (i <= 2) result.andExpect(jsonPath("$.roles", hasItem("ADMIN")));
            else result.andExpect(jsonPath("$.roles").isEmpty());
            var login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("nickname", name, "password", "ck9")))).andExpect(status().isOk());
            String token = json.readTree(login.andReturn().getResponse().getContentAsString()).get("token").asText();
            mvc.perform(put("/api/v1/rank/solved").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("visitorId", "test-profile-" + i, "count", 1000))))
                .andExpect(status().isOk());
            long userId=json.readTree(login.andReturn().getResponse().getContentAsString()).get("id").asLong();
            awards.saveAndFlush(new com.csstudy.backend.entity.TierAward("user:"+userId,24));
            mvc.perform(get("/api/v1/membership").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tier").value(tiers[i-1]));
            mvc.perform(put("/api/v1/auth/nickname").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"nickname\":\"변경된테스트이름\"}"))
                .andExpect(status().isBadRequest());
            mvc.perform(get("/api/v1/rank/solved").param("all", "true").header("X-Visitor-Id", "test-profile-" + i))
                // admin1~admin5는 순위표에 올리지 않는다(문제 수는 합계에만 더한다)
                .andExpect(jsonPath("$.top[*].nickname", not(hasItem(name)))).andExpect(jsonPath("$.me").isEmpty());
        }
        mvc.perform(post("/api/v1/admin/test-accounts").header("X-Admin-Key", KEY).contentType(MediaType.APPLICATION_JSON)
            .content("{\"nickname\":\"admin1\",\"password\":\"other\"}" )).andExpect(status().isConflict());
        mvc.perform(post("/api/v1/admin/roles").header("X-Admin-Key", KEY).contentType(MediaType.APPLICATION_JSON)
            .content("{\"nickname\":\"admin5\",\"role\":\"ADMIN\"}")).andExpect(status().isOk());
        mvc.perform(post("/api/v1/admin/test-accounts/profile").header("X-Admin-Key", KEY).contentType(MediaType.APPLICATION_JSON)
            .content("{\"nickname\":\"admin5\"}")).andExpect(status().isOk())
            .andExpect(jsonPath("$.roles").isEmpty()).andExpect(jsonPath("$.tier").value("RUBY"));
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content("{\"nickname\":\"admin5\",\"password\":\"ck9\"}")).andExpect(status().isOk());
    }

    @Test void signupRejectsShortPasswordsButKeepsSimpleValidSignup() throws Exception {
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
            .content("{\"nickname\":\"가입규칙검사\",\"password\":\"short\"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
            .content("{\"nickname\":\"가입규칙검사\",\"password\":\"long-enough-password\"}"))
            .andExpect(status().isOk());
    }

    // 같은 계정에서 비밀번호를 10번 틀리면 맞는 비밀번호도 잠시 받지 않는다. 다른 계정은 그대로 로그인된다
    @Test void accountLocksAfterTenWrongPasswords() throws Exception {
        for (String name : new String[]{"잠금검사계정", "잠금옆계정"}) {
            mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("nickname", name, "password", "right-password-1"))))
                .andExpect(status().isOk());
        }
        String wrong = json.writeValueAsString(Map.of("identifier", "잠금검사계정", "password", "wrong-password"));
        for (int i = 1; i < 10; i++) {
            mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(wrong))
                .andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(wrong))
            .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("LOGIN_LOCKED"))
            .andExpect(jsonPath("$.error", containsString("15분")));
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("identifier", "잠금검사계정", "password", "right-password-1"))))
            .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("LOGIN_LOCKED"));
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("identifier", "잠금옆계정", "password", "right-password-1"))))
            .andExpect(status().isOk());
    }
}

package com.csstudy.backend;

import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.service.PrivateBankAccess;
import com.csstudy.backend.service.RoleService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 비공개 문제집의 문항은 서버에만 두고, 소유자와 문제집이 열린 계정에만 내려 준다. 저장은 소유자만 한다
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PrivateBankDataTest {

    private static final String URL = "/api/v1/private/bank-data";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired RoleService roles;
    @Autowired PrivateBankAccess access;

    private String register(String nickname) throws Exception {
        return json.readTree(mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", "test-password"))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("token").asText();
    }

    @Test
    void onlyPermittedAccountsReadAndOnlyTheOwnerWrites() throws Exception {
        String ordinary = register("문제집일반손님");
        String granted = register("문제집열린손님");
        String owner = register("문제집소유자");
        roles.grant("문제집소유자", Role.OWNER);
        access.grant("문제집열린손님");
        String body = "{\"data\":[{\"key\":\"recall\",\"name\":\"묶음\",\"banks\":[{\"key\":\"b1\",\"name\":\"문제집\",\"questions\":[{\"id\":\"q1\",\"q\":\"문제\"}]}]}]}";

        // 로그인하지 않았거나 권한이 없는 계정은 읽지도 쓰지도 못한다
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        mvc.perform(get(URL).header("Authorization", "Bearer " + ordinary)).andExpect(status().isForbidden());
        mvc.perform(put(URL).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isUnauthorized());
        mvc.perform(put(URL).header("Authorization", "Bearer " + ordinary)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        // 문제집이 열린 계정은 읽기만 한다
        mvc.perform(put(URL).header("Authorization", "Bearer " + granted)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        mvc.perform(get(URL).header("Authorization", "Bearer " + granted))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").doesNotExist());

        // 소유자가 저장하면 소유자와 열린 계정에게 그대로 돌아오고, 캐시되지 않는다
        mvc.perform(put(URL).header("Authorization", "Bearer " + owner)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        mvc.perform(get(URL).header("Authorization", "Bearer " + owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].banks[0].questions[0].id").value("q1"))
                .andExpect(jsonPath("$.updatedAt").isString())
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));
        mvc.perform(get(URL).header("Authorization", "Bearer " + granted))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].key").value("recall"));
        mvc.perform(get(URL).header("Authorization", "Bearer " + ordinary)).andExpect(status().isForbidden());

        // 권한을 빼면 바로 막힌다
        access.revoke("문제집열린손님");
        mvc.perform(get(URL).header("Authorization", "Bearer " + granted)).andExpect(status().isForbidden());

        // 묶음 목록 모양이 아니면 받지 않는다
        mvc.perform(put(URL).header("Authorization", "Bearer " + owner)
                .contentType(MediaType.APPLICATION_JSON).content("{\"data\":{}}")).andExpect(status().isBadRequest());
        mvc.perform(put(URL).header("Authorization", "Bearer " + owner)
                .contentType(MediaType.APPLICATION_JSON).content("{\"data\":[{\"name\":\"묶음\"}]}")).andExpect(status().isBadRequest());
    }
}

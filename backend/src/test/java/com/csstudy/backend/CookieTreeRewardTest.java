package com.csstudy.backend;

import com.csstudy.backend.service.CookieTreeSchedule;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CookieTreeRewardTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @MockitoBean CookieTreeSchedule schedule;
    static final String POINTS = "/api/v1/points";

    private String register() throws Exception {
        String nickname = "트리" + UUID.randomUUID().toString().substring(0, 7);
        return "Bearer " + json.readTree(mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("nickname", nickname, "password", "test-password"))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("token").asText();
    }

    private ResultActions step(int day, String id) throws Exception {
        return mvc.perform(post(POINTS + "/cookie-tree/step").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(id == null ? Map.of("day", day) : Map.of("id", id, "day", day))));
    }

    private String first() throws Exception {
        return json.readTree(step(1, null).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString()).get("id").asText();
    }

    private ResultActions claim(String token, String id) throws Exception {
        return mvc.perform(post(POINTS + "/cookie-tree/reward").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("id", id))));
    }

    @Test
    void serverEnforcesTimeOrderAndLogin() throws Exception {
        String user = register();
        when(schedule.openCount()).thenReturn(1);
        String id = first();
        step(2, id).andExpect(status().isBadRequest());
        claim(user, id).andExpect(status().isConflict());
        when(schedule.openCount()).thenReturn(7);
        step(7, null).andExpect(status().isConflict());
        step(7, id).andExpect(status().isConflict());
        step(1, id).andExpect(jsonPath("$.completed").value(1));
        claim(user, id).andExpect(status().isConflict());
        when(schedule.ended()).thenReturn(true);
        claim(user, id).andExpect(status().isConflict());
        claim("", id).andExpect(status().isUnauthorized());
    }

    @Test
    void twoTreesSameAccountOneSpendableReward() throws Exception {
        when(schedule.openCount()).thenReturn(7);
        String user = register();
        String a = first(), b = first();
        for (int day = 2; day <= 7; day++) {
            step(day, a).andExpect(status().isOk()).andExpect(jsonPath("$.completed").value(day));
            step(day, b).andExpect(status().isOk());
        }
        var pool = Executors.newFixedThreadPool(2);
        var start = new CountDownLatch(1);
        try {
            var results = java.util.stream.Stream.of(a, b).map(id -> pool.submit(() -> {
                start.await();
                return json.readTree(claim(user, id).andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()).get("earned").asInt();
            })).toList();
            start.countDown();
            int one = results.get(0).get(15, TimeUnit.SECONDS);
            assertThat(one + results.get(1).get(15, TimeUnit.SECONDS)).isEqualTo(700);
            claim(register(), one == 700 ? a : b).andExpect(status().isConflict());
        } finally {
            pool.shutdownNow();
        }
        claim(user, a).andExpect(jsonPath("$.already").value(true)).andExpect(jsonPath("$.earned").value(0));
        mvc.perform(get(POINTS + "/history").header("Authorization", user))
                .andExpect(jsonPath("$.balance").value(700)).andExpect(jsonPath("$.entries.length()").value(1));
        mvc.perform(post(POINTS + "/shop").header("Authorization", user).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("item", "avatar:🌈"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(0));
    }
}

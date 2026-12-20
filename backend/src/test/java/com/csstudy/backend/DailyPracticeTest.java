package com.csstudy.backend;

import com.csstudy.backend.entity.NewsletterSubscriber;
import com.csstudy.backend.entity.NewsletterSubscriber.Status;
import com.csstudy.backend.repository.NewsletterSubscriberRepository;
import com.csstudy.backend.service.NewsletterDailySets;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 학습 메일의 "오늘 주제 5문제 더 풀기" 연습 문제: 각 세트마다 5문제, 공개 API, 정답이 길이로 짐작되지 않게 출제했는지 검사
@SpringBootTest(properties = "app.admin-key=test-admin-key-0123456789abcdef-xyz")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DailyPracticeTest {

    @Autowired MockMvc mvc;
    @Autowired NewsletterDailySets sets;
    @Autowired NewsletterSubscriberRepository subscribers;

    @Test
    void everyDailySetHasFiveWellFormedPracticeQuestions() {
        int[] positions = new int[4];
        int longest = 0, shortest = 0, total = 0;
        Set<String> prompts = new HashSet<>();
        for (int day = 1; day <= 60; day++) {
            NewsletterDailySets.DailySet set = sets.find(day).orElseThrow(() -> new AssertionError("세트 없음"));
            assertThat(prompts.add(set.question().prompt())).isTrue();
            List<NewsletterDailySets.Question> practice = set.practice();
            assertThat(practice).as("%d번 세트 연습 문제", day).hasSize(5);
            for (NewsletterDailySets.Question q : practice) {
                total++;
                assertThat(q.options()).hasSize(4).doesNotHaveDuplicates();
                assertThat(q.explanation()).isNotEmpty();
                assertThat(prompts.add(q.prompt())).as("같은 질문이 두 번 나옴: %s", q.prompt()).isTrue();
                // 메일의 문제와 같은 질문을 연습 문제에서 또 묻지 않는다
                assertThat(q.prompt()).isNotEqualTo(set.question().prompt());
                positions[q.answer()]++;
                int max = q.options().stream().mapToInt(String::length).max().orElseThrow();
                int min = q.options().stream().mapToInt(String::length).min().orElseThrow();
                int answerLength = q.options().get(q.answer()).length();
                if (answerLength == max) longest++;
                if (answerLength == min) shortest++;
            }
        }
        assertThat(total).isEqualTo(300);
        // 정답 위치는 고르게, 정답이 가장 길거나 가장 짧은 보기인 문제는 소수만
        for (int count : positions) assertThat(count).isBetween(60, 90);
        assertThat(longest).as("정답이 가장 긴 보기").isLessThanOrEqualTo(60);
        assertThat(shortest).as("정답이 가장 짧은 보기").isLessThanOrEqualTo(120);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 31, 60})
    void practiceIsPublic(int day) throws Exception {
        mvc.perform(get("/api/v1/daily/{day}", day)).andExpect(status().isOk())
                .andExpect(jsonPath("$.day").value(day))
                .andExpect(jsonPath("$.theme").isNotEmpty())
                .andExpect(jsonPath("$.practice.length()").value(5))
                // 메일 보기 링크(?pick=)로 들어와 채점할 오늘의 문제도 함께 내려준다
                .andExpect(jsonPath("$.question.options.length()").value(4))
                .andExpect(jsonPath("$.question.answer").isNumber())
                .andExpect(jsonPath("$.question.explanation").isArray())
                .andExpect(jsonPath("$.practice[0].options.length()").value(4))
                .andExpect(jsonPath("$.practice[0].answer").isNumber())
                .andExpect(jsonPath("$.blog.url").isNotEmpty());
    }

    @Test
    void unknownDaysAreNotFound() throws Exception {
        mvc.perform(get("/api/v1/daily/999")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/daily/0")).andExpect(status().isNotFound());
    }

    @Test
    void reactionCountsOpensAndFinishesWithoutPersonalData() throws Exception {
        String url = "/api/v1/daily/2/events";
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"open\"}")).andExpect(status().isNoContent());
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"open\"}")).andExpect(status().isNoContent());
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"finish\"}")).andExpect(status().isNoContent());
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"start\"}")).andExpect(status().isNoContent());
        // 알 수 없는 종류와 없는 세트는 거절
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"x\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/daily/999/events").contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"open\"}")).andExpect(status().isNotFound());

        mvc.perform(get("/api/v1/admin/daily-practice")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/daily-practice").header("X-Admin-Key", "test-admin-key-0123456789abcdef-xyz"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sets[?(@.day==2)].opens").value(org.hamcrest.Matchers.hasItem(2)))
                .andExpect(jsonPath("$.sets[?(@.day==2)].finishes").value(org.hamcrest.Matchers.hasItem(1)))
                .andExpect(jsonPath("$.sets[?(@.day==2)].rate").value(org.hamcrest.Matchers.hasItem(50)))
                .andExpect(jsonPath("$.sets[?(@.day==2)].starts").value(org.hamcrest.Matchers.hasItem(1)));
    }

    // 받은 사람은 구독 중인 사람만 세고, 3번까지 받은 사람은 1~3번을 모두 받은 것으로 본다. 아무도 열지 않은 세트도 보여 준다
    @Test
    void funnelCountsActiveReceiversPerSet() throws Exception {
        var rows = subscribers.saveAll(List.of(subscriber("a", Status.ACTIVE, 1), subscriber("b", Status.ACTIVE, 3),
                subscriber("c", Status.ACTIVE, null), subscriber("d", Status.PENDING, 3)));
        try {
            mvc.perform(get("/api/v1/admin/daily-practice").header("X-Admin-Key", "test-admin-key-0123456789abcdef-xyz"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.subscribers").value(3)).andExpect(jsonPath("$.received").value(4))
                    .andExpect(jsonPath("$.sets[?(@.day==1)].received").value(org.hamcrest.Matchers.hasItem(2)))
                    .andExpect(jsonPath("$.sets[?(@.day==3)].received").value(org.hamcrest.Matchers.hasItem(1)))
                    .andExpect(jsonPath("$.sets[?(@.day==3)].opens").value(org.hamcrest.Matchers.hasItem(0)))
                    .andExpect(jsonPath("$.sets[?(@.day==4)]").isEmpty());
        } finally {
            subscribers.deleteAll(rows);
        }
    }

    private static NewsletterSubscriber subscriber(String name, Status status, Integer setsSent) {
        return NewsletterSubscriber.builder().email("funnel-" + name + "@example.test").status(status).unsubscribeKey("funnel-" + name).setsSent(setsSent).build();
    }
}

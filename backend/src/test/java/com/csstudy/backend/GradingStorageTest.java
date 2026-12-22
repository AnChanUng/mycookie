package com.csstudy.backend;

import com.csstudy.backend.entity.Answer;
import com.csstudy.backend.repository.AnswerRepository;
import com.csstudy.backend.repository.QuestionRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class GradingStorageTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AnswerRepository answers;
    @Autowired QuestionRepository questions;
    private String path;

    @BeforeEach
    void setup() {
        var question = questions.findAll().stream().findFirst().orElseThrow();
        path = "/api/v1/questions/" + question.getId();
        answers.saveAndFlush(Answer.builder().question(question).userAnswer("기존 익명 답안").score(10).build());
    }

    private MockHttpServletRequestBuilder grade(String answer) throws Exception {
        return post(path + "/grade").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("userAnswer", answer)));
    }

    private JsonNode result(MockHttpServletRequestBuilder request) throws Exception {
        return json.readTree(mvc.perform(request).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray());
    }

    @Test
    void anonymousGradesAreTransientAndMembersKeepTheirHistory() throws Exception {
        long count = answers.count();
        String text = "가".repeat(5000);
        JsonNode guest = result(grade(text));
        assertThat(guest.path("score").isInt()).isTrue();
        assertThat(guest.path("answerId").asText("")).isEmpty();
        assertThat(guest.path("createdAt").asText("")).isEmpty();
        result(grade("다른 답안을 다시 제출합니다."));
        assertThat(answers.count()).isEqualTo(count);

        var account = result(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("nickname", "grade-storage", "password", "pw123456"))));
        String token = "Bearer " + account.get("token").asText();
        JsonNode member = result(grade(text).header("Authorization", token));
        for (String field : new String[]{"score", "grade", "feedback", "matchedKeywords", "missedKeywords", "modelAnswer"}) {
            assertThat(guest.get(field)).isNotNull().isEqualTo(member.get(field));
        }
        long id = member.get("answerId").asLong();
        Answer saved = answers.findById(id).orElseThrow();
        assertThat(saved.getUser()).isNotNull();
        assertThat(saved.getUserAnswer()).isEqualTo(text);
        mvc.perform(get(path + "/answers").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].answerId").value(id))
                .andExpect(jsonPath("$[0].score").value(member.get("score").asInt()))
                .andExpect(jsonPath("$[0].userAnswer").doesNotExist());
        mvc.perform(get(path + "/answers")).andExpect(status().isUnauthorized());
        var other = result(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("nickname", "grade-other", "password", "pw123456"))));
        mvc.perform(get(path + "/answers").header("Authorization", "Bearer " + other.get("token").asText()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(grade(text + "나").header("Authorization", token))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("CS_ANSWER_TOO_LONG"));
        assertThat(answers.count()).isEqualTo(count + 1);
    }

    @Test
    void rejectsOversizeAndBlankInputsWithoutStorage() throws Exception {
        long count = answers.count();
        for (String answer : new String[]{"가".repeat(5001), " ".repeat(5001), "가".repeat(4999) + "🍪"}) {
            mvc.perform(grade(answer)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("CS_ANSWER_TOO_LONG"))
                    .andExpect(jsonPath("$.error").value("답안은 5,000자까지 입력할 수 있어요."));
        }
        mvc.perform(grade("  ")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        assertThat(answers.count()).isEqualTo(count);
    }
}

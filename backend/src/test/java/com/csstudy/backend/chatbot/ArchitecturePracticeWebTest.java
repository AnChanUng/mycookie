package com.csstudy.backend.chatbot;

import com.csstudy.backend.entity.User;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.exception.CookieExceptionHandler;
import com.csstudy.backend.service.AuthService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Map;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ArchitecturePracticeWebTest {
    private static final String BASE = "/api/v1/practice/architecture";
    private final ObjectMapper json = new ObjectMapper();
    private final GeminiClient gemini = mock(GeminiClient.class);
    private final ChatbotQuota quota = mock(ChatbotQuota.class);
    private final AuthService auth = mock(AuthService.class);
    private final User owner = mock(User.class);
    private MockMvc mvc;

    @BeforeEach void setup() throws Exception {
        var source = new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        var db = new JdbcTemplate(source);
        db.execute("create table users (id bigint primary key)");
        db.execute("insert into users values (1),(2)");
        when(owner.getId()).thenReturn(1L);
        when(auth.requireUser(any())).thenReturn(owner);
        when(gemini.configured()).thenReturn(true);
        var grader = new ArchitectureGrader(json, gemini);
        var submissions = new ArchitectureSubmissions(db, new TransactionTemplate(new DataSourceTransactionManager(source)), grader, quota, json);
        mvc = MockMvcBuilders.standaloneSetup(new ArchitecturePracticeController(grader, submissions, auth))
                .setControllerAdvice(new CookieExceptionHandler()).build();
    }

    private String send(UUID key, String answer, int expectedStatus) throws Exception {
        String body = json.writeValueAsString(Map.of("requestId",key,"version",2,"answer",answer));
        return mvc.perform(post(BASE + "/questions/purchase/submissions").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().is(expectedStatus)).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
    }

    @Test void publicListAndAuthenticatedSubmission() throws Exception {
        mvc.perform(get(BASE + "/questions")).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6)).andExpect(jsonPath("$[0].criteria.length()").value(4))
                .andExpect(jsonPath("$[0].interpretation").doesNotExist());
        when(auth.requireUser(any())).thenThrow(new CookieException(CookieErrorCode.UNAUTHORIZED));
        send(UUID.randomUUID(),"답안",401);
        verifyNoInteractions(gemini,quota);
    }

    @Test void supersededFormsRequireReloadBeforeGrading() throws Exception {
        for (String id : java.util.List.of("purchase", "cache", "jobs", "retrieval")) {
            String body = json.writeValueAsString(Map.of("requestId", UUID.randomUUID(), "version", 1, "answer", "이전 문항 답안"));
            mvc.perform(post(BASE + "/questions/" + id + "/submissions").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isConflict());
        }
        verifyNoInteractions(gemini, quota);
    }

    @Test void eachCriterionHasAnAuthoredFollowUp() throws Exception {
        var response = mvc.perform(get(BASE + "/questions")).andReturn().getResponse();
        for (var question : json.readTree(response.getContentAsByteArray())) {
            var hints = question.required("followUpQuestions");
            assertEquals(question.required("criteria").size(), hints.size());
            for (var hint : hints) assertFalse(hint.asText().isBlank());
        }
        verifyNoInteractions(gemini);
    }

    @Test void scoreReplayConflictAndOwnerIsolation() throws Exception {
        var reply = json.createArrayNode();
        for(int i=1;i<=4;i++) reply.addObject().put("number",i).put("met",i==3).put("quote",i==3?"기존 영수증":"");
        when(gemini.gradeDesign(anyString(),any(),any())).thenReturn(reply);
        var key = UUID.randomUUID();
        String answer = "기존 영수증을 돌려준다";
        assertEquals(1,json.readTree(send(key,answer,200)).at("/result/score").asInt());
        assertEquals("complete",json.readTree(send(key,answer,200)).path("status").asText());
        mvc.perform(get(BASE+"/submissions/"+key)).andExpect(status().isOk()).andExpect(jsonPath("$.result.items[2].quote").value("기존 영수증"));
        send(key,"다른 답안",409);
        verify(gemini,times(1)).gradeDesign(anyString(),any(),any());
        verify(quota,times(1)).reserve("user:1",true,true);
        when(owner.getId()).thenReturn(2L);
        mvc.perform(get(BASE+"/submissions/"+key)).andExpect(status().isNotFound());
    }

    @Test void historyIsOptionalPrivateAndCanBeDeletedWithoutRegrading() throws Exception {
        var reply = json.createArrayNode();
        for (int i=1; i<=4; i++) reply.addObject().put("number",i).put("met",false).put("quote","");
        when(gemini.gradeDesign(anyString(),any(),any())).thenReturn(reply);
        send(UUID.randomUUID(),"저장하지 않는 답안",200);
        var key = UUID.randomUUID();
        var body = json.writeValueAsString(Map.of("requestId",key,"version",2,"answer","내 첫 답안","keepAnswer",true));
        mvc.perform(post(BASE+"/questions/purchase/submissions").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());
        mvc.perform(get(BASE+"/history")).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(key.toString())).andExpect(jsonPath("$[0].answer").doesNotExist());
        mvc.perform(get(BASE+"/history/"+key)).andExpect(jsonPath("$.answer").value("내 첫 답안"))
                .andExpect(jsonPath("$.result.items.length()").value(4));
        when(owner.getId()).thenReturn(2L);
        mvc.perform(get(BASE+"/history")).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get(BASE+"/history/"+key)).andExpect(status().isNotFound());
        mvc.perform(delete(BASE+"/history/"+key)).andExpect(status().isNotFound());
        when(owner.getId()).thenReturn(1L);
        mvc.perform(delete(BASE+"/history/"+key)).andExpect(status().isNoContent());
        mvc.perform(get(BASE+"/history/"+key)).andExpect(status().isNotFound());
        mvc.perform(post(BASE+"/questions/purchase/submissions").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(jsonPath("$.status").value("deleted")).andExpect(jsonPath("$.result").doesNotExist());
        verify(gemini,times(2)).gradeDesign(anyString(),any(),any());
    }

    @Test void invalidEvidenceReturnsNoScore() throws Exception {
        var reply = json.createArrayNode();
        for(int i=1;i<=4;i++) reply.addObject().put("number",i).put("met",true).put("quote","없는 근거");
        when(gemini.gradeDesign(anyString(),any(),any())).thenReturn(reply);
        var result = json.readTree(send(UUID.randomUUID(),"제출한 답안",200));
        assertEquals("failed",result.path("status").asText());
        assertTrue(result.path("result").isNull());
    }

    @Test void rateLimitRollsBackReservation() throws Exception {
        var key = UUID.randomUUID();
        when(quota.reserve("user:1",true,true)).thenThrow(new CookieException(CookieErrorCode.CHATBOT_DAILY_LIMIT));
        send(key,"답안",429);
        mvc.perform(get(BASE+"/submissions/"+key)).andExpect(status().isNotFound());
        verify(gemini,never()).gradeDesign(anyString(),any(),any());
    }
}

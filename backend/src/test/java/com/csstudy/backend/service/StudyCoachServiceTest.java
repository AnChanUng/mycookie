package com.csstudy.backend.service;

import com.csstudy.backend.gemini.GeminiHttp;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import com.csstudy.backend.exception.CookieException;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import java.net.URI;
import java.time.Duration;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;

class StudyCoachServiceTest {
    final ObjectMapper json = new ObjectMapper();
    final StudyCoachService.Goal goal = new StudyCoachService.Goal("backend", 7, 60);
    @Test void acceptsOnlyCompleteKnownSubjects() throws Exception {
        var p = StudyCoachService.validatedPlan(json.readTree("{\"subjects\":[\"db\",\"net\",\"os\",\"pl\",\"ds\"],\"summary\":\"기본 개념을 복습하세요.\"}"), goal);
        assertEquals(5, p.subjects().size());
        for (String ids : new String[]{"[\"db\",\"fake\"]", "[\"db\",\"db\"]", "[]", "[\"db\"]"})
            assertThrows(IllegalArgumentException.class, () -> StudyCoachService.validatedPlan(json.readTree("{\"subjects\":" + ids + ",\"summary\":\"복습\"}"), goal));
        assertThrows(IllegalArgumentException.class, () -> StudyCoachService.validatedPlan(json.readTree("{}"), goal));
    }
    @Test void rejectsInvalidInputsBeforeProviderCall() {
        for (var bad : new StudyCoachService.Goal[]{new StudyCoachService.Goal("free text", 7, 60), new StudyCoachService.Goal("backend", -1, 60), new StudyCoachService.Goal("backend", 7, 0), new StudyCoachService.Goal("backend", 731, 60), new StudyCoachService.Goal(null, 1, 60)})
            assertThrows(CookieException.class, () -> StudyCoachService.validate(bad));
    }
    @Test void missingKeyIsExplicitNotFakeAiSuccess() {
        var service = new StudyCoachService(json, "", "test-model");
        var error = assertThrows(CookieException.class, () -> service.plan(1, goal));
        assertEquals(503, error.getErrorCode().status().value());
    }
    @Test void providerRoundTripAndQuota() throws Exception {
        var service = new StudyCoachService(json, "test-key", "test-model");
        var http = mock(GeminiHttp.class);
        ReflectionTestUtils.setField(service, "http", http);
        String text = "{\"subjects\":[\"db\",\"net\",\"os\",\"pl\",\"ds\"],\"summary\":\"기초를 복습하세요.\"}";
        com.fasterxml.jackson.databind.JsonNode response = json.valueToTree(java.util.Map.of("candidates", java.util.List.of(java.util.Map.of("finishReason", "STOP", "content", java.util.Map.of("parts", java.util.List.of(java.util.Map.of("text", text)))))));
        when(http.post(any(), any(), any(), any())).thenReturn(response);
        assertEquals(5, service.plan(999999, goal).subjects().size());
        assertEquals(429, assertThrows(CookieException.class, () -> service.plan(999999, goal)).getErrorCode().status().value());
        var body = ArgumentCaptor.forClass(Object.class);
        verify(http).post(eq(URI.create("https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent")),
            eq("test-key"), body.capture(), eq(Duration.ofSeconds(30)));
        assertFalse(json.writeValueAsString(body.getValue()).contains("999999"));
    }
}

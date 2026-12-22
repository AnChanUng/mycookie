package com.csstudy.backend;

import com.csstudy.backend.entity.OwnerDocument;
import com.csstudy.backend.gemini.GeminiHttp;
import com.csstudy.backend.repository.OwnerDocumentRepository;
import com.csstudy.backend.service.InterviewAiService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import com.csstudy.backend.exception.CookieException;
import java.net.URI;
import java.nio.*;
import java.time.Duration;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

public class InterviewAiTest {
    final ObjectMapper json = new ObjectMapper();
    // 채점 기준 답변은 서버 문서(interview-answers)에서 읽는다. 시험은 지어낸 예시 문서를 준다
    OwnerDocumentRepository docs(String text) {
        var docs = mock(OwnerDocumentRepository.class);
        when(docs.findById("interview-answers")).thenReturn(Optional.ofNullable(text == null ? null
                : OwnerDocument.builder().key("interview-answers").json(text).updatedAt(java.time.Instant.now()).build()));
        return docs;
    }
    OwnerDocumentRepository docs() {
        return docs("{\"CHANUNG_QUESTIONS\":[{\"id\":\"cu-rag\",\"category\":\"기술\",\"topic\":\"예시 주제\",\"question\":\"예시 질문\",\"answer\":\"검색 증강 생성을 설명하는 예시 답변\",\"note\":\"예시 메모\"}]}");
    }
    byte[] wav() {
        var b = ByteBuffer.allocate(32044).order(ByteOrder.LITTLE_ENDIAN);
        b.put("RIFF".getBytes()).putInt(32036).put("WAVEfmt ".getBytes()).putInt(16);
        b.putShort((short)1).putShort((short)1).putInt(16000).putInt(32000).putShort((short)2).putShort((short)16);
        b.put("data".getBytes()).putInt(32000); return b.array();
    }
    JsonNode response(String body) {
        return json.valueToTree(Map.of("candidates", List.of(Map.of("finishReason", "STOP", "content", Map.of("parts", List.of(Map.of("text",body)))))));
    }
    // 전송 부분만 가짜로 바꿔 실제 Gemini를 부르지 않는다
    GeminiHttp fakeHttp(InterviewAiService ai) {
        var http = mock(GeminiHttp.class);
        ReflectionTestUtils.setField(ai, "http", http);
        return http;
    }
    @Test public void rejectsMalformedAndOversizeAudio() {
        assertDoesNotThrow(() -> InterviewAiService.validateWav(wav()));
        byte[] bad = wav(); bad[0] = 0;
        assertThrows(CookieException.class, () -> InterviewAiService.validateWav(bad));
        assertThrows(CookieException.class, () -> InterviewAiService.validateWav(new byte[5760045]));
        assertThrows(CookieException.class, () -> InterviewAiService.validateWav(new byte[44]));
    }
    @Test public void disabledServiceAndUnknownQuestionFailClearly() throws Exception {
        var ai = new InterviewAiService(json, docs(), "", "gemini-2.5-flash");
        assertFalse(ai.available());
        assertEquals(503, assertThrows(CookieException.class, () -> ai.transcribe(1, wav())).getErrorCode().status().value());
        assertEquals(400, assertThrows(CookieException.class, () -> ai.grade(1, "forged", "hello")).getErrorCode().status().value());
    }
    @Test public void transcribesWithoutReferenceAnswerAndHandlesBlank() throws Exception {
        var ai = new InterviewAiService(json, docs(), "test-key", "gemini-2.5-flash");
        var http = fakeHttp(ai);
        when(http.post(any(), any(), any(), any())).thenReturn(response("{\"transcript\":\"RAG는 검색 증강 생성입니다.\"}"), response("{\"transcript\":\"\"}"));
        assertEquals("RAG는 검색 증강 생성입니다.", ai.transcribe(1, wav()));
        var body = ArgumentCaptor.forClass(Object.class);
        verify(http).post(eq(URI.create("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent")),
            eq("test-key"), body.capture(), eq(Duration.ofSeconds(60)));
        assertFalse(json.writeValueAsString(body.getValue()).contains("0.85"));
        assertEquals(422, assertThrows(CookieException.class, () -> ai.transcribe(2, wav())).getErrorCode().status().value());
        verify(http, times(2)).post(any(), any(), any(), any());
    }
    @Test public void gradeUsesCanonicalQuestionAndServerSum() throws Exception {
        var ai = new InterviewAiService(json, docs(), "test", "gemini-2.5-flash");
        var http = fakeHttp(ai);
        String grade = "{\"relevance\":35,\"accuracy\":25,\"structure\":15,\"clarity\":8,\"total\":999,\"feedback\":\"근거\",\"strengths\":\"장점\",\"improvements\":\"보완\",\"example\":\"예시\"}";
        // 문서의 번호, 분류, 질문, 답변만 AI에 넘긴다(메모 같은 다른 칸은 넘기지 않는다)
        when(http.post(any(), any(), any(), any())).thenReturn(response(grade));
        assertEquals(83, ai.grade(3, "cu-rag", "관련 정보를 검색합니다").get("total"));
        var body = ArgumentCaptor.forClass(Object.class);
        verify(http).post(any(), any(), body.capture(), any());
        String sent = json.writeValueAsString(body.getValue());
        assertTrue(sent.contains("검색 증강 생성"));
        assertFalse(sent.contains("예시 메모"));
        assertEquals(429, assertThrows(CookieException.class, () -> ai.grade(3,"cu-rag","같은 요청")).getErrorCode().status().value());
        assertThrows(CookieException.class, () -> InterviewAiService.validatedGrade(json.readTree(grade.replace("35", "99"))));
    }
    @Test public void missingOrBrokenAnswerDocumentIsUnknownQuestion() {
        for (String text : new String[] { null, "not-json", "{\"CHANUNG_QUESTIONS\":{}}", "{}" }) {
            var ai = new InterviewAiService(json, docs(text), "test", "gemini-2.5-flash");
            assertEquals(400, assertThrows(CookieException.class, () -> ai.grade(5, "cu-rag", "답변")).getErrorCode().status().value());
        }
    }
    @Test public void providerFailuresDoNotExposeSecrets() throws Exception {
        var ai = new InterviewAiService(json, docs(), "secret", "gemini-2.5-flash");
        var http = fakeHttp(ai);
        when(http.post(any(), any(), any(), any())).thenThrow(new GeminiHttp.StatusException(403));
        var ex = assertThrows(CookieException.class, () -> ai.grade(4,"cu-rag","검색"));
        assertEquals(502, ex.getErrorCode().status().value()); assertFalse(ex.getMessage().contains("secret"));
    }
}

package com.csstudy.backend.chatbot;

import com.csstudy.backend.gemini.GeminiHttp;
import com.csstudy.backend.search.SearchService;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
import java.io.IOException;
import java.net.http.HttpTimeoutException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ChatbotStatsTest {
    private final GeminiClient model = mock(GeminiClient.class);
    private final EscalationClient upper = mock(EscalationClient.class);
    private final ChatbotIndex index = mock(ChatbotIndex.class);
    private final ChatbotQuota quota = mock(ChatbotQuota.class);
    private final ClientAddress address = mock(ClientAddress.class);
    private final SearchService search = mock(SearchService.class);
    private final ChatbotStats stats = new ChatbotStats(model);
    private final ChatbotController controller = new ChatbotController(index, quota, model,
        mock(AuthService.class), address, stats, search, upper);
    private final List<HybridIndex.Chunk> hits = List.of(
        new HybridIndex.Chunk("guide/save", "저장", "/save", "저장 안내\n기록은 계정에 저장됩니다."));

    @BeforeEach
    void setUp() throws Exception {
        when(index.enabled()).thenReturn(true);
        when(index.suggestedGuide(any())).thenReturn(Optional.empty());
        when(index.search(any(), anyBoolean())).thenReturn(hits);
        when(index.withPublicGuides(hits)).thenReturn(hits);
        when(address.resolve(any())).thenReturn("127.0.0.1");
    }

    private void ask(String question) throws Exception {
        controller.ask(new ChatbotController.Question(question), new MockHttpServletRequest());
    }

    private void reply(String question, GeminiClient.Intent intent, String answer) throws Exception {
        when(model.answer(question, hits)).thenReturn(new GeminiClient.Reply(intent, answer));
        ask(question);
    }

    private void expect(long ai, long saved, long redirected, long noEvidence, long failures) {
        var status = stats.adminStatus();
        assertEquals(List.of(ai, saved, redirected, noEvidence, failures), List.of(status.get("aiReplies"),
            status.get("savedReplies"), status.get("redirected"), status.get("noEvidence"), status.get("failures")));
    }

    @Test
    void countsEachQuestionOnceByHowItWasAnswered() throws Exception {
        expect(0, 0, 0, 0, 0);
        reply("인덱스가 뭐야", GeminiClient.Intent.CS, "정렬된 자료구조입니다.");
        expect(1, 0, 0, 0, 0);
        reply("저녁 추천", GeminiClient.Intent.OUT_OF_SCOPE, "");
        reply("추천해줘", GeminiClient.Intent.CLARIFY, "");
        expect(1, 0, 2, 0, 0);
        reply("환불 규정", GeminiClient.Intent.SITE, "근거 부족");
        expect(1, 0, 2, 1, 0);
    }

    @Test
    void answersWithoutGeminiAreSavedReplies() throws Exception {
        reply("저장돼?", GeminiClient.Intent.SITE, "GUIDE 1");
        ask("저장돼?");   // 최근 답변 재사용
        expect(1, 1, 0, 0, 0);
        when(index.suggestedGuide("안내")).thenReturn(Optional.of(new ChatbotIndex.Guide("저장", "/save", "기록은 계정에 저장됩니다.", "안내")));
        ask("안내");
        expect(1, 2, 0, 0, 0);
        var study = new SearchService.StudyQuestion("문제", "본문", "해설");
        when(search.studyQuestion("bank", "q1")).thenReturn(Optional.of(study));
        controller.ask(new ChatbotController.Question("해설 보여줘", new ChatbotController.StudyReference("bank", "q1")),
            new MockHttpServletRequest());
        expect(1, 3, 0, 0, 0);
        verify(model, times(1)).answer(any(), any());
    }

    @Test
    void anEscalatedQuestionIsStillCountedOnce() throws Exception {
        when(upper.configured()).thenReturn(true);
        when(quota.reserveEscalation()).thenReturn(true);
        when(upper.answer("B트리", hits, null)).thenReturn(new GeminiClient.Reply(GeminiClient.Intent.CS, "균형 트리입니다."));
        reply("B트리", GeminiClient.Intent.CS, "근거 부족");
        expect(1, 0, 0, 0, 0);
        when(upper.answer("모름", hits, null)).thenThrow(new IOException());
        reply("모름", GeminiClient.Intent.CS, "근거 부족");
        expect(1, 0, 0, 1, 0);
        assertEquals(2L, stats.adminStatus().get("escalations"));
        assertEquals(1L, stats.adminStatus().get("escalationsUsed"));
    }

    @Test
    void failuresAreCountedByReasonWithoutTheRawMessage() throws Exception {
        when(model.answer("실패", hits)).thenThrow(new HttpTimeoutException("raw"),
            new GeminiHttp.StatusException(429), new GeminiHttp.StatusException(403),
            new GeminiHttp.StatusException(503), new IOException("raw"));
        for (int i = 0; i < 5; i++) ask("실패");
        expect(0, 0, 0, 0, 5);
        var status = stats.adminStatus();
        assertEquals(Map.of("시간 초과", 1L, "호출 한도 초과(429)", 1L, "요청 거절(4xx)", 1L,
            "Gemini 서버 오류(5xx)", 1L, "그 밖의 오류", 1L), status.get("failuresByReason"));
        assertEquals("그 밖의 오류", status.get("lastError"));
        assertNotEquals("", status.get("lastErrorAt"));
        assertFalse(status.toString().contains("raw"));
    }
}

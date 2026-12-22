package com.csstudy.backend.chatbot;

import com.csstudy.backend.search.SearchService;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ChatbotEscalationTest {
    private final GeminiClient model = mock(GeminiClient.class);
    private final EscalationClient upper = mock(EscalationClient.class);
    private final ChatbotIndex index = mock(ChatbotIndex.class);
    private final ChatbotQuota quota = mock(ChatbotQuota.class);
    private final ChatbotStats stats = mock(ChatbotStats.class);
    private final ClientAddress address = mock(ClientAddress.class);
    private final ChatbotController controller = new ChatbotController(index, quota, model,
        mock(AuthService.class), address, stats, mock(SearchService.class), upper);
    private final List<HybridIndex.Chunk> hits = List.of(
        new HybridIndex.Chunk("cs", "DB", "/db", "인덱스는 조회를 빠르게 합니다.\n쓰기는 느려질 수 있습니다."));
    private static final GeminiClient.Reply VERIFIED =
        new GeminiClient.Reply(GeminiClient.Intent.CS, "인덱스는 조회를 빠르게 합니다. [1]");
    private static final GeminiClient.Reply MISQUOTED =
        new GeminiClient.Reply(GeminiClient.Intent.CS, "인덱스는 항상 빠릅니다. [1]");
    private static final GeminiClient.Reply NO_EVIDENCE =
        new GeminiClient.Reply(GeminiClient.Intent.CS, "근거 부족");

    @BeforeEach
    void setUp() throws Exception {
        when(index.enabled()).thenReturn(true);
        when(index.search("질문", false)).thenReturn(hits);
        when(index.withPublicGuides(hits)).thenReturn(hits);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        when(upper.configured()).thenReturn(true);
        when(quota.reserveEscalation()).thenReturn(true);
    }

    private Map<String,Object> ask(GeminiClient.Reply cheap) throws Exception {
        when(model.answer("질문", hits)).thenReturn(cheap);
        return controller.ask(new ChatbotController.Question("질문"), new MockHttpServletRequest());
    }

    @Test
    void verifiedAnswerNeverCallsTheUpperModel() throws Exception {
        var response = ask(VERIFIED);
        assertEquals(true, response.get("grounded"));
        verify(quota, never()).reserveEscalation();
        verify(upper, never()).answer(any(), any(), any());
    }

    @Test
    void generalAnswerWithoutCitationIsNotWeak() throws Exception {
        var response = ask(new GeminiClient.Reply(GeminiClient.Intent.CS, "인덱스는 정렬된 자료구조입니다."));
        assertEquals("ANSWERED", response.get("status"));
        verify(upper, never()).answer(any(), any(), any());
    }

    @Test
    void weakAnswerIsReplacedByAVerifiedUpperAnswer() throws Exception {
        when(upper.answer("질문", hits, null)).thenReturn(VERIFIED);
        for (var cheap : List.of(MISQUOTED, NO_EVIDENCE)) {
            var response = ask(cheap);
            assertEquals("ANSWERED", response.get("status"));
            assertEquals(true, response.get("grounded"));
            assertEquals("인덱스는 조회를 빠르게 합니다. [1]", response.get("answer"));
        }
        verify(stats, times(2)).recordEscalation(true);
    }

    @Test
    void upperAnswerMustPassTheSameVerification() throws Exception {
        when(upper.answer("질문", hits, null)).thenReturn(MISQUOTED);
        var response = ask(MISQUOTED);
        assertEquals(false, response.get("grounded"));
        assertEquals("인덱스는 항상 빠릅니다.", response.get("answer"));
        verify(stats).recordEscalation(false);
    }

    @Test
    void upperRefusalDoesNotOverrideTheFirstAnswer() throws Exception {
        when(upper.answer("질문", hits, null)).thenReturn(new GeminiClient.Reply(GeminiClient.Intent.OUT_OF_SCOPE, "범위 밖"));
        assertEquals("INSUFFICIENT_EVIDENCE", ask(NO_EVIDENCE).get("status"));
    }

    @Test
    void upperFailureKeepsTheFirstAnswer() throws Exception {
        when(upper.answer("질문", hits, null)).thenThrow(new IllegalStateException("down"));
        assertEquals("INSUFFICIENT_EVIDENCE", ask(NO_EVIDENCE).get("status"));
        verify(stats).recordEscalation(false);
    }

    @Test
    void offOrOverLimitSkipsTheUpperModel() throws Exception {
        when(upper.configured()).thenReturn(false);
        assertEquals("INSUFFICIENT_EVIDENCE", ask(NO_EVIDENCE).get("status"));
        verify(quota, never()).reserveEscalation();

        when(upper.configured()).thenReturn(true);
        when(quota.reserveEscalation()).thenReturn(false);
        assertEquals("INSUFFICIENT_EVIDENCE", ask(NO_EVIDENCE).get("status"));
        verify(upper, never()).answer(any(), any(), any());
    }
}

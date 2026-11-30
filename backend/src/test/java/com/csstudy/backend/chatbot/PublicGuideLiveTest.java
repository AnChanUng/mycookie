package com.csstudy.backend.chatbot;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockHttpServletRequest;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@EnabledIfEnvironmentVariable(named="CHATBOT_GUIDE_LIVE", matches="1")
class PublicGuideLiveTest {
    @ParameterizedTest
    @CsvSource({
        "실버 쿠키가 되려면 몇 문제 풀어야 해?,/promotion-exam",
        "이미 공부한 전공 질문은 숨길 수 있어?,/notes",
        "앱에서 오류를 발견했는데 어디에 알려?,/feedback",
        "루비 쿠키가 되면 매달 현금으로 얼마를 받나요?,INSUFFICIENT_EVIDENCE"
    })
    void answersFromPublicReferences(String question, String expected) throws Exception {
        var json = new ObjectMapper();
        var model = new GeminiClient(json,System.getenv("GEMINI_API_KEY"),"gemini-flash-lite-latest","");
        var index = new ChatbotIndex(null,model,json,true);
        var address = mock(ClientAddress.class);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        var controller = new ChatbotController(index,mock(ChatbotQuota.class),model,
            mock(AuthService.class),address,mock(ChatbotStats.class));
        var response = controller.ask(new ChatbotController.Question(question),new MockHttpServletRequest());
        if (expected.startsWith("/")) {
            assertEquals("ANSWERED",response.get("status"));
            assertEquals(true,response.get("grounded"));
            var sources = (List<?>)response.get("sources");
            assertTrue(sources.stream().anyMatch(s -> expected.equals(((Map<?,?>)s).get("url"))));
        } else {
            assertEquals(expected,response.get("status"));
        }
    }
}

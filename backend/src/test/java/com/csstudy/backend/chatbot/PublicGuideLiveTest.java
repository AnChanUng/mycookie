package com.csstudy.backend.chatbot;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockHttpServletRequest;
import com.csstudy.backend.search.SearchService;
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
        "실버 쿠키가 되려면 몇 문제 풀어야 해?,/promotion-exam,50문제",
        "이미 공부한 전공 질문은 숨길 수 있어?,/notes,숨기기",
        "앱에서 오류를 발견했는데 어디에 알려?,/feedback,제보",
        "루비 쿠키가 되면 매달 현금으로 얼마를 받나요?,INSUFFICIENT_EVIDENCE,",
        "승급시험 30문제 중 28개만 맞혀도 통과야?,/promotion-exam,29문제",
        "승급하고 나면 지금까지 푼 문제 수가 0으로 돌아가?,/promotion-exam,초기화",
        "승급 시험은 어디서 봐요?,/promotion-exam,시험 화면",
        "친구랑 대결하려면 어떻게 들어가?,/duel,방 번호",
        "은 쿠키 되려고 같은 문제만 50번 풀어도 돼?,/promotion-exam,한 문제",
        "내 순위 말고 내가 공부한 기록은 어디서 확인해?,/stats,학습 통계",
        "실시간 대결에서 이기면 기프티콘을 며칠 안에 보내줘?,INSUFFICIENT_EVIDENCE,",
        "코딩 공부 끝났는데 오늘 야식 골라줘,OUT_OF_SCOPE,",
        "추천 좀 해줘,CLARIFY,"
    })
    void answersFromPublicReferences(String question, String expected, String requiredText) throws Exception {
        var json = new ObjectMapper();
        var model = new GeminiClient(json,System.getenv("GEMINI_API_KEY"),"gemini-flash-lite-latest","");
        var index = new ChatbotIndex(null,model,json,true);
        var address = mock(ClientAddress.class);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        var controller = new ChatbotController(index,mock(ChatbotQuota.class),model,
            mock(AuthService.class),address,mock(ChatbotStats.class), mock(SearchService.class));
        var body = new ChatbotController.Question(question);
        long start = System.nanoTime();
        var response = controller.ask(body,new MockHttpServletRequest());
        long firstEnd = System.nanoTime();
        if ("1".equals(System.getenv("CHATBOT_REPEAT_TIMING")) &&
                (expected.equals("/notes") || expected.equals("/feedback") || question.startsWith("실버"))) {
            var repeated = controller.ask(body,new MockHttpServletRequest());
            long repeatEnd = System.nanoTime();
            System.out.printf("Guide %s: first=%.2fms repeat=%.2fms%n", expected,
                (firstEnd-start)/1e6, (repeatEnd-firstEnd)/1e6);
            assertEquals(response.get("answer"), repeated.get("answer"));
            assertEquals(response.get("sources"), repeated.get("sources"));
        }
        if (expected.startsWith("/")) {
            assertEquals("ANSWERED",response.get("status"));
            assertEquals(true,response.get("grounded"));
            assertTrue(response.get("answer").toString().contains(requiredText), "답변에 필요한 내용: "+requiredText);
            var sources = (List<?>)response.get("sources");
            assertTrue(sources.stream().anyMatch(s -> expected.equals(((Map<?,?>)s).get("url"))));
        } else {
            assertEquals(expected,response.get("status"));
            assertEquals(List.of(),response.get("sources"));
        }
    }
}

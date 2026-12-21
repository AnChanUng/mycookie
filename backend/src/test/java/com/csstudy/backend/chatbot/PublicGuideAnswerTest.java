package com.csstudy.backend.chatbot;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockHttpServletRequest;
import com.csstudy.backend.search.SearchService;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

// 사이트 안내 질문이 공개 안내 자료(chatbot/public.json)로 근거 있는 답이 되는지 본다.
// 모델(GeminiClient)은 가짜로 두고, 기대한 안내 자료의 원문 한 줄을 인용해 답하게 한다. 실제 API는 부르지 않는다.
// 확인하는 것: 안내 자료에 필요한 문구가 있는지, 인용 검증을 통과해 그 안내 주소가 출처로 나가는지,
// 근거 없는 답, 범위 밖 질문, 되묻기 응답이 그대로 상태로 나가는지
class PublicGuideAnswerTest {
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
        var model = mock(GeminiClient.class);
        when(model.configured()).thenReturn(true);
        when(model.answer(eq(question), anyList())).thenAnswer(call -> {
            List<HybridIndex.Chunk> hits = call.getArgument(1);
            return reply(hits, expected, requiredText);
        });
        var index = new ChatbotIndex(null, model, new ObjectMapper(), true);
        var address = mock(ClientAddress.class);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        var controller = new ChatbotController(index, mock(ChatbotQuota.class), model,
            mock(AuthService.class), address, mock(ChatbotStats.class), mock(SearchService.class),
            mock(EscalationClient.class));

        var response = controller.ask(new ChatbotController.Question(question), new MockHttpServletRequest());

        if (expected.startsWith("/")) {
            assertEquals("ANSWERED", response.get("status"));
            assertEquals(true, response.get("grounded"));
            assertTrue(response.get("answer").toString().contains(requiredText), "답변에 필요한 내용: " + requiredText);
            var sources = (List<?>) response.get("sources");
            assertTrue(sources.stream().anyMatch(s -> expected.equals(((Map<?, ?>) s).get("url"))));
        } else {
            assertEquals(expected, response.get("status"));
            assertEquals(List.of(), response.get("sources"));
        }
    }

    // 기대한 안내 자료에서 필요한 문구가 든 원문 한 줄을 골라 "원문 [번호]"로 답한다. 그런 줄이 없으면 테스트가 실패한다
    private static GeminiClient.Reply reply(List<HybridIndex.Chunk> hits, String expected, String requiredText) {
        switch (expected) {
            case "OUT_OF_SCOPE": return new GeminiClient.Reply(GeminiClient.Intent.OUT_OF_SCOPE, "학습과 사이트 이용 질문에만 답해요.");
            case "CLARIFY": return new GeminiClient.Reply(GeminiClient.Intent.CLARIFY, "어떤 추천이 필요한지 알려 주세요.");
            case "INSUFFICIENT_EVIDENCE": return new GeminiClient.Reply(GeminiClient.Intent.SITE, "근거 부족");
            default:
        }
        for (int i = 0; i < hits.size(); i++) {
            var hit = hits.get(i);
            if (!hit.source().startsWith("guide/") || !expected.equals(hit.url())) continue;
            var line = hit.text().lines().map(String::strip).filter(l -> l.contains(requiredText)).findFirst();
            if (line.isPresent()) return new GeminiClient.Reply(GeminiClient.Intent.SITE, line.get() + " [" + (i + 1) + "]");
        }
        return fail("안내 자료 " + expected + "에 '" + requiredText + "' 문구가 없어요.");
    }
}

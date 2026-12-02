package com.csstudy.backend.chatbot;

import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.entity.User;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.RoleService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ChatbotScopeTest {
    private final GeminiClient parser = new GeminiClient(new ObjectMapper(), "", "", "");
    private final GeminiClient model = mock(GeminiClient.class);
    private final ChatbotIndex index = mock(ChatbotIndex.class);
    private final ChatbotQuota quota = mock(ChatbotQuota.class);
    private final ClientAddress address = mock(ClientAddress.class);
    private final AuthService auth = mock(AuthService.class);
    private final RoleService roles = mock(RoleService.class);
    private final UpdateActivityRepository activity = mock(UpdateActivityRepository.class);
    private final ChatbotController controller = new ChatbotController(index, quota, model,
        auth, address, mock(ChatbotStats.class), activity, roles);
    private final List<HybridIndex.Chunk> hits = List.of(new HybridIndex.Chunk("cs", "DB", "/db", "인덱스"),
        new HybridIndex.Chunk("guide", "전공노트", "/notes", "전공노트\n질문을 고르고 답 보기를 누르세요."));

    private java.util.Map<String,Object> ask(String payload) throws Exception {
        when(index.enabled()).thenReturn(true);
        when(index.search("질문", false)).thenReturn(hits);
        when(index.withPublicGuides(hits)).thenReturn(hits);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        when(quota.reserve(anyString(), eq(false))).thenReturn(9);
        when(model.answer("질문", hits)).thenAnswer(call -> parser.parseReply(payload));
        return controller.ask(new ChatbotController.Question("질문", false), new MockHttpServletRequest());
    }

    @Test
    void recordsOnlyAnAllowlistedTopicForAnOptedInOwnerWithAnAnswer() throws Exception {
        String question = "트랜잭션이 궁금해. 연락처는 010-1234-5678";
        when(index.enabled()).thenReturn(true);
        when(index.search(question, false)).thenReturn(hits);
        when(index.withPublicGuides(hits)).thenReturn(hits);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        when(model.answer(question, hits)).thenReturn(new GeminiClient.Reply(GeminiClient.Intent.CS, "설명"));
        var request = new MockHttpServletRequest();

        controller.ask(new ChatbotController.Question(question, true), request);
        var user = User.builder().id(42L).build();
        when(auth.currentUser(request)).thenReturn(java.util.Optional.of(user));
        controller.ask(new ChatbotController.Question(question, false), request);
        controller.ask(new ChatbotController.Question(question, true), request);
        verifyNoInteractions(activity);
        when(roles.has(java.util.Optional.of(user), Role.OWNER)).thenReturn(true);

        var result = controller.ask(new ChatbotController.Question(question, true), request);
        assertEquals(true, result.get("updateActivitySaved"));
        verify(activity).save(argThat(item -> item.getUser() == user && item.getTopic() == UpdateTopic.DATABASES));

        when(model.answer(question, hits)).thenReturn(new GeminiClient.Reply(GeminiClient.Intent.CLARIFY, ""));
        assertEquals(false, controller.ask(new ChatbotController.Question(question, true), request)
                .get("updateActivitySaved"));
        verifyNoMoreInteractions(activity);
    }

    @ParameterizedTest
    @ValueSource(strings = {"OUT_OF_SCOPE", "CLARIFY"})
    void guidanceReplacesGeneratedTextAndSuppressesSearchHits(String intent) throws Exception {
        var response = ask("{\"intent\":\"" + intent + "\",\"answer\":\"임의의 추천 [1]\"}");
        assertEquals(intent, response.get("status"));
        assertFalse(response.get("answer").toString().contains("임의의 추천"));
        assertEquals(List.of(), response.get("sources"));
        assertEquals(false, response.get("grounded"));
        assertEquals(9, response.get("remainingToday"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"CS", "SITE"})
    void acceptedAnswerKeepsCitations(String intent) throws Exception {
        var response = ask("{\"intent\":\"" + intent + "\",\"answer\":\"질문을 고르고 답 보기를 누르세요. [2]\"}");
        assertEquals("ANSWERED", response.get("status"));
        assertEquals("질문을 고르고 답 보기를 누르세요. [2]", response.get("answer"));
        assertEquals(true, response.get("grounded"));
        assertEquals(1, ((List<?>)response.get("sources")).size());
    }

    @ParameterizedTest
    @ValueSource(strings={"전공노트는 매월 9만 원입니다 [1]", "현금을 지급합니다 [1][99]",
        "질문을 고르고 답 보기를 누르세요. [99]", "현금 환전 메뉴를 누르세요.",
        "질문을 고르고 답 보기를 누르세요. [2]\n현금도 지급됩니다."})
    void siteClaimsNeedEvidenceForEveryLine(String answer) throws Exception {
        var response=ask(new ObjectMapper().writeValueAsString(java.util.Map.of("intent","SITE","answer",answer)));
        assertEquals("INSUFFICIENT_EVIDENCE",response.get("status"));
        assertNotEquals(answer,response.get("answer"));
        assertEquals(false,response.get("grounded"));
        assertEquals(List.of(),response.get("sources"));
    }

    @Test void generalCsWithoutCitationsRemainsUnverified() throws Exception {
        var response=ask("{\"intent\":\"CS\",\"answer\":\"일반 CS 설명입니다.\"}");
        assertEquals("ANSWERED",response.get("status"));
        assertEquals(false,response.get("grounded"));
        assertEquals(List.of(),response.get("sources"));
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({
        "티어 올리는 법 좀 알려줘,/promotion-exam",
        "실버 쿠키 되려면 몇 문제 풀어야 해?,/promotion-exam",
        "이미 공부한 전공 질문은 숨길 수 있어?,/notes",
        "친구랑 같은 문제로 겨루고 싶어,/duel",
        "버그를 발견했는데 어디에 알려?,/feedback",
        "내가 얼마나 공부했는지 어디서 봐?,/stats"
    })
    void paraphrasesCanUsePublicGuidesEvenWhenSearchMisses(String question, String url) throws Exception {
        var publicIndex = new ChatbotIndex(null, model, new ObjectMapper(), true);
        var references = publicIndex.withPublicGuides(List.of());
        var guide = references.stream().filter(c -> c.url().equals(url)).findFirst().orElseThrow();
        int n = references.indexOf(guide) + 1;
        assertTrue(publicIndex.suggestedGuide(question).isEmpty());
        when(index.enabled()).thenReturn(true);
        when(index.withPublicGuides(List.of())).thenReturn(references);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        when(model.answer(question, references)).thenReturn(new GeminiClient.Reply(GeminiClient.Intent.SITE, "GUIDE "+n));
        var response = controller.ask(new ChatbotController.Question(question, false), new MockHttpServletRequest());
        assertEquals(guide.text().substring(guide.text().indexOf('\n')+1)+" ["+n+"]", response.get("answer"));
        assertEquals(true, response.get("grounded"));
    }

    @ParameterizedTest
    @ValueSource(strings={"GUIDE 99","GUIDE 1","근거 부족"})
    void missingOrInvalidGuideCannotProduceSiteAnswer(String selection) throws Exception {
        var response = ask(new ObjectMapper().writeValueAsString(java.util.Map.of("intent","SITE","answer",selection)));
        assertEquals("INSUFFICIENT_EVIDENCE", response.get("status"));
    }

    @Test void gradeSuggestionReturnsPublicGuideWithoutGeneration() throws Exception {
        var publicIndex = new ChatbotIndex(null, model, new ObjectMapper(), true);
        String question = "등급은 어떻게 올라가요?";
        var guide = publicIndex.suggestedGuide(question);
        assertTrue(guide.orElseThrow().text().contains("95점"));
        assertTrue(publicIndex.suggestedGuide(question + " 현금도 주나요?").isEmpty());
        when(index.enabled()).thenReturn(true);
        when(index.suggestedGuide(question)).thenReturn(guide);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        var response = controller.ask(new ChatbotController.Question(question, false), new MockHttpServletRequest());
        assertEquals(guide.get().text() + " [1]", response.get("answer"));
        assertEquals(true, response.get("grounded"));
        verify(quota).reserve(anyString(), eq(false));
        verifyNoInteractions(model);
    }

    @Test
    void unexpectedClassificationReturnsNoModelTextOrSources() throws Exception {
        var response = ask("{\"intent\":\"UNKNOWN\",\"answer\":\"임의 답변\"}");
        assertEquals("UNAVAILABLE", response.get("status"));
        assertEquals(List.of(), response.get("sources"));
    }
}

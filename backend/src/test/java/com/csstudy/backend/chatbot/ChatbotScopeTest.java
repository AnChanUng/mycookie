package com.csstudy.backend.chatbot;

import com.csstudy.backend.search.SearchService;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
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
    private final SearchService search = mock(SearchService.class);
    private final ChatbotQuota quota = mock(ChatbotQuota.class);
    private final ClientAddress address = mock(ClientAddress.class);
    private final ChatbotController controller = new ChatbotController(index, quota, model,
        mock(AuthService.class), address, mock(ChatbotStats.class), search, mock(EscalationClient.class));
    private final List<HybridIndex.Chunk> hits = List.of(new HybridIndex.Chunk("cs", "DB", "/db", "인덱스"),
        new HybridIndex.Chunk("guide", "전공노트", "/notes", "전공노트\n질문을 고르고 답 보기를 누르세요."));

    private java.util.Map<String,Object> ask(String payload) throws Exception {
        when(index.enabled()).thenReturn(true);
        when(index.search("질문", false)).thenReturn(hits);
        when(index.withPublicGuides(hits)).thenReturn(hits);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        when(quota.reserve(anyString(), eq(false), eq(true))).thenReturn(9);
        when(model.answer("질문", hits)).thenAnswer(call -> parser.parseReply(payload));
        return controller.ask(new ChatbotController.Question("질문"), new MockHttpServletRequest());
    }

    @Test
    void savedQuestionExplanationAvoidsSearchAndModelButUsesPersonalQuota() throws Exception {
        var question = new SearchService.StudyQuestion("락", "3. 낙관적 락", "정답은 2번입니다.");
        when(index.enabled()).thenReturn(true);
        when(search.studyQuestion("practical", "prq01")).thenReturn(java.util.Optional.of(question));
        when(address.resolve(any())).thenReturn("127.0.0.1");
        var reference = new ChatbotController.StudyReference("practical", "prq01");
        var reply = controller.ask(new ChatbotController.Question("이 문제 해설 보여 줘", reference), new MockHttpServletRequest());
        assertEquals(question.explanation(), reply.get("answer"));
        assertEquals(true, reply.get("grounded"));
        verify(quota).reserve(anyString(), eq(false), eq(false));
        verify(index, never()).search(anyString(), anyBoolean());
        verifyNoInteractions(model);
    }

    @Test
    void knownGuideUsesOnlyPersonalQuota() throws Exception {
        when(index.enabled()).thenReturn(true);
        when(index.suggestedGuide("등급은 어떻게 올라가요?")).thenReturn(java.util.Optional.of(
            new ChatbotIndex.Guide("등급과 승급", "/promotion-exam", "공식 안내", "등급은 어떻게 올라가요?")));
        when(address.resolve(any())).thenReturn("127.0.0.1");
        var reply = controller.ask(new ChatbotController.Question("등급은 어떻게 올라가요?"), new MockHttpServletRequest());
        assertEquals("공식 안내 [1]", reply.get("answer"));
        verify(quota).reserve(anyString(), eq(false), eq(false));
        verifyNoInteractions(model);
    }

    @Test
    void followUpProvidesOnlyResolvedPublicQuestionAndRejectsUnknownReferences() throws Exception {
        var question = new SearchService.StudyQuestion("락", "3. 낙관적 락", "정답은 2번입니다.");
        when(index.enabled()).thenReturn(true);
        when(search.studyQuestion("practical", "prq01")).thenReturn(java.util.Optional.of(question));
        when(index.search("락 ③번은 왜 틀려요?", false)).thenReturn(hits);
        when(index.withPublicGuides(hits)).thenReturn(hits);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        when(model.answer("③번은 왜 틀려요?", hits, question)).thenReturn(new GeminiClient.Reply(GeminiClient.Intent.CS, "락 때문에 달라요."));
        var reference = new ChatbotController.StudyReference("practical", "prq01");
        var reply = controller.ask(new ChatbotController.Question("③번은 왜 틀려요?", reference), new MockHttpServletRequest());
        assertEquals("락 때문에 달라요.", reply.get("answer"));
        verify(quota).reserve(anyString(), eq(false), eq(true));

        var forged = new ChatbotController.StudyReference("private", "prq01");
        var error = assertThrows(com.csstudy.backend.exception.CookieException.class,
            () -> controller.ask(new ChatbotController.Question("문제 설명해 줘", forged), new MockHttpServletRequest()));
        assertEquals(404, error.getErrorCode().status().value());
        verify(model).answer("③번은 왜 틀려요?", hits, question);
        verifyNoMoreInteractions(model);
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

    @Test void codeIndexIsNotTreatedAsCitation() throws Exception {
        var response=ask("{\"intent\":\"CS\",\"answer\":\"배열의 첫 값은 arr[0]으로 읽습니다.\"}");
        assertEquals("ANSWERED",response.get("status"));
        assertEquals("배열의 첫 값은 arr[0]으로 읽습니다.",response.get("answer"));
        assertEquals(false,response.get("grounded"));
    }

    @Test void quotedCodeBlockNeedsNoLineNumbers() throws Exception {
        var code=List.of(new HybridIndex.Chunk("cs", "정렬", "/sort", "버블 정렬은 이웃한 두 값을 바꿉니다.\nint t = a[j];\na[j] = a[j+1];"));
        when(index.enabled()).thenReturn(true);
        when(index.search("질문", false)).thenReturn(code);
        when(index.withPublicGuides(code)).thenReturn(code);
        when(address.resolve(any())).thenReturn("127.0.0.1");
        String answer="버블 정렬은 이웃한 두 값을 바꿉니다. [1]\n```java\nint t = a[j];\na[j] = a[j+1];\n```";
        when(model.answer("질문", code)).thenReturn(new GeminiClient.Reply(GeminiClient.Intent.CS, answer));
        var response=controller.ask(new ChatbotController.Question("질문"), new MockHttpServletRequest());
        assertEquals("ANSWERED",response.get("status"));
        assertEquals(true,response.get("grounded"));
        assertEquals(1,((List<?>)response.get("sources")).size());

        when(model.answer("질문", code)).thenReturn(new GeminiClient.Reply(GeminiClient.Intent.CS,
            "버블 정렬은 이웃한 두 값을 바꿉니다. [1]\n```\nSystem.exit(0);\n```"));
        var invented=controller.ask(new ChatbotController.Question("질문"), new MockHttpServletRequest());
        assertEquals("ANSWERED",invented.get("status"));
        assertEquals(false,invented.get("grounded"));
        assertEquals(List.of(),invented.get("sources"));
        assertEquals("버블 정렬은 이웃한 두 값을 바꿉니다.\n```\nSystem.exit(0);\n```",invented.get("answer"));
    }

    @Test void csAnswerWithBrokenCitationBecomesUnverified() throws Exception {
        var response=ask("{\"intent\":\"CS\",\"answer\":\"HTTP는 상태를 저장하지 않는 무상태 프로토콜입니다. [1]\\n상태는 쿠키나 세션으로 이어 갑니다. [1]\"}");
        assertEquals("ANSWERED",response.get("status"));
        assertEquals(false,response.get("grounded"));
        assertEquals(List.of(),response.get("sources"));
        assertEquals("HTTP는 상태를 저장하지 않는 무상태 프로토콜입니다.\n상태는 쿠키나 세션으로 이어 갑니다.",response.get("answer"));
    }

    @ParameterizedTest
    @ValueSource(strings={"근거 부족", "근거 부족 [1]"})
    void csWithoutEvidenceAsksForDetailInsteadOfFeedbackMenu(String answer) throws Exception {
        var response=ask(new ObjectMapper().writeValueAsString(java.util.Map.of("intent","CS","answer",answer)));
        assertEquals("INSUFFICIENT_EVIDENCE",response.get("status"));
        assertFalse(((String)response.get("answer")).contains("제보"));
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
        var response = controller.ask(new ChatbotController.Question(question), new MockHttpServletRequest());
        assertEquals(guide.text().substring(guide.text().indexOf('\n')+1)+" ["+n+"]", response.get("answer"));
        assertEquals(true, response.get("grounded"));
        when(quota.reserve(anyString(), eq(false), eq(false))).thenReturn(3);
        var repeated = controller.ask(new ChatbotController.Question(question), new MockHttpServletRequest());
        assertEquals(response.get("answer"), repeated.get("answer"));
        assertEquals(response.get("sources"), repeated.get("sources"));
        assertEquals(3, repeated.get("remainingToday"));
        verify(model, times(1)).answer(question, references);
        verify(index, times(1)).search(question, false);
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
        var response = controller.ask(new ChatbotController.Question(question), new MockHttpServletRequest());
        assertEquals(guide.get().text() + " [1]", response.get("answer"));
        assertEquals(true, response.get("grounded"));
        verify(quota).reserve(anyString(), eq(false), eq(false));
        verifyNoInteractions(model);
    }

    @Test
    void unexpectedClassificationReturnsNoModelTextOrSources() throws Exception {
        var response = ask("{\"intent\":\"UNKNOWN\",\"answer\":\"임의 답변\"}");
        assertEquals("UNAVAILABLE", response.get("status"));
        assertEquals(List.of(), response.get("sources"));
    }
}

package com.csstudy.backend.chatbot;

import com.csstudy.backend.entity.User;
import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.service.RoleService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.server.ResponseStatusException;
import static com.csstudy.backend.chatbot.FriendUpdateController.Depth.DEEP;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FriendConversationSummaryTest {
    private final RoleService roles = mock(RoleService.class);
    private final UpdateActivityRepository activity = mock(UpdateActivityRepository.class);
    private final ChatbotQuota quota = mock(ChatbotQuota.class);
    private final GeminiClient gemini = mock(GeminiClient.class);
    private final FriendUpdateController controller = new FriendUpdateController(roles, activity, quota, gemini);
    private final MockHttpServletRequest request = new MockHttpServletRequest();

    @Test
    void summarizesActualUserProvidedConversationWithoutPersistingIt() throws Exception {
        when(roles.require(request, Role.OWNER)).thenReturn(User.builder().id(7L).build());
        when(gemini.configured()).thenReturn(true);
        var source = """
                나: 요즘 지원 결과가 아쉬워서 다음 면접 준비 방법을 다시 생각하고 있어.
                나: 친구 연락처는 ０１０-１２３４-５６７８
                AI: 준비 기간을 나누는 건 어때?
                """;
        var filtered = """
                나: 요즘 지원 결과가 아쉬워서 다음 면접 준비 방법을 다시 생각하고 있어.
                AI: 준비 기간을 나누는 건 어때?""";
        var summary = "최근에 지원 결과가 아쉬웠어. 요즘은 다음 면접 준비를 어떻게 할지 다시 생각 중이야.";
        when(gemini.summarizeUpdate(filtered, DEEP)).thenReturn(summary);

        var response = controller.generate(new FriendUpdateController.Options(null, DEEP, source, true), request);

        assertEquals(summary, response.getBody().text());
        assertEquals("no-store", response.getHeaders().getCacheControl());
        verify(quota).reserve("friend-update:7", true);
        verifyNoInteractions(activity);

        when(gemini.summarizeUpdate(filtered, DEEP)).thenReturn("친구 홍길동님 연락처는 010-1234-5678이야.");
        assertEquals("", controller.generate(new FriendUpdateController.Options(null, DEEP, source, true), request)
                .getBody().text());
    }

    @Test
    void rejectsMissingConsentAndSkipsTheModelWhenAllLinesAreExcluded() {
        when(roles.require(request, Role.OWNER)).thenReturn(User.builder().id(7L).build());
        assertThrows(ResponseStatusException.class, () -> controller.generate(
                new FriendUpdateController.Options(null, DEEP, "내 얘기", false), request));
        assertThrows(ResponseStatusException.class, () -> controller.generate(
                new FriendUpdateController.Options(null, DEEP, "가".repeat(12001), true), request));
        var response = controller.generate(new FriendUpdateController.Options(null, DEEP,
                "메일은 sample@example.com", true), request);
        assertEquals("", response.getBody().text());
        verifyNoInteractions(activity, quota, gemini);
    }
}

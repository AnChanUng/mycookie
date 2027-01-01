package com.csstudy.backend.algorithm;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class StudyNotifierTest {

    private static final String HOOK = "https://mm.example.test/algorithm";
    private final RestTemplate http = new RestTemplate();
    private final MockRestServiceServer mock = MockRestServiceServer.bindTo(http).build();

    @Test
    void 알림이_꺼져_있으면_등록된_웹훅에도_보내지_않는다() {
        var notifier = new StudyNotifier(http, "", HOOK, "room", false);
        notifier.solved("가", "문제", 1, 2);
        notifier.weekly(1, java.util.List.of(), "");
        mock.verify();
    }

    @Test
    void 웹훅이_비어_있으면_보내지_않는다() {
        new StudyNotifier(http, "", " ", "room", true).solved("가", "문제", 1, 2);
        mock.verify();
    }

    @Test
    void 방을_적었을_때만_운영_알림_웹훅을_같이_쓴다() {
        mock.expect(requestTo("https://mm.example.test/shared")).andExpect(jsonPath("$.channel").value("room")).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        new StudyNotifier(http, "https://mm.example.test/shared", "", "", true).solved("가", "문제", 1, 2);
        new StudyNotifier(http, "https://mm.example.test/shared", "", "room", true).solved("가", "문제", 1, 2);
        mock.verify();
    }

    @Test
    void 푼_사람_수를_알리고_이름과_제목으로_모두를_부를_수_없다() {
        mock.expect(requestTo(HOOK)).andExpect(jsonPath("$.text").value("✅ 가님이 **@\u200ball \\[1차\\]** 문제를 풀었어요 (4/6명)")).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        mock.expect(requestTo(HOOK)).andExpect(jsonPath("$.text").value("🎉 **빙산** 모두 풀었어요! (6/6명)")).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        var notifier = new StudyNotifier(http, "", HOOK, "", true);
        notifier.solved("가", "@all [1차]", 4, 6);
        notifier.solved("나", "빙산", 6, 6);
        mock.verify();
    }

    @Test
    void 보내지_못해도_예외가_새지_않는다() {
        mock.expect(requestTo(HOOK)).andRespond(withServerError());
        assertThatCode(() -> new StudyNotifier(http, "", HOOK, "", true).solved("가", "문제", 1, 2)).doesNotThrowAnyException();
        mock.verify();
    }
}

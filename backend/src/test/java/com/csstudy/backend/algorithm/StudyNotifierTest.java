package com.csstudy.backend.algorithm;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

import java.time.ZonedDateTime;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class StudyNotifierTest {

    private static final String HOOK = "https://mm.example.test/algorithm";
    private final RestTemplate http = new RestTemplate();
    private final MockRestServiceServer mock = MockRestServiceServer.bindTo(http).build();

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 25);

    @Test
    void 한_주는_수요일에_시작해_화요일에_끝난다() {
        assertThat(StudyNotifier.period(LocalDate.of(2026, 12, 23))).isEqualTo("12.23 (수) ~ 12.29 (화)");
        assertThat(StudyNotifier.period(LocalDate.of(2026, 12, 29))).isEqualTo("12.23 (수) ~ 12.29 (화)");
        assertThat(StudyNotifier.period(LocalDate.of(2027, 1, 1))).isEqualTo("12.30 (수) ~ 1.5 (화)");
    }

    @Test
    void 웹훅이_비어_있으면_보내지_않는다() {
        new StudyNotifier(http, "", " ", "room", "").daily("", TODAY, List.of());
        mock.verify();
    }

    @Test
    void 방과_링크는_적었을_때만_붙인다() {
        mock.expect(requestTo(HOOK)).andExpect(content().json("{\"username\":\"마이쿠키\",\"text\":\"#### 코테 1문제 풀어봅시다!\"}", true)).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        mock.expect(requestTo(HOOK)).andExpect(jsonPath("$.channel").value("room"))
                .andExpect(jsonPath("$.text").value("#### 코테 1문제 풀어봅시다!\n12.23 (수) ~ 12.29 (화) (17주차)\n\n* [빙산](https://example.test/1) 푼 사람 2/6명\n* \\[1차\\] 셔틀 푼 사람 6/6명\n\n[풀이 보러 가기](https://example.test/a)")).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        new StudyNotifier(http, "", HOOK, "", "").daily("", TODAY, List.of());
        new StudyNotifier(http, "", HOOK, " room ", "https://example.test/a").daily("17주차", TODAY, List.of(new StudyNotifier.Progress("빙산", "https://example.test/1", 2, 6), new StudyNotifier.Progress("[1차] 셔틀", "javascript:x", 6, 6)));
        mock.verify();
    }

    @Test
    void 방을_적었을_때만_운영_알림_웹훅을_같이_쓴다() {
        mock.expect(requestTo("https://mm.example.test/shared")).andExpect(jsonPath("$.channel").value("room")).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        new StudyNotifier(http, "https://mm.example.test/shared", "", "", "").daily("", TODAY, List.of());
        new StudyNotifier(http, "https://mm.example.test/shared", "", "room", "").daily("", TODAY, List.of());
        mock.verify();
    }

    @Test
    void 푼_사람_수를_알리고_이름과_제목으로_모두를_부를_수_없다() {
        mock.expect(requestTo(HOOK)).andExpect(jsonPath("$.text").value("✅ 가님이 **@\u200ball \\[1차\\]** 문제를 풀었어요 (4/6명)")).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        mock.expect(requestTo(HOOK)).andExpect(jsonPath("$.text").value("🎉 **빙산** 모두 풀었어요! (6/6명)")).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        var notifier = new StudyNotifier(http, "", HOOK, "", "");
        notifier.solved("가", "@all [1차]", 4, 6);
        notifier.solved("나", "빙산", 6, 6);
        mock.verify();
    }

    @Test
    void 보내지_못해도_예외가_새지_않는다() {
        mock.expect(requestTo(HOOK)).andRespond(withServerError());
        assertThatCode(() -> new StudyNotifier(http, "", HOOK, "", "").daily("", TODAY, List.of())).doesNotThrowAnyException();
        mock.verify();
    }

    @Test
    void 주말을_포함해_매일_한국_시각_오전_9시에_보낸다() throws Exception {
        Scheduled at = AlgorithmStudy.class.getMethod("remind").getAnnotation(Scheduled.class);
        assertThat(at.zone()).isEqualTo("Asia/Seoul");
        CronExpression cron = CronExpression.parse(at.cron().replaceAll("^\\$\\{[^:]+:|}$", ""));
        ZonedDateTime friday = ZonedDateTime.parse("2026-12-25T09:00:00+09:00[Asia/Seoul]");
        assertThat(cron.next(friday)).isEqualTo(friday.plusDays(1));
    }
}

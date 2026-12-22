package com.csstudy.backend;

import com.csstudy.backend.scheduler.AlgorithmReminder;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

import java.time.ZonedDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AlgorithmReminderTest {

    private static final String HOOK = "https://mm.example.test/algorithm";
    private final RestTemplate http = new RestTemplate();
    private final MockRestServiceServer mock = MockRestServiceServer.bindTo(http).build();

    @Test
    void 웹훅이_비어_있으면_보내지_않는다() {
        new AlgorithmReminder(http, " ", "", "").daily();
        mock.verify();
    }

    @Test
    void 문구를_보내고_링크가_있으면_붙인다() {
        mock.expect(requestTo(HOOK)).andExpect(content().json("{\"text\":\"#### 코딩테스트 풀자!\"}"))
                .andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        mock.expect(requestTo(HOOK)).andExpect(content().json("{\"text\":\"#### 코딩테스트 풀자!\\n[오늘의 문제 보러 가기](https://example.test/a)\"}"))
                .andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
        new AlgorithmReminder(http, HOOK, "", "").daily();
        new AlgorithmReminder(http, HOOK, "https://example.test/a", "").daily();
        mock.verify();
    }

    @Test
    void 보내지_못해도_예외가_새지_않는다() {
        mock.expect(requestTo(HOOK)).andRespond(withServerError());
        assertThatCode(() -> new AlgorithmReminder(http, HOOK, "", "").daily()).doesNotThrowAnyException();
        mock.verify();
    }

    @Test
    void 주말을_포함해_매일_한국_시각_오전_9시에_보낸다() throws Exception {
        Scheduled at = AlgorithmReminder.class.getMethod("daily").getAnnotation(Scheduled.class);
        assertThat(at.zone()).isEqualTo("Asia/Seoul");
        CronExpression cron = CronExpression.parse(at.cron().replaceAll("^\\$\\{[^:]+:|}$", ""));
        ZonedDateTime friday = ZonedDateTime.parse("2026-12-25T09:00:00+09:00[Asia/Seoul]");
        assertThat(cron.next(friday)).isEqualTo(friday.plusDays(1));
    }
}

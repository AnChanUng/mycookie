package com.csstudy.backend.service.alert;

import com.csstudy.backend.service.GitHubIssueClient;
import com.csstudy.backend.service.MattermostService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.hamcrest.Matchers.startsWith;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ErrorIssueReporterTest {

    static final Instant NOW = Instant.parse("2026-12-23T01:00:00Z");
    GitHubIssueClient github = mock(GitHubIssueClient.class);
    ErrorIssueReporter reporter = new ErrorIssueReporter(github, true, true, 10);

    @BeforeEach
    void setUp() { when(github.enabled()).thenReturn(true); }

    private static ErrorIssueReporter.Problem problem(String exception, String frame, boolean fatal, int count) {
        return new ErrorIssueReporter.Problem(exception, frame, fatal, count, NOW);
    }

    @Test
    void ourBugGoesToTheAgent() {
        reporter.report(List.of(problem("NullPointerException", "RankController.list:213", false, 12)));
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(github).create(eq("[버그] NullPointerException: RankController.list"), body.capture(),
                eq(List.of("버그", "운영 오류", "agent 수정")));
        assertThat(body.getValue()).contains("RankController.list:213", "| 12 |", "2026-12-23 10:00", "<!-- error-key:");
    }

    @Test
    void outagesStayWithPeople() {
        reporter.report(List.of(problem("CannotGetJdbcConnectionException", "UserService.find:10", true, 1),
                problem("IllegalStateException", "DuelService.finish:42", false, 30)));
        verify(github).create(startsWithText("[장애] CannotGetJdbcConnectionException"), anyString(), eq(List.of("인프라", "운영 오류")));
        verify(github, times(1)).create(anyString(), anyString(), anyList());
    }

    @Test
    void errorOutsideOurCodeIsNotGivenToTheAgent() {
        reporter.report(List.of(problem("IOException", "SocketChannel.read", false, 12)));
        verify(github).create(eq("[장애] IOException"), anyString(), eq(List.of("인프라", "운영 오류")));
    }

    @Test
    void sameOpenErrorIsNotRepeatedEvenIfTheLineMoved() {
        ArgumentCaptor<String> first = ArgumentCaptor.forClass(String.class), second = ArgumentCaptor.forClass(String.class);
        reporter.report(List.of(problem("NullPointerException", "RankController.list:213", false, 12)));
        verify(github).hasOpen(eq("운영 오류"), first.capture());
        when(github.hasOpen("운영 오류", first.getValue())).thenReturn(true);
        reporter.report(List.of(problem("NullPointerException", "RankController.list:220", false, 15)));
        verify(github, times(2)).hasOpen(eq("운영 오류"), second.capture());
        assertThat(second.getValue()).isEqualTo(first.getValue());
        verify(github, times(1)).create(anyString(), anyString(), anyList());
    }

    @Test
    void nextErrorIsReportedWhenTheTopOneIsAlreadyOpen() {
        var top = problem("NullPointerException", "RankController.list:213", false, 30);
        when(github.hasOpen("운영 오류", ErrorIssueReporter.marker("NullPointerException@RankController.list"))).thenReturn(true);
        reporter.report(List.of(problem("IOException", "A.b:1", false, 9), top));   // 기준보다 적게 난 오류는 올리지 않는다
        verify(github, never()).create(anyString(), anyString(), anyList());
        reporter.report(List.of(problem("ArithmeticException", "C.d:1", false, 11), problem("IllegalStateException", "DuelService.finish:42", false, 12), top));
        verify(github).create(eq("[버그] IllegalStateException: DuelService.finish"), anyString(), anyList());
        verify(github, times(1)).create(anyString(), anyString(), anyList());
    }

    @Test
    void errorsDuringAnOpenOutageAreNotReported() {
        when(github.hasOpen("운영 오류", ErrorIssueReporter.marker("CannotGetJdbcConnectionException@UserService.find"))).thenReturn(true);
        var outage = problem("CannotGetJdbcConnectionException", "UserService.find:10", true, 1);
        reporter.report(List.of(outage, problem("IllegalStateException", "DuelService.finish:42", false, 30)));
        verify(github, never()).create(anyString(), anyString(), anyList());
        reporter.report(List.of(outage, problem("OutOfMemoryError", "DuelService.finish:42", true, 1)));
        verify(github).create(startsWithText("[장애] OutOfMemoryError"), anyString(), eq(List.of("인프라", "운영 오류")));
    }

    @Test
    void offByDefaultAndLogsWithoutExceptionAreSkipped() {
        new ErrorIssueReporter(github, false, true, 10).report(List.of(problem("NullPointerException", "A.b:1", false, 12)));
        reporter.report(List.of(problem("ERROR 로그", "com.csstudy.backend.X", false, 12)));
        verify(github, never()).create(anyString(), anyString(), anyList());
    }

    @Test
    void agentLabelNeedsItsOwnSwitch() {
        new ErrorIssueReporter(github, true, false, 10).report(List.of(problem("NullPointerException", "A.b:1", false, 12)));
        verify(github).create(anyString(), anyString(), eq(List.of("버그", "운영 오류")));
    }

    @Test
    void githubFailureDoesNotBreakTheAlert() {
        when(github.create(anyString(), anyString(), anyList())).thenThrow(new IllegalStateException("down"));
        assertThatCode(() -> reporter.report(List.of(problem("NullPointerException", "A.b:1", false, 12)))).doesNotThrowAnyException();
    }

    @Test
    @SuppressWarnings("unchecked")
    void alertPassesTheErrorWithoutItsMessage() {
        MattermostService mattermost = mock(MattermostService.class);
        GeminiSummarizer gemini = mock(GeminiSummarizer.class);
        when(mattermost.enabled()).thenReturn(true);
        when(gemini.summarize(anyString())).thenReturn(Optional.empty());
        var alerts = new CriticalErrorAlerts(mattermost, gemini, mock(ObjectProvider.class), false, "test:", true, 3, 30, "");
        alerts.useClock(Clock.fixed(NOW, ZoneOffset.UTC));
        alerts.useIssues(reporter);
        for (int i = 0; i < 3; i++)
            alerts.record(new CriticalErrorAlerts.Event(NOW.minusSeconds(5), "k", "NullPointerException", "사용자가 쓴 글", "RankController.list:213", false));
        alerts.check();
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(github).create(anyString(), body.capture(), anyList());
        assertThat(body.getValue()).doesNotContain("사용자가 쓴 글");
        alerts.check();   // 30분 안에는 다시 확인하지 않는다
        verify(github, times(1)).create(anyString(), anyString(), anyList());
    }

    @Test
    void findsOpenIssueByMarker() {
        RestTemplate http = new RestTemplate();
        var server = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
        server.expect(org.springframework.test.web.client.ExpectedCount.times(2),
                        requestTo(startsWith("https://api.github.com/repos/o/r/issues?state=open&per_page=100&labels=%EC%9A%B4")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("[{\"body\":\"본문 <!-- error-key:abc -->\"},{\"body\":null}]", MediaType.APPLICATION_JSON));
        var client = new GitHubIssueClient(http, "t", "o/r");
        assertThat(client.hasOpen("운영 오류", "<!-- error-key:abc -->")).isTrue();
        assertThat(client.hasOpen("운영 오류", "<!-- error-key:zzz -->")).isFalse();
        server.verify();
    }

    private static String startsWithText(String prefix) { return argThat(s -> s != null && s.startsWith(prefix)); }
}

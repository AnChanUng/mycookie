package com.csstudy.backend;

import com.csstudy.backend.entity.Feedback;
import com.csstudy.backend.repository.FeedbackRepository;
import com.csstudy.backend.service.FeedbackProcessor;
import com.csstudy.backend.service.FeedbackSweeper;
import com.csstudy.backend.service.GitHubIssueClient;
import com.csstudy.backend.service.MattermostService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

// 저장은 됐지만 이슈나 알림을 끝내지 못한 제보를 재처리기가 다시 처리한다(서버 재시작, Kafka 실패, DLT 이후)
@SpringBootTest
@ActiveProfiles("test")
class FeedbackSweeperTest {

    @Autowired FeedbackRepository feedbacks;
    @Autowired FeedbackSweeper sweeper;
    @Autowired FeedbackProcessor processor;
    @MockitoBean GitHubIssueClient github;
    @MockitoBean MattermostService mattermost;

    private final Instant now = Instant.parse("2026-12-09T03:00:00Z");

    @BeforeEach
    void setUp() {
        feedbacks.deleteAll();
        reset(github, mattermost);
        when(github.enabled()).thenReturn(true);
        when(mattermost.enabled()).thenReturn(true);
        when(github.create(anyString(), anyString(), anyList()))
                .thenReturn(new GitHubIssueClient.Issue(500, "https://github.com/x/y/issues/500"));
    }

    private Feedback saved(Duration age) {
        return feedbacks.save(Feedback.builder().kind("bug").title("제목").content("내용")
                .visitorId("v").day(LocalDate.of(2026, 12, 9)).createdAt(now.minus(age)).build());
    }

    @Test
    void finishesStuckFeedbackOnce() {
        Feedback stuck = saved(Duration.ofMinutes(10));

        assertThat(sweeper.sweep(now)).isEqualTo(1);
        Feedback after = feedbacks.findById(stuck.getId()).orElseThrow();
        assertThat(after.getIssueNumber()).isEqualTo(500);
        assertThat(after.getNotifiedAt()).isNotNull();

        // 다시 돌아도 이미 끝난 제보는 건드리지 않는다(이슈, 알림이 두 번 나가지 않는다)
        assertThat(sweeper.sweep(now.plusSeconds(600))).isZero();
        verify(github, times(1)).create(anyString(), anyString(), anyList());
        verify(mattermost, times(1)).postNotice(anyString());
    }

    @Test
    void leavesFreshAndExpiredFeedbackAlone() {
        saved(Duration.ofMinutes(1));   // 요청 안의 처리나 Kafka 재시도가 아직 진행 중일 수 있다
        saved(Duration.ofDays(2));      // 하루 넘게 실패한 제보는 손으로 본다

        assertThat(sweeper.sweep(now)).isZero();
        verify(github, never()).create(anyString(), anyString(), anyList());
    }

    @Test
    void failureIsRetriedNextTime() {
        Feedback stuck = saved(Duration.ofMinutes(10));
        when(github.create(anyString(), anyString(), anyList())).thenThrow(new RuntimeException("GitHub 장애"));

        assertThat(sweeper.sweep(now)).isZero();
        assertThat(feedbacks.findById(stuck.getId()).orElseThrow().getIssueNumber()).isNull();

        reset(github);
        when(github.enabled()).thenReturn(true);
        when(github.create(anyString(), anyString(), anyList()))
                .thenReturn(new GitHubIssueClient.Issue(501, "https://github.com/x/y/issues/501"));
        assertThat(sweeper.sweep(now.plusSeconds(300))).isEqualTo(1);
        assertThat(feedbacks.findById(stuck.getId()).orElseThrow().getIssueNumber()).isEqualTo(501);
    }

    @Test
    void finishedFeedbackDoesNotCrowdOutWhenIssuesAreOff() {
        // GitHub 토큰이 없으면 이슈 번호는 영영 비어 있다. 알림까지 끝난 제보가 한 번에 가져오는 개수를 채워도
        // 그 뒤의 알림 안 된 제보를 찾아야 한다(한 번에 20건씩 가져온다)
        when(github.enabled()).thenReturn(false);
        for (int i = 0; i < 25; i++) {
            Feedback done = saved(Duration.ofMinutes(30));
            done.setNotifiedAt(now.minusSeconds(1200));
            feedbacks.save(done);
        }
        Feedback stuck = saved(Duration.ofMinutes(10));

        assertThat(sweeper.sweep(now)).isEqualTo(1);
        assertThat(feedbacks.findById(stuck.getId()).orElseThrow().getNotifiedAt()).isNotNull();
        verify(mattermost, times(1)).postNotice(anyString());
    }

    @Test
    void concurrentProcessingSendsOnce() throws Exception {
        // Kafka 소비자와 재처리기가 같은 제보를 동시에 처리해도 이슈와 알림은 한 번만 나간다
        Feedback stuck = saved(Duration.ofMinutes(10));
        CountDownLatch inside = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        when(github.create(anyString(), anyString(), anyList())).thenAnswer(inv -> {
            inside.countDown();
            release.await(5, TimeUnit.SECONDS);
            return new GitHubIssueClient.Issue(600, "https://github.com/x/y/issues/600");
        });
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> first = pool.submit(() -> processor.process(stuck.getId()));
            assertThat(inside.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> second = pool.submit(() -> processor.process(stuck.getId()));
            Thread.sleep(200);
            release.countDown();
            first.get(5, TimeUnit.SECONDS);
            second.get(5, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
        verify(github, times(1)).create(anyString(), anyString(), anyList());
        verify(mattermost, times(1)).postNotice(anyString());
        assertThat(feedbacks.findById(stuck.getId()).orElseThrow().getIssueNumber()).isEqualTo(600);
    }
}

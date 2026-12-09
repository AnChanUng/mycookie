package com.csstudy.backend.service;

import com.csstudy.backend.entity.Feedback;
import com.csstudy.backend.repository.FeedbackRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

// 처리를 끝내지 못한 제보를 다시 처리한다.
// 제보는 DB에 먼저 저장되고(이 행이 곧 보낼 일 목록이다) 처리기는 같은 제보를 여러 번 불러도 안전하다.
// 그래서 서버가 저장 직후 꺼졌거나, Kafka 발행이 실패했거나, 소비자가 재시도를 다 쓰고 DLT로 보낸 경우에도
// 여기서 다시 집어 이슈와 알림을 끝낸다. 요청 안의 처리와 Kafka 재시도(약 40초)가 끝난 뒤인 5분 지난 제보만 보고,
// 계속 실패하는 제보가 영원히 돌지 않게 하루 지난 것은 건너뛴다
@Slf4j
@Component
@RequiredArgsConstructor
public class FeedbackSweeper {

    static final Duration SETTLE = Duration.ofMinutes(5);
    static final Duration GIVE_UP = Duration.ofDays(1);
    static final int BATCH = 20;

    private final FeedbackRepository feedbacks;
    private final FeedbackProcessor processor;
    private final GitHubIssueClient github;
    private final MattermostService mattermost;

    @Scheduled(initialDelayString = "${app.feedback.sweep-delay-ms:300000}", fixedDelayString = "${app.feedback.sweep-delay-ms:300000}")
    public void scheduled() {
        sweep(Instant.now());
    }

    /** 다시 처리한 제보 수. */
    public int sweep(Instant now) {
        boolean issues = github.enabled();
        boolean notices = mattermost.enabled();
        if (!issues && !notices) return 0;
        Instant from = now.minus(GIVE_UP);
        Instant to = now.minus(SETTLE);
        List<Feedback> pending = feedbacks.findUnfinished(from, to, issues, notices, PageRequest.of(0, BATCH));
        int done = 0;
        for (Feedback f : pending) {
            boolean needsWork = (issues && f.getIssueNumber() == null) || (notices && f.getNotifiedAt() == null);
            if (!needsWork) continue;
            try {
                processor.process(f.getId());
                done++;
            } catch (Exception e) {
                log.warn("제보 #{} 재처리 실패, 다음 차례에 다시 시도합니다: {}", f.getId(), e.getMessage());
            }
        }
        if (done > 0) log.info("못 끝낸 제보 {}건을 다시 처리했습니다", done);
        return done;
    }
}

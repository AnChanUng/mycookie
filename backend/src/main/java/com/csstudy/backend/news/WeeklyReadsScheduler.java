package com.csstudy.backend.news;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.concurrent.CompletableFuture;

// 매일 아침 7시 30분(기업 소식을 모은 뒤)에 이번 주 추천이 있는지 보고, 없을 때만 고른다.
// 그래서 보통 월요일에 한 번 부르고, 실패하면 다음 날 다시 시도한다. 서버를 켰을 때도 이번 주 것이 없으면 한 번 고른다
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.news.enabled", havingValue = "true")
public class WeeklyReadsScheduler {

    private final WeeklyReads weekly;

    @Scheduled(cron = "${app.news.picks-cron:0 30 7 * * *}", zone = "Asia/Seoul")
    public void daily() {
        weekly.refreshIfMissing(Instant.now());
    }

    @EventListener(ApplicationReadyEvent.class)
    public void firstRun() {
        CompletableFuture.runAsync(() -> weekly.refreshIfMissing(Instant.now())).exceptionally(e -> {
            log.warn("이번 주 읽을거리를 처음 고르지 못했습니다: {}", e.getClass().getSimpleName());
            return null;
        });
    }
}

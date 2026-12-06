package com.csstudy.backend.reels;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// 인스타그램에 새 릴스가 올라오면 10분 안에 첫 화면 Shorts 줄에 뜨도록 주기적으로 읽는다. 서버를 켜고 1분 뒤 처음 읽는다
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.instagram.enabled", havingValue = "true")
public class ReelScheduler {

    private final ReelSync sync;

    @Scheduled(initialDelayString = "${app.instagram.initial-delay-ms:60000}", fixedDelayString = "${app.instagram.sync-delay-ms:600000}")
    public void run() {
        try {
            sync.sync();
        } catch (Exception e) {
            log.warn("인스타그램 릴스 동기화가 멈췄습니다: {}", e.getClass().getSimpleName());
        }
    }
}

package com.csstudy.backend.scheduler;

import com.csstudy.backend.service.MattermostService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

// 매일 오전 9시에 코딩테스트 채널로 문제를 풀자는 알림을 보낸다.
// 운영 알림과 채널이 달라 웹훅을 따로 받고, 비어 있으면 보내지 않는다. 링크를 적으면 문구 아래에 붙인다
@Component
@Slf4j
public class AlgorithmReminder {

    private final MattermostService channel;
    private final String text;

    public AlgorithmReminder(RestTemplate http,
                             @Value("${app.algorithm-reminder.webhook-url:}") String webhookUrl,
                             @Value("${app.algorithm-reminder.link:}") String link,
                             @Value("${app.base-url:http://localhost:3000}") String baseUrl) {
        this.channel = new MattermostService(http, webhookUrl, baseUrl);
        this.text = "#### 코딩테스트 풀자!" + (link.isBlank() ? "" : "\n[오늘의 문제 보러 가기](" + link.strip() + ")");
    }

    @Scheduled(cron = "${app.algorithm-reminder.cron:0 0 9 * * *}", zone = "Asia/Seoul")
    public void daily() {
        try {
            channel.postNotice(text);
        } catch (RuntimeException e) {
            // 예외 문구에 웹훅 주소가 섞일 수 있어 종류만 남긴다
            log.warn("코딩테스트 알림을 보내지 못했습니다: {}", e.getClass().getSimpleName());
        }
    }
}

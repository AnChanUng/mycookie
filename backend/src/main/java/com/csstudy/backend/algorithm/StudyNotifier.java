package com.csstudy.backend.algorithm;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// 코딩테스트 스터디 방으로 보내는 Mattermost 알림. channel에 방(주소의 마지막 부분)을 적으면 켜지고, 웹훅은 운영 알림 것을 같이 쓴다.
// 스터디 전용 웹훅을 따로 적으면 그것을 쓴다. 방을 적지 않았을 때는 운영 채널로 새지 않게 전용 웹훅이 있어야만 보낸다
@Component
@Slf4j
public class StudyNotifier {

    private final RestTemplate http;
    private final String webhookUrl;
    private final String channel;
    private final String link;

    public StudyNotifier(RestTemplate http,
                         @Value("${app.mattermost.webhook-url:}") String sharedWebhookUrl,
                         @Value("${app.algorithm.webhook-url:}") String webhookUrl,
                         @Value("${app.algorithm.channel:}") String channel,
                         @Value("${app.algorithm.reminder-link:}") String link) {
        this.http = http;
        this.channel = channel.strip();
        this.webhookUrl = webhookUrl.isBlank() && !this.channel.isEmpty() ? sharedWebhookUrl.strip() : webhookUrl.strip();
        this.link = link.strip();
    }

    // 이번 주 문제 하나와 푼 사람 수
    record Progress(String title, String url, int done, int total) {}

    /** 매일 아침 알림. 이번 주 기간과 주차, 문제마다 몇 명이 풀었는지 보여 준다(누가 안 풀었는지는 적지 않는다) */
    void daily(String week, LocalDate today, List<Progress> problems) {
        StringBuilder text = new StringBuilder("#### 코테 1문제 풀어봅시다!");
        if (!problems.isEmpty()) {
            text.append('\n').append(period(today)).append(" (").append(plain(week)).append(")\n");
            for (Progress p : problems) {
                boolean linked = p.url() != null && p.url().matches("https?://[^\\s()<>]+");
                text.append("\n* ").append(linked ? "[" + plain(p.title()) + "](" + p.url() + ")" : plain(p.title()))
                        .append(" 푼 사람 ").append(p.done()).append('/').append(p.total()).append("명");
            }
        }
        if (!link.isEmpty()) text.append("\n\n[풀이 보러 가기](").append(link).append(')');
        send(text.toString());
    }

    // 스터디의 한 주는 수요일에 시작해 화요일에 끝난다. 예: 12.23 (수) ~ 12.29 (화)
    static String period(LocalDate today) {
        LocalDate start = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.WEDNESDAY));
        LocalDate end = start.plusDays(6);
        return start.getMonthValue() + "." + start.getDayOfMonth() + " (수) ~ " + end.getMonthValue() + "." + end.getDayOfMonth() + " (화)";
    }

    /** 처음 풀었을 때 한 번. 이름과 제목은 노션에서 온 글이라 서식과 호출(@)로 읽히지 않게 막는다 */
    void solved(String member, String title, int done, int total) {
        send(done >= total && total > 0
                ? "🎉 **" + plain(title) + "** 모두 풀었어요! (" + done + "/" + total + "명)"
                : "✅ " + plain(member) + "님이 **" + plain(title) + "** 문제를 풀었어요 (" + done + "/" + total + "명)");
    }

    private static String plain(String text) {
        return text.replaceAll("[\\r\\n]+", " ").replaceAll("([\\\\`*_\\[\\]()#|~<>])", "\\\\$1").replace("@", "@\u200b");
    }

    private void send(String text) {
        if (webhookUrl.isEmpty()) return;
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            Map<String, String> body = new LinkedHashMap<>(Map.of("username", "마이쿠키", "text", text));
            if (!channel.isEmpty()) body.put("channel", channel);
            http.postForEntity(webhookUrl, new HttpEntity<>(body, headers), String.class);
        } catch (RuntimeException e) {
            // 예외 문구에 웹훅 주소가 섞일 수 있어 종류만 남긴다
            log.warn("코딩테스트 알림을 보내지 못했습니다: {}", e.getClass().getSimpleName());
        }
    }
}

package com.csstudy.backend.algorithm;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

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
    private final boolean enabled;

    public StudyNotifier(RestTemplate http,
                         @Value("${app.mattermost.webhook-url:}") String sharedWebhookUrl,
                         @Value("${app.algorithm.webhook-url:}") String webhookUrl,
                         @Value("${app.algorithm.channel:}") String channel,
                         @Value("${app.algorithm.notifications-enabled:false}") boolean enabled) {
        this.http = http;
        this.enabled = enabled;
        this.channel = channel.strip();
        this.webhookUrl = webhookUrl.isBlank() && !this.channel.isEmpty() ? sharedWebhookUrl.strip() : webhookUrl.strip();
    }

    /** 처음 풀었을 때 한 번. 이름과 제목은 노션에서 온 글이라 서식과 호출(@)로 읽히지 않게 막는다 */
    void solved(String member, String title, int done, int total) {
        send(done >= total && total > 0
                ? "🎉 **" + plain(title) + "** 모두 풀었어요! (" + done + "/" + total + "명)"
                : "✅ " + plain(member) + "님이 **" + plain(title) + "** 문제를 풀었어요 (" + done + "/" + total + "명)");
    }

    record WeeklyProgress(String name, int solved, int total) {}

    boolean configured() { return enabled && !webhookUrl.isEmpty(); }

    void weekly(int week, List<WeeklyProgress> progress, String unavailable) {
        StringBuilder text = new StringBuilder("오늘은 알고리즘 스터디 하는날입니다.");
        if (week == 0) {
            text.append("\n").append(unavailable);
        } else {
            text.append("\n\n**이번 주 현황 (").append(week).append("주차)**");
            for (WeeklyProgress row : progress) {
                long percent = row.total() == 0 ? 0 : Math.round(row.solved() * 100.0 / row.total());
                text.append("\n- ").append(plain(row.name())).append(" ").append(row.solved())
                        .append("/").append(row.total()).append("문제 (").append(percent).append("%)");
            }
        }
        text.append("\n\n[라이노 스터디](https://mycookie.dev/rhino)");
        send(text.toString());
    }

    private static String plain(String text) {
        return text.replaceAll("[\\r\\n]+", " ").replaceAll("([\\\\`*_\\[\\]()#|~<>])", "\\\\$1").replace("@", "@\u200b");
    }

    private void send(String text) {
        if (!configured()) return;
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

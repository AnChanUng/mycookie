package com.csstudy.backend.service.alert;

import com.csstudy.backend.service.MattermostService;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

// DB 커넥션을 기다리는 요청이 1분 넘게 끊기지 않으면 Mattermost로 알린다(잠깐 몰렸다 풀리는 것은 알리지 않는다).
// 커넥션을 못 얻어 오류가 나는 것(기본 30초)은 CriticalErrorAlerts가 알리고, 여기서는 오류 없이 느려지기만 하는 때를 잡는다.
// 공용 @Scheduled 스레드는 하나뿐이라 다른 예약 작업이 커넥션을 기다리면 같이 멈춘다. 그래서 전용 스레드로 본다
@Slf4j
@Component
public class PoolWaitAlert {

    private static final long CHECK_SECONDS = 5;

    private final MattermostService mattermost;
    private final DataSource dataSource;
    private final boolean enabled;
    private final Duration limit;
    private final Duration cooldown;
    private final String grafanaUrl;
    private ScheduledExecutorService worker;
    private Instant waitingSince;
    private Instant quietUntil = Instant.MIN;

    public PoolWaitAlert(MattermostService mattermost, DataSource dataSource,
                         @Value("${app.alert.enabled:true}") boolean enabled,
                         @Value("${app.alert.pool-wait-seconds:60}") int waitSeconds,
                         @Value("${app.alert.cooldown-minutes:30}") int cooldownMinutes,
                         @Value("${app.alert.grafana-url:}") String grafanaUrl) {
        this.mattermost = mattermost;
        this.dataSource = dataSource;
        this.enabled = enabled;
        this.limit = Duration.ofSeconds(Math.max(1, waitSeconds));
        this.cooldown = Duration.ofMinutes(Math.max(1, cooldownMinutes));
        this.grafanaUrl = grafanaUrl == null ? "" : grafanaUrl.trim().replaceAll("/+$", "");
    }

    // 웹훅이 없는 환경(스테이징, 로컬)에서는 스레드도 만들지 않는다
    @EventListener(ApplicationReadyEvent.class)
    synchronized void start() {
        if (!enabled || !mattermost.enabled() || worker != null) return;
        worker = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "pool-wait-alert");
            t.setDaemon(true);
            return t;
        });
        worker.scheduleWithFixedDelay(() -> {
            try {
                check(Instant.now());
            } catch (RuntimeException e) {
                log.warn("커넥션 풀 확인에 실패했습니다({})", e.getClass().getSimpleName());
            }
        }, CHECK_SECONDS, CHECK_SECONDS, TimeUnit.SECONDS);
    }

    @PreDestroy
    synchronized void stop() {
        if (worker != null) worker.shutdownNow();
    }

    void check(Instant now) {
        HikariPoolMXBean pool = pool();
        int pending = pool == null ? 0 : pool.getThreadsAwaitingConnection();
        if (pending == 0) {
            waitingSince = null;
            return;
        }
        if (waitingSince == null) waitingSince = now;
        Duration waited = Duration.between(waitingSince, now);
        if (waited.compareTo(limit) < 0 || now.isBefore(quietUntil)) return;
        String message = "#### :hourglass_flowing_sand: [주의] DB 커넥션 대기가 " + waited.toSeconds() + "초째 이어지고 있어요\n"
                + "- 기다리는 요청 " + pending + "개, 사용 중인 커넥션 " + pool.getActiveConnections() + "/" + pool.getTotalConnections() + "개\n"
                + "- 오류는 아직 없어도 모든 화면이 느려질 수 있어요. 오래 걸리는 쿼리나 한꺼번에 몰린 저장 요청이 있는지 확인해 주세요."
                + (grafanaUrl.isEmpty() ? "" : "\n\n[📊 Grafana에서 커넥션 풀 보기](" + grafanaUrl + "/d/mycookie-server?from=now-30m&to=now)")
                + "\n\n_" + cooldown.toMinutes() + "분 동안 다시 알리지 않아요._";
        try {
            mattermost.postNotice(message);
            quietUntil = now.plus(cooldown);
        } catch (RuntimeException e) {
            log.warn("커넥션 풀 알림을 보내지 못했습니다({})", e.getClass().getSimpleName());   // 다음 확인 때 다시 보낸다
        }
    }

    private HikariPoolMXBean pool() {
        try {
            return dataSource.isWrapperFor(HikariDataSource.class) ? dataSource.unwrap(HikariDataSource.class).getHikariPoolMXBean() : null;
        } catch (SQLException e) {
            return null;
        }
    }
}

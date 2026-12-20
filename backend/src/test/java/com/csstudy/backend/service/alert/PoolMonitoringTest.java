package com.csstudy.backend.service.alert;

import com.csstudy.backend.service.MattermostService;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalManagementPort;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

// 홈서버와 같은 설정(관리 포트를 따로 두고 prometheus만 연다)에서 실제 커넥션 풀을 가득 채워 지표와 알림을 확인한다
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "management.server.port=0",
        "management.endpoints.web.exposure.include=health,prometheus",
        "spring.datasource.hikari.maximum-pool-size=3",
        "spring.datasource.url=jdbc:h2:mem:pool-monitoring;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;INIT=CREATE DOMAIN IF NOT EXISTS BLOB AS BYTEA"})
@AutoConfigureObservability(tracing = false)
@ActiveProfiles("test")
class PoolMonitoringTest {

    @Autowired DataSource dataSource;
    @Autowired TestRestTemplate http;
    @LocalServerPort int port;
    @LocalManagementPort int managementPort;

    private double metric(String name) {
        String body = http.getForObject("http://localhost:" + managementPort + "/actuator/prometheus", String.class);
        Matcher m = Pattern.compile("^" + name + "\\{[^}]*} (\\S+)$", Pattern.MULTILINE).matcher(body);
        assertThat(m.find()).as(name).isTrue();
        return Double.parseDouble(m.group(1));
    }

    @Test
    void waitingRequestsShowUpInMetricsAndAlertOnlyAfterAMinute() throws Exception {
        HikariDataSource pool = dataSource.unwrap(HikariDataSource.class);
        MattermostService mattermost = mock(MattermostService.class);
        PoolWaitAlert alert = new PoolWaitAlert(mattermost, dataSource, true, 60, 30, "http://grafana.test/");
        Instant t = Instant.parse("2026-12-21T01:00:00Z");
        List<Connection> held = new ArrayList<>();
        List<Thread> waiters = new ArrayList<>();
        try {
            for (int i = 0; i < 3; i++) held.add(dataSource.getConnection());
            for (int i = 0; i < 2; i++) {
                Thread w = new Thread(() -> {
                    try (Connection ignored = dataSource.getConnection()) { /* 얻자마자 돌려준다 */ } catch (Exception ignored) { /* 테스트 끝 */ }
                });
                w.start();
                waiters.add(w);
            }
            for (int i = 0; i < 100 && pool.getHikariPoolMXBean().getThreadsAwaitingConnection() < 2; i++) Thread.sleep(20);

            assertThat(metric("hikaricp_connections_active")).isEqualTo(3);
            assertThat(metric("hikaricp_connections_pending")).isEqualTo(2);

            alert.check(t);
            alert.check(t.plusSeconds(59));
            verify(mattermost, never()).postNotice(anyString());
            // 보내다 실패하면 다음 확인 때 다시 보내고, 보낸 뒤에는 30분 동안 조용하다
            when(mattermost.postNotice(anyString())).thenThrow(new IllegalStateException("down")).thenReturn(true);
            alert.check(t.plusSeconds(60));
            alert.check(t.plusSeconds(65));
            alert.check(t.plusSeconds(70));
            alert.check(t.plusSeconds(65 + 29 * 60));
            ArgumentCaptor<String> text = ArgumentCaptor.forClass(String.class);
            verify(mattermost, times(2)).postNotice(text.capture());
            assertThat(text.getValue()).contains("65초째", "기다리는 요청 2개", "3/3개", "http://grafana.test/d/mycookie-server").doesNotContain("·");
            alert.check(t.plusSeconds(65 + 30 * 60));
            verify(mattermost, times(3)).postNotice(anyString());
        } finally {
            for (Connection c : held) c.close();
            for (Thread w : waiters) w.join(5000);
        }

        // HikariCP는 지표 값을 1초 동안 기억해 둔다
        Thread.sleep(1100);
        // 대기가 풀리면 시간을 처음부터 다시 잰다
        assertThat(metric("hikaricp_connections_pending")).isZero();
        assertThat(metric("hikaricp_connections_acquire_seconds_count")).isGreaterThanOrEqualTo(5);
        alert.check(t.plusSeconds(7200));
        verify(mattermost, times(3)).postNotice(anyString());
    }

    @Test
    void theServicePortNeverServesMetrics() {
        ResponseEntity<String> res = http.getForEntity("http://localhost:" + port + "/actuator/prometheus", String.class);
        assertThat(res.getStatusCode().is4xxClientError()).isTrue();
        assertThat(String.valueOf(res.getBody())).doesNotContain("hikaricp");
        assertThat(http.getForEntity("http://localhost:" + managementPort + "/actuator/env", String.class).getStatusCode().value()).isEqualTo(404);
    }
}

package com.csstudy.backend.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// 열려 있는 화면에 읽지 않은 수와 새 알림을 바로 보낸다. 알림 자체는 DB에 있으므로 연결이 없거나 끊겨도 잃지 않는다
@Slf4j
@Service
public class NotificationStreamService {

    static final int PER_USER = 5;   // 한 계정이 여는 탭과 기기. 넘으면 가장 오래된 연결을 닫는다

    private final NotificationService notifications;
    private final ObjectMapper json;
    private final int maxClients;
    private final Map<Long, Deque<SseConnection>> clients = new HashMap<>();   // clients를 잠그고 쓴다
    private int total;
    // 알림을 읽어 보낼 내용을 만드는 일과 보내는 일. 요청을 처리하는 스레드와 DB 연결을 붙잡지 않는다
    private final ExecutorService delivery;

    public NotificationStreamService(NotificationService notifications, ObjectMapper json,
                                     @Value("${app.notification.max-streams:500}") int maxClients) {
        this.notifications = notifications;
        this.json = json;
        this.maxClients = maxClients;
        this.delivery = Executors.newFixedThreadPool(4, task -> {
            Thread thread = new Thread(task, "notification-stream");
            thread.setDaemon(true);
            return thread;
        });
    }

    /** 자리가 없으면 null. 화면은 1분마다 조회로 대신한다. */
    public SseEmitter subscribe(Long userId) {
        SseConnection client = new SseConnection(delivery, List.of(event(Map.of("unread", notifications.unread(userId)))), c -> remove(userId, c));
        SseConnection oldest = null;
        synchronized (clients) {
            Deque<SseConnection> mine = clients.get(userId);
            if (mine != null && mine.size() >= PER_USER) oldest = mine.peekFirst();
            else if (total >= maxClients) return null;
            clients.computeIfAbsent(userId, key -> new ArrayDeque<>()).addLast(client);
            total++;
        }
        if (oldest != null) oldest.close();
        client.schedule();
        return client.emitter;
    }

    private void remove(Long userId, SseConnection client) {
        synchronized (clients) {
            Deque<SseConnection> mine = clients.get(userId);
            if (mine == null || !mine.remove(client)) return;
            total--;
            if (mine.isEmpty()) clients.remove(userId);
        }
    }

    private List<SseConnection> of(Long userId) {
        synchronized (clients) { return List.copyOf(clients.getOrDefault(userId, new ArrayDeque<>())); }
    }

    public int connected() { synchronized (clients) { return total; } }

    @TransactionalEventListener(fallbackExecution = true)
    public void changed(NotificationService.Changed change) {
        if (of(change.userId()).isEmpty()) return;
        delivery.execute(() -> {
            try {
                SseConnection.Event event = event(notifications.update(change));
                of(change.userId()).forEach(client -> client.offer(event));
            } catch (RuntimeException e) {
                log.warn("알림을 실시간으로 보내지 못함(목록에는 남아 있음): {}", e.getClass().getSimpleName());
            }
        });
    }

    private SseConnection.Event event(Map<String, Object> data) {
        try { return new SseConnection.Event(null, "notification", json.writeValueAsString(data)); }
        catch (JsonProcessingException e) { throw new IllegalStateException(e); }
    }

    @Scheduled(fixedDelay = 15000)
    public void heartbeat() { all().forEach(client -> client.offer(SseConnection.HEARTBEAT)); }

    private List<SseConnection> all() {
        synchronized (clients) { return clients.values().stream().flatMap(Collection::stream).toList(); }
    }

    @PreDestroy
    public void close() {
        all().forEach(SseConnection::close);
        delivery.shutdownNow();
    }
}

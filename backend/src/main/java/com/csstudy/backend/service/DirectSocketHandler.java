package com.csstudy.backend.service;

import com.csstudy.backend.entity.User;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.util.*;
import java.util.concurrent.*;

/**
 * 1:1 채팅의 실시간 연결. 브라우저는 웹소켓에 머리말을 붙일 수 없고 주소에 토큰을 넣으면 기록에 남으므로,
 * 연결한 뒤 첫 메시지로 토큰을 받아 확인한다. 확인 전에는 아무것도 보내지 않는다.
 * 메시지는 DB에 저장되므로 연결이 끊겨도 잃지 않는다. 화면은 다시 붙을 때 대화를 새로 읽는다.
 */
@Slf4j
@Component
public class DirectSocketHandler extends TextWebSocketHandler {

    static final int PER_USER = 5;
    static final int GUESTS_MAX = 100, GUESTS_PER_IP = 20;   // 아직 로그인 확인을 하지 않은 연결
    public static final String IP = "ip";      // WebSocketConfig가 연결 속성에 넣는 접속 주소
    static final int FRAMES_PER_WINDOW = 60;
    static final long WINDOW_MS = 10_000, AUTH_MS = 10_000, SILENT_MS = 80_000, TOKEN_CHECK_MS = 60_000;
    private static final long CLOSE_MS = 3_000;
    private static final int SEND_TIME_MS = 5_000, SEND_BUFFER = 256 * 1024;

    private static final class Client {
        final WebSocketSession session;
        final String ip;
        final long openedAt = now();
        volatile long seenAt = openedAt, checkedAt = openedAt;
        volatile Long userId;
        volatile String token;
        long windowAt = openedAt;   // 아래 둘은 한 연결의 메시지를 차례로 처리하는 스레드만 쓴다
        int frames;
        Client(WebSocketSession session) { this.session = new ConcurrentWebSocketSessionDecorator(session, SEND_TIME_MS, SEND_BUFFER); ip = String.valueOf(session.getAttributes().get(IP)); }
    }

    private final AuthService auth;
    private final DirectChatService chat;
    private final ObjectMapper json;
    private final int maxClients;
    private final Map<String, Client> clients = new HashMap<>();              // clients를 잠그고 둘 다 쓴다
    private final Map<Long, Deque<Client>> byUser = new HashMap<>();
    private final ExecutorService delivery;
    // 예약 작업은 스레드 하나를 함께 써서 오래 걸리는 작업이 있으면 신호가 끊긴다. 그래서 따로 둔다
    private final ScheduledExecutorService pulse;

    public DirectSocketHandler(AuthService auth, DirectChatService chat, ObjectMapper json,
                               @Value("${app.direct.max-sockets:500}") int maxClients) {
        this.auth = auth;
        this.chat = chat;
        this.json = json;
        this.maxClients = maxClients;
        ThreadFactory daemon = task -> {
            Thread thread = new Thread(task, "direct-socket");
            thread.setDaemon(true);
            return thread;
        };
        this.delivery = Executors.newFixedThreadPool(4, daemon);
        this.pulse = Executors.newSingleThreadScheduledExecutor(daemon);
        pulse.scheduleWithFixedDelay(this::heartbeat, 25, 25, TimeUnit.SECONDS);
    }

    private static long now() { return System.nanoTime() / 1_000_000; }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        // 상대가 받지 않는 연결에 보내느라 스레드가 오래 묶이지 않게 한다(Tomcat 기본값 20초)
        if (session instanceof org.springframework.web.socket.adapter.NativeWebSocketSession wrapper) {
            var raw = wrapper.getNativeSession(jakarta.websocket.Session.class);
            if (raw != null) {
                raw.getUserProperties().put("org.apache.tomcat.websocket.BLOCKING_SEND_TIMEOUT", (long) SEND_TIME_MS);
                // 끊겠다는 말에 답하지 않는 연결을 붙잡고 있지 않는다(Tomcat 기본값 3분)
                raw.getUserProperties().put("org.apache.tomcat.websocket.SESSION_CLOSE_TIMEOUT", CLOSE_MS);
            }
        }
        Client client = new Client(session);
        synchronized (clients) {
            List<Client> guests = clients.values().stream().filter(c -> c.userId == null).toList();
            boolean room = guests.size() < GUESTS_MAX && guests.stream().filter(c -> c.ip.equals(client.ip)).count() < GUESTS_PER_IP;
            if (clients.size() < maxClients && room) { clients.put(session.getId(), client); return; }
        }
        close(client, CloseStatus.SERVICE_OVERLOAD);   // 화면은 HTTP 조회로 대신한다
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        Client client;
        synchronized (clients) { client = clients.get(session.getId()); }
        if (client == null) return;
        long now = now();
        client.seenAt = now;
        if (now - client.windowAt > WINDOW_MS) { client.windowAt = now; client.frames = 0; }
        if (++client.frames > FRAMES_PER_WINDOW) { drop(client, CloseStatus.POLICY_VIOLATION); return; }

        JsonNode body;
        try { body = json.readTree(message.getPayload()); }
        catch (JsonProcessingException e) { drop(client, CloseStatus.BAD_DATA); return; }
        String type = body.path("type").asText("");
        if (client.userId == null) {
            if (type.equals("auth")) login(client, body.path("token").asText(""));
            else drop(client, CloseStatus.POLICY_VIOLATION);
            return;
        }
        if (type.equals("pong")) return;
        String ref = body.path("ref").asText("");
        try {
            // 로그아웃한 뒤에 남은 연결로 보내지 못하게 HTTP 요청처럼 매번 토큰을 확인한다
            Long me = auth.userOf(client.token).map(User::getId).orElse(null);
            if (me == null) { deny(client); return; }
            long threadId = body.path("threadId").asLong();
            Object result = switch (type) {
                case "send" -> chat.send(me, threadId, body.path("text").asText(""), body.path("clientId").asText(""));
                case "read" -> { chat.read(me, threadId, body.path("last").asLong()); yield Map.of(); }
                default -> throw new CookieException(CookieErrorCode.INVALID_REQUEST);
            };
            send(client, Map.of("type", "done", "ref", ref, "result", result));
        } catch (CookieException e) {
            send(client, Map.of("type", "failed", "ref", ref, "error", String.valueOf(e.getMessage())));
        } catch (RuntimeException e) {
            log.warn("1:1 채팅 웹소켓 요청을 처리하지 못함: {}", e.getClass().getSimpleName());
            send(client, Map.of("type", "failed", "ref", ref, "error", "처리하지 못했습니다. 잠시 후 다시 시도해 주세요."));
        }
    }

    private void login(Client client, String token) {
        Long userId = token.isEmpty() || token.length() > 200 ? null : auth.userOf(token).map(User::getId).orElse(null);
        if (userId == null) { deny(client); return; }
        Client oldest = null;
        synchronized (clients) {
            if (!clients.containsKey(client.session.getId())) return;   // 확인하는 사이 끊겼다
            Deque<Client> mine = byUser.computeIfAbsent(userId, key -> new ArrayDeque<>());
            if (mine.size() >= PER_USER) oldest = mine.peekFirst();
            client.token = token;
            client.userId = userId;
            mine.addLast(client);
        }
        if (oldest != null) drop(oldest, CloseStatus.SERVICE_OVERLOAD);
        send(client, Map.of("type", "ready"));
    }

    // 화면이 다시 붙지 않게 이유를 먼저 알리고 끊는다
    private void deny(Client client) {
        send(client, Map.of("type", "denied"));
        drop(client, CloseStatus.POLICY_VIOLATION);
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void pushed(DirectChatService.Pushed event) {
        List<Client> targets;
        synchronized (clients) { targets = List.copyOf(byUser.getOrDefault(event.userId(), new ArrayDeque<>())); }
        // 로그아웃하거나 비밀번호를 바꾼 뒤 남은 연결에는 보내지 않는다
        targets.forEach(client -> run(() -> {
            if (valid(client)) send(client, event.body());
            else deny(client);
        }, client));
    }

    /** 살아 있는지 확인하고, 응답이 없거나 로그아웃한 연결을 정리한다. 프록시가 조용한 연결을 끊는 것도 막는다. */
    void heartbeat() {
        long now = now();
        List<Client> all;
        synchronized (clients) { all = List.copyOf(clients.values()); }
        for (Client client : all) {
            if (client.userId == null) { if (now - client.openedAt > AUTH_MS) drop(client, CloseStatus.POLICY_VIOLATION); continue; }
            if (now - client.seenAt > SILENT_MS) { drop(client, CloseStatus.SESSION_NOT_RELIABLE); continue; }
            boolean check = now - client.checkedAt > TOKEN_CHECK_MS;
            if (check) client.checkedAt = now;
            run(() -> send(client, Map.of("type", "ping")), client);
            if (check) run(() -> { if (!valid(client)) deny(client); }, client);
        }
    }

    private boolean valid(Client client) { return auth.userOf(client.token).isPresent(); }

    // DB가 잠깐 안 되면 연결을 끊는다. 화면은 다시 붙으면서 놓친 것을 읽는다
    private void run(Runnable work, Client client) {
        try {
            delivery.execute(() -> {
                try { work.run(); }
                catch (RuntimeException e) {
                    log.warn("1:1 채팅 소식을 보내지 못함: {}", e.getClass().getSimpleName());
                    drop(client, CloseStatus.SERVICE_OVERLOAD);
                }
            });
        } catch (RejectedExecutionException ignored) { /* 서버를 내리는 중 */ }
    }

    private void send(Client client, Map<String, Object> body) {
        try { client.session.sendMessage(new TextMessage(json.writeValueAsString(body))); }
        catch (Exception e) { drop(client, CloseStatus.SESSION_NOT_RELIABLE); }   // 느리거나 끊긴 연결. 화면이 다시 붙어 놓친 것을 읽는다
    }

    private void drop(Client client, CloseStatus status) {
        remove(client.session.getId());
        close(client, status);
    }

    private static void close(Client client, CloseStatus status) {
        try { client.session.close(status); } catch (Exception ignored) { /* 이미 끊김 */ }
    }

    private void remove(String id) {
        synchronized (clients) {
            Client client = clients.remove(id);
            if (client == null || client.userId == null) return;
            Deque<Client> mine = byUser.get(client.userId);
            if (mine == null) return;
            mine.remove(client);
            if (mine.isEmpty()) byUser.remove(client.userId);
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) { remove(session.getId()); }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable error) { remove(session.getId()); }

    public long guests() { synchronized (clients) { return clients.values().stream().filter(c -> c.userId == null).count(); } }

    @PreDestroy
    public void close() {
        List<Client> all;
        synchronized (clients) { all = List.copyOf(clients.values()); }
        all.forEach(client -> drop(client, CloseStatus.GOING_AWAY));
        pulse.shutdownNow();
        delivery.shutdownNow();
    }
}

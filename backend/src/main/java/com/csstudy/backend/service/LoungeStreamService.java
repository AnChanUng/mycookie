package com.csstudy.backend.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 라운지 실시간 연결(SSE). 접속자가 몰려도 메시지가 조용히 사라지거나, 느린 한 사람이 모두를 막지 않게 한다.
 *
 * <ul>
 *   <li>접속자마다 자기 대기열을 갖고, 공용 스레드 몇 개가 대기열이 찬 사람만 차례로 비운다(느린 사람은 자기 대기열만 밀린다)</li>
 *   <li>대기열이 넘치면 메시지를 버리지 않고 그 연결을 끊는다. 화면이 다시 붙으면 놓친 글이나 목록 전체를 받으므로 빠지는 글이 없다</li>
 *   <li>글이 담긴 이벤트에는 번호(id)를 붙인다. 브라우저가 다시 붙을 때 마지막 번호를 돌려주면 그 뒤의 글만 보낸다</li>
 *   <li>새 글은 그 글 하나만, 입장과 퇴장은 참여자 목록만 보낸다. 전체 목록은 처음 연결과 목록이 바뀐 때(삭제, 반응)만 보낸다</li>
 *   <li>보낼 내용은 한 번만 JSON으로 만들어 모든 접속자에게 같은 문자열을 쓴다</li>
 * </ul>
 */
@Slf4j
@Service
public class LoungeStreamService {

    private static final int QUEUE_PER_CLIENT = 256;

    // 번호(없으면 null), 보낼 이름과 이미 만든 JSON 문자열. SseEventBuilder는 보낼 때 내용을 바꾸므로 접속자마다 새로 만든다
    private record Event(String id, String name, String body) {}

    /** 다시 붙은 화면이 놓친 글 하나와 그 이벤트 번호. */
    public record Missed(String id, Map<String, Object> row) {}

    private final ObjectMapper json;
    private final int maxClients;
    private final Set<Client> clients = ConcurrentHashMap.newKeySet();
    private final ExecutorService delivery;

    public LoungeStreamService(ObjectMapper json,
                               @Value("${app.lounge.max-streams:1000}") int maxClients,
                               @Value("${app.lounge.delivery-threads:16}") int threads) {
        this.json = json;
        this.maxClients = maxClients;
        this.delivery = Executors.newFixedThreadPool(threads, task -> {
            Thread thread = new Thread(task, "lounge-stream");
            thread.setDaemon(true);
            return thread;
        });
    }

    private final class Client {
        final SseEmitter emitter = new SseEmitter(120_000L);
        final BlockingQueue<Event> queue = new ArrayBlockingQueue<>(QUEUE_PER_CLIENT);
        final AtomicBoolean draining = new AtomicBoolean();
        volatile boolean closed;

        void offer(Event event) {
            if (closed) return;
            if (!queue.offer(event)) {   // 너무 밀린 연결은 끊고 다시 붙게 한다(다시 붙으면 놓친 글을 받는다)
                close();
                return;
            }
            schedule();
        }

        void schedule() {
            if (draining.compareAndSet(false, true)) delivery.execute(this::drain);
        }

        void drain() {
            try {
                Event event;
                while (!closed && (event = queue.poll()) != null) {
                    var message = SseEmitter.event();
                    if (event.id() != null) message.id(event.id());
                    emitter.send(message.name(event.name()).data(event.body(), MediaType.APPLICATION_JSON));
                }
            } catch (IOException | IllegalStateException error) {
                close();
            } finally {
                draining.set(false);
                if (!closed && !queue.isEmpty()) schedule();
            }
        }

        void close() {
            if (closed) return;
            closed = true;
            clients.remove(this);
            queue.clear();
            try { emitter.complete(); } catch (Exception ignored) { /* 이미 끊김 */ }
        }
    }

    /** 연결을 연다. 상한을 넘으면 null을 돌려준다(호출한 쪽이 "가득 참"을 알려 주고 화면은 몇 초마다 조회로 바꾼다). */
    public SseEmitter subscribe(Map<String, Object> snapshot, String id) {
        return open(List.of(event(id, "messages", snapshot)));
    }

    /** 끊겼다 다시 붙은 연결. 놓친 글을 새 글과 같은 모양으로 하나씩 보내고, 참여자 목록으로 마무리한다. 상한을 넘으면 null. */
    public SseEmitter resume(List<Missed> missed, long epoch, Object online, Object participants) {
        List<Event> events = new ArrayList<>();
        for (Missed m : missed) events.add(event(m.id(), "message", Map.of("message", m.row(), "epoch", epoch)));
        events.add(event(null, "presence", Map.of("online", online, "participants", participants)));
        return open(events);
    }

    private SseEmitter open(List<Event> first) {
        if (clients.size() >= maxClients) return null;
        Client client = new Client();
        client.emitter.onCompletion(client::close);
        client.emitter.onTimeout(client::close);
        client.emitter.onError(error -> client.close());
        client.queue.addAll(first);   // 처음 보낼 것을 대기열에 넣은 뒤 등록해, 새 글이 앞서 나가지 않게 한다
        clients.add(client);
        client.schedule();
        return client.emitter;
    }

    /** 상한을 넘은 사람에게 보내는 짧은 응답. 오류(예외)로 처리하지 않아 ERROR 로그와 긴급 알림을 만들지 않는다. */
    public SseEmitter full() {
        SseEmitter emitter = new SseEmitter(1_000L);
        try {
            emitter.send(SseEmitter.event().name("full").reconnectTime(60_000L).data("{\"pollMs\":3000}", MediaType.APPLICATION_JSON));
            emitter.complete();
        } catch (IOException | IllegalStateException ignored) { /* 이미 끊김 */ }
        return emitter;
    }

    /** 목록 전체. 목록이 바뀌었을 때(삭제, 반응)만 쓴다. */
    public void publish(Map<String, Object> snapshot, String id) { broadcast(id, "messages", snapshot); }

    /** 새 글 하나. */
    public void publishMessage(Map<String, Object> row, long epoch, String id) {
        broadcast(id, "message", Map.of("message", row, "epoch", epoch));
    }

    /** 입장과 퇴장: 접속자 수와 참여자 목록만. */
    public void publishPresence(Object online, Object participants) {
        broadcast(null, "presence", Map.of("online", online, "participants", participants));
    }

    public int connected() { return clients.size(); }

    private void broadcast(String id, String name, Object data) {
        Event event = event(id, name, data);
        for (Client client : clients) client.offer(event);
    }

    private Event event(String id, String name, Object data) {
        String body;
        try {
            body = json.writeValueAsString(data);   // 접속자 수와 관계없이 한 번만 만든다
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        return new Event(id, name, body);
    }

    @Scheduled(fixedDelay = 15000)
    public void heartbeat() {
        Event beat = new Event(null, "heartbeat", "\"\"");
        for (Client client : clients) client.offer(beat);
    }

    @PreDestroy
    public void close() {
        clients.forEach(Client::close);
        delivery.shutdownNow();
    }
}

package com.csstudy.backend.service;

import org.springframework.http.MediaType;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;

/**
 * 실시간 연결(SSE) 하나. 자기 대기열을 갖고 공용 스레드가 차례로 비우므로, 느린 한 사람은 자기 대기열만 밀린다.
 * 대기열이 넘치면 메시지를 버리지 않고 연결을 끊어 화면이 다시 붙게 한다.
 */
final class SseConnection {

    // 번호(없으면 null), 보낼 이름과 이미 만든 JSON 문자열. SseEventBuilder는 보낼 때 내용을 바꾸므로 접속자마다 새로 만든다
    record Event(String id, String name, String body) {}

    static final Event HEARTBEAT = new Event(null, "heartbeat", "\"\"");
    private static final int QUEUE = 256;

    final SseEmitter emitter = new SseEmitter(120_000L);
    private final BlockingQueue<Event> queue = new ArrayBlockingQueue<>(QUEUE);
    private final AtomicBoolean draining = new AtomicBoolean();
    private final Executor delivery;
    private final Consumer<SseConnection> onClose;
    private volatile boolean closed;

    // first: 처음 보낼 것. 등록하기 전에 대기열에 넣어 새 소식이 앞서 나가지 않게 한다
    SseConnection(Executor delivery, List<Event> first, Consumer<SseConnection> onClose) {
        this.delivery = delivery;
        this.onClose = onClose;
        emitter.onCompletion(this::close);
        emitter.onTimeout(this::close);
        emitter.onError(error -> close());
        queue.addAll(first);
    }

    void offer(Event event) {
        if (closed) return;
        if (!queue.offer(event)) {   // 너무 밀린 연결은 끊고 다시 붙게 한다(다시 붙으면 놓친 것을 받는다)
            close();
            return;
        }
        schedule();
    }

    void schedule() {
        if (draining.compareAndSet(false, true)) delivery.execute(this::drain);
    }

    private void drain() {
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
        onClose.accept(this);
        queue.clear();
        try { emitter.complete(); } catch (Exception ignored) { /* 이미 끊김 */ }
    }
}

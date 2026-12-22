package com.csstudy.backend.chatbot;

import com.csstudy.backend.gemini.GeminiHttp;
import java.net.http.HttpTimeoutException;
import java.time.Instant;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;

/** 쿠키 도우미가 무엇으로 답했는지 센다. 질문 하나는 한 번만 세고, 질문 내용과 오류 원문은 남기지 않는다. */
@Component
public class ChatbotStats {
    /** AI: Gemini가 답함, SAVED: Gemini를 부르지 않고 저장된 안내나 해설로 답함, REDIRECTED: 범위 밖이거나 되물음 */
    enum Kind { AI, SAVED, REDIRECTED, NO_EVIDENCE }

    enum Failure {
        TIMEOUT("시간 초과"), LIMIT("호출 한도 초과(429)"), REQUEST("요청 거절(4xx)"), SERVER("Gemini 서버 오류(5xx)"), OTHER("그 밖의 오류");

        final String label;
        Failure(String label) { this.label = label; }

        static Failure of(Exception ex) {
            if (ex instanceof HttpTimeoutException) return TIMEOUT;
            if (ex instanceof GeminiHttp.StatusException http) {
                if (http.status() == 429) return LIMIT;
                if (http.status() >= 500) return SERVER;
                if (http.status() >= 400) return REQUEST;
            }
            return OTHER;
        }
    }

    private record LastFailure(String at, String label) {}

    private final Map<Kind, AtomicLong> replies = counters(Kind.class);
    private final Map<Failure, AtomicLong> failures = counters(Failure.class);
    private final AtomicLong escalations = new AtomicLong(), escalationWins = new AtomicLong();
    private final GeminiClient gemini;
    private volatile String lastChat = "";
    private volatile LastFailure lastFailure = new LastFailure("", "");

    public ChatbotStats(GeminiClient gemini) { this.gemini = gemini; }

    private static <E extends Enum<E>> Map<E, AtomicLong> counters(Class<E> type) {
        var map = new EnumMap<E, AtomicLong>(type);
        for (E key : type.getEnumConstants()) map.put(key, new AtomicLong());
        return map;
    }

    void record(Kind kind) {
        lastChat = Instant.now().toString();
        replies.get(kind).incrementAndGet();
    }

    void recordFailure(Exception ex) {
        Failure failure = Failure.of(ex);
        lastChat = Instant.now().toString();
        failures.get(failure).incrementAndGet();
        lastFailure = new LastFailure(lastChat, failure.label);
    }

    /** 상위 모델을 부른 횟수와, 그 답이 검증을 통과해 실제로 쓰인 횟수 */
    void recordEscalation(boolean used) { escalations.incrementAndGet(); if (used) escalationWins.incrementAndGet(); }

    public Map<String, Object> adminStatus() {
        var byReason = new LinkedHashMap<String, Long>();
        failures.forEach((failure, n) -> { if (n.get() > 0) byReason.put(failure.label, n.get()); });
        var last = lastFailure;
        var status = new LinkedHashMap<String, Object>();
        status.put("geminiConfigured", gemini.configured());
        status.put("aiReplies", replies.get(Kind.AI).get());
        status.put("savedReplies", replies.get(Kind.SAVED).get());
        status.put("redirected", replies.get(Kind.REDIRECTED).get());
        status.put("noEvidence", replies.get(Kind.NO_EVIDENCE).get());
        status.put("failures", byReason.values().stream().mapToLong(Long::longValue).sum());
        status.put("failuresByReason", byReason);
        status.put("lastChatAt", lastChat);
        status.put("lastErrorAt", last.at());
        status.put("lastError", last.label());
        status.put("escalations", escalations.get());
        status.put("escalationsUsed", escalationWins.get());
        return status;
    }
}

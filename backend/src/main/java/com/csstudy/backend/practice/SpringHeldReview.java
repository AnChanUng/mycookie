package com.csstudy.backend.practice;

import com.csstudy.backend.practice.SpringWrittenGrader.Grade;
import com.csstudy.backend.practice.SpringWrittenGrader.Item;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Semaphore;

@Service
class SpringHeldReview {
    record Result(String status, Grade grade) {}

    private final SpringReviewClient client;
    private final boolean enabled;
    private final int perUser;
    private final int total;
    private final Semaphore slot = new Semaphore(1);
    private final Map<Long, Integer> calls = new HashMap<>();
    private LocalDate day;
    private int used;

    SpringHeldReview(SpringReviewClient client,
                     @Value("${SPRING_REVIEW_ENABLED:false}") boolean enabled,
                     @Value("${SPRING_REVIEW_USER_LIMIT:3}") int perUser,
                     @Value("${SPRING_REVIEW_TOTAL_LIMIT:30}") int total) {
        this.client = client;
        this.enabled = enabled;
        this.perUser = perUser;
        this.total = total;
    }

    boolean available() {
        return enabled && perUser > 0 && total > 0 && client.configured();
    }

    // 단일 백엔드 인스턴스에서 사용한다. 전송 실패도 비용 한도에 포함한다.
    private boolean reserve(Long user) {
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
        if (!today.equals(day)) {
            day = today;
            calls.clear();
            used = 0;
        }
        if (used >= total || calls.getOrDefault(user, 0) >= perUser) return false;
        used++;
        calls.merge(user, 1, Integer::sum);
        return true;
    }

    Result review(Long user, String question, String answer, Grade grade) {
        if (grade.getHeldCount() == 0) return new Result("UNCHANGED", grade);
        if (!available()) return new Result("DISABLED", grade);
        if (!slot.tryAcquire()) return new Result("BUSY", grade);
        try {
            if (!reserve(user)) return new Result("LIMIT", grade);
            var criteria = grade.items().stream().filter(i -> i.holdReason() != null).map(Item::criterion).toList();
            var response = client.evaluate(question, criteria, answer);
            return merge(grade, answer, response);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return new Result("UNAVAILABLE", grade);
        } catch (IOException | RuntimeException ex) {
            // 외부 응답, 요청 본문, 인증 정보는 로그와 사용자 응답에 남기지 않는다.
            return new Result("UNAVAILABLE", grade);
        } finally {
            slot.release();
        }
    }

    private Result merge(Grade grade, String answer, JsonNode response) {
        if (response == null || !response.isArray() || response.size() != grade.getHeldCount()) {
            return new Result("UNAVAILABLE", grade);
        }
        var items = new ArrayList<>(grade.items());
        int cursor = 0;
        int score = grade.score();
        for (int i = 0; i < items.size(); i++) {
            Item item = items.get(i);
            if (item.holdReason() == null) continue;
            JsonNode value = response.get(cursor++);
            if (!value.isTextual()) return new Result("UNAVAILABLE", grade);
            String quote = value.textValue();
            if (quote.isEmpty()) {
                items.set(i, new Item(item.criterion(), null, item.hint(), null, true));
            } else if (!quote.isBlank() && answer.contains(quote)) {
                items.set(i, new Item(item.criterion(), quote, null, null, true));
                score++;
            } else {
                return new Result("INVALID_EVIDENCE", grade);
            }
        }
        return new Result("REVIEWED", new Grade(score, java.util.List.copyOf(items)));
    }
}

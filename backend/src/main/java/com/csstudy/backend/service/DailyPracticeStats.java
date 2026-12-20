package com.csstudy.backend.service;

import com.csstudy.backend.entity.DailyPracticeStat;
import com.csstudy.backend.entity.NewsletterSubscriber;
import com.csstudy.backend.repository.DailyPracticeStatRepository;
import com.csstudy.backend.repository.NewsletterSubscriberRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.util.*;

// 학습 메일의 연습 화면 반응 집계(연 횟수, 풀기 시작한 횟수, 끝까지 푼 횟수). 개인을 식별하는 값은 저장하지 않는다
@Service
@RequiredArgsConstructor
public class DailyPracticeStats {

    public enum Kind { OPEN, START, FINISH }

    private final DailyPracticeStatRepository repository;
    private final NewsletterDailySets sets;
    private final NewsletterSubscriberRepository subscribers;

    /** 있는 세트(day)일 때만 센다. 없는 세트면 false. */
    public boolean record(int day, Kind kind) {
        if (sets.find(day).isEmpty()) return false;
        if (increment(day, kind) == 0) {
            try {
                repository.save(DailyPracticeStat.builder().dayNo(day).opens(0).finishes(0).build());
            } catch (DataIntegrityViolationException ignored) {
                // 동시에 다른 요청이 먼저 만들었다
            }
            increment(day, kind);
        }
        return true;
    }

    private int increment(int day, Kind kind) {
        return switch (kind) {
            case OPEN -> repository.addOpen(day);
            case START -> repository.addStart(day);
            case FINISH -> repository.addFinish(day);
        };
    }

    /**
     * 관리자 화면용: 세트별로 받은 사람 → 연 횟수 → 풀기 시작 → 끝까지. 어느 단계에서 빠지는지 본다.
     * 받은 사람은 지금 구독자가 몇 번 세트까지 받았는지로 센다(구독을 끊은 사람은 행이 지워져 빠진다). 아무도 열지 않은 세트도 나온다.
     */
    public Map<String, Object> summary() {
        Map<Integer, DailyPracticeStat> stats = new TreeMap<>();
        repository.findAllByOrderByDayNoAsc().forEach(s -> stats.put(s.getDayNo(), s));
        NavigableMap<Integer, Long> reached = new TreeMap<>();
        subscribers.countBySetsSent().forEach(r -> reached.put(((Number) r[0]).intValue(), ((Number) r[1]).longValue()));
        Set<Integer> days = new TreeSet<>(stats.keySet());
        for (int day = 1; !reached.isEmpty() && day <= reached.lastKey(); day++) if (sets.find(day).isPresent()) days.add(day);

        List<Map<String, Object>> rows = new ArrayList<>();
        long received = 0, opens = 0, starts = 0, finishes = 0;
        for (int day : days) {
            DailyPracticeStat s = stats.get(day);
            long got = reached.tailMap(day, true).values().stream().mapToLong(Long::longValue).sum();
            long opened = s == null ? 0 : s.getOpens(), finished = s == null ? 0 : s.getFinishes();
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("day", day);
            row.put("theme", sets.find(day).map(NewsletterDailySets.DailySet::theme).orElse(""));
            row.put("received", got);
            row.put("opens", opened);
            row.put("starts", s == null ? null : s.getStarts());
            row.put("finishes", finished);
            row.put("rate", rate(opened, finished));
            rows.add(row);
            received += got;
            opens += opened;
            starts += s == null || s.getStarts() == null ? 0 : s.getStarts();
            finishes += finished;
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("subscribers", subscribers.countByStatus(NewsletterSubscriber.Status.ACTIVE));
        body.put("received", received);
        body.put("opens", opens);
        body.put("starts", starts);
        body.put("finishes", finishes);
        body.put("openRate", rate(received, opens));
        body.put("rate", rate(opens, finishes));
        body.put("sets", rows);
        return body;
    }

    private static Integer rate(long opens, long finishes) {
        return opens == 0 ? null : (int) Math.min(100, Math.round(finishes * 100.0 / opens));
    }
}

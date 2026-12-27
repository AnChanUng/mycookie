package com.csstudy.backend.service;

import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
public class CookieTreeSchedule {
    static final int TOTAL = 7;

    public int openCount() {
        return countAt(Instant.now());
    }

    public boolean ended() {
        return !Instant.now().isBefore(Instant.parse("2027-01-03T15:00:00Z"));
    }

    static int countAt(Instant instant) {
        return instant.isBefore(Instant.parse("2026-12-27T15:00:00Z")) ? 0 : TOTAL;
    }
}

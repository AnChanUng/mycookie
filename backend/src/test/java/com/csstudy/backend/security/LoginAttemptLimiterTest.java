package com.csstudy.backend.security;

import org.junit.jupiter.api.Test;
import java.time.Duration;
import static org.junit.jupiter.api.Assertions.*;

// Redis 없이(REDIS_ENABLED=false) 메모리로 계정 잠금이 걸리고 풀리는지 본다
class LoginAttemptLimiterTest {
    private final TrafficGuardTest.MutableClock clock = new TrafficGuardTest.MutableClock();
    private final LoginAttemptLimiter limiter = new LoginAttemptLimiter(null, "t:", true, 3, Duration.ofMinutes(15), Duration.ofMinutes(15), clock);

    @Test void locksAfterMaxFailuresAndUnlocksLater() {
        assertFalse(limiter.fail(1L));
        assertFalse(limiter.fail(1L));
        assertTrue(limiter.lockedFor(1L).isZero());
        assertTrue(limiter.fail(1L));
        assertEquals(Duration.ofMinutes(15), limiter.lockedFor(1L));
        assertTrue(limiter.lockedFor(2L).isZero());   // 다른 계정은 그대로
        clock.instant = clock.instant.plus(Duration.ofMinutes(16));
        assertTrue(limiter.lockedFor(1L).isZero());
    }

    @Test void successClearsFailures() {
        limiter.fail(5L);
        limiter.fail(5L);
        limiter.succeed(5L);
        assertFalse(limiter.fail(5L));
        assertFalse(limiter.fail(5L));
        assertTrue(limiter.lockedFor(5L).isZero());
    }

    @Test void failuresOutsideWindowDoNotAddUp() {
        limiter.fail(7L);
        limiter.fail(7L);
        clock.instant = clock.instant.plus(Duration.ofMinutes(16));
        assertFalse(limiter.fail(7L));
        assertTrue(limiter.lockedFor(7L).isZero());
    }

    @Test void disabledNeverLocks() {
        var off = new LoginAttemptLimiter(null, "t:", false, 1, Duration.ofMinutes(15), Duration.ofMinutes(15), clock);
        assertFalse(off.fail(1L));
        assertTrue(off.lockedFor(1L).isZero());
    }
}

package com.csstudy.backend.service;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class CookieTreeScheduleTest {
    @Test
    void allSevenOpenTogetherAtMidnightInSeoul() {
        Instant start = Instant.parse("2026-12-27T15:00:00Z");
        assertThat(CookieTreeSchedule.countAt(start.minusMillis(1))).isZero();
        assertThat(CookieTreeSchedule.countAt(start)).isEqualTo(7);
    }
}

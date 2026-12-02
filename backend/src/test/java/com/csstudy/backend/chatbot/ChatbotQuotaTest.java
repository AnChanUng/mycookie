package com.csstudy.backend.chatbot;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDate;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ChatbotQuotaTest {
    private final JdbcTemplate db = mock(JdbcTemplate.class);
    private final ChatbotQuota quota = new ChatbotQuota(db, 10, 50, 500);

    @Test
    void savedAnswerCountsTowardPersonalQuotaOnly() {
        when(next("guest:x", 10)).thenReturn(List.of(1));
        assertEquals(9, quota.reserve("guest:x", false, false));
        verify(db, never()).query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<Integer>>any(),
                any(LocalDate.class), eq("total"), anyInt());
    }

    @Test
    void modelRouteHonorsBothQuotas() {
        when(next("user:1", 50)).thenReturn(List.of(2));
        when(next("total", 500)).thenReturn(List.of(500), List.of());
        assertEquals(48, quota.reserve("user:1", true, true));
        assertTrue(assertThrows(ResponseStatusException.class, () -> quota.reserve("user:1", true, true))
                .getReason().contains("AI 답변"));
        assertEquals(48, quota.reserve("user:1", true, false));
    }

    @Test
    void personalLimitAlsoBlocksSavedAnswers() {
        when(next("guest:x", 10)).thenReturn(List.of());
        assertTrue(assertThrows(ResponseStatusException.class, () -> quota.reserve("guest:x", false, false))
                .getReason().contains("질문 한도"));
    }

    private List<Integer> next(String actor, int limit) {
        return db.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<Integer>>any(), any(LocalDate.class),
                eq(actor), eq(limit));
    }
}

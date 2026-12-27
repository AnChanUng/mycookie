package com.csstudy.backend.controller;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;

class CookieTreeWishControllerTest {
    @Test
    void keepsFriendlyWishesAndEmoji() {
        assertEquals("친구들과 새해에 취업하기 🌟", CookieTreeWishController.validate(" 친구들과 새해에 취업하기 🌟 "));
    }

    @ParameterizedTest
    @ValueSource(strings = {"씨 발", "ㅅ.ㅂ", "ＰＯＲＮ", "섹​스", "https://example.com", "010-1234-5678"})
    void rejectsAbuseOrContactDetails(String text) {
        var error = assertThrows(ResponseStatusException.class, () -> CookieTreeWishController.validate(text));
        assertEquals(422, error.getStatusCode().value());
    }
}

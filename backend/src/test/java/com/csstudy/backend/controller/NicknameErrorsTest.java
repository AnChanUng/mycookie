package com.csstudy.backend.controller;

import com.csstudy.backend.exception.CookieErrorCode;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;

class NicknameErrorsTest {

    private final NicknameErrors errors = new NicknameErrors();

    @Test
    void 닉네임_유일_제약_위반은_닉네임_중복으로_알린다() {
        var e = new DataIntegrityViolationException("x", new SQLException(
                "ERROR: duplicate key value violates unique constraint \"uk_users\"\n  Detail: Key (nickname)=(쿠키) already exists."));
        assertThat(errors.duplicate(e).getBody().code()).isEqualTo(CookieErrorCode.NICKNAME_DUPLICATED.code());
    }

    @Test
    void 닉네임_주인_표의_충돌도_닉네임_중복이다() {
        var e = new DataIntegrityViolationException("x", new SQLException(
                "ERROR: duplicate key value violates unique constraint \"nickname_claims_pkey\""));
        assertThat(errors.duplicate(e).getBody().code()).isEqualTo(CookieErrorCode.NICKNAME_DUPLICATED.code());
    }

    @Test
    void 다른_DB_오류는_닉네임_중복으로_바꾸지_않는다() {
        var e = new DataIntegrityViolationException("x", new SQLException(
                "PreparedStatement can have at most 65,535 parameters."));
        var response = errors.duplicate(e);
        assertThat(response.getBody().code()).isEqualTo(CookieErrorCode.CONFLICT.code());
        assertThat(response.getStatusCode().value()).isEqualTo(409);
    }
}

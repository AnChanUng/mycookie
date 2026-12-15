package com.csstudy.backend.controller;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.ErrorResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

// 닉네임을 저장하는 컨트롤러에서 닉네임 유일 제약 위반만 "닉네임 중복"으로 알려 준다.
// 다른 DB 오류(다른 유일 제약, 쿼리 실패)는 전체 예외 처리와 같은 공통 충돌 응답으로 돌려준다
@Slf4j
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = {AuthController.class, OAuthController.class, RankController.class, LoungeController.class})
public class NicknameErrors {
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> duplicate(DataIntegrityViolationException e) {
        CookieErrorCode code = isNicknameDuplicate(e) ? CookieErrorCode.NICKNAME_DUPLICATED : CookieErrorCode.CONFLICT;
        if (code == CookieErrorCode.CONFLICT) log.warn("DB 제약 위반: {}", e.getMostSpecificCause().getClass().getSimpleName());
        return ResponseEntity.status(code.status()).body(ErrorResponse.of(code));
    }

    // 닉네임 칸(users.nickname)이나 닉네임 주인 표(nickname_claims)의 유일 제약을 어긴 경우.
    // PostgreSQL과 테스트용 H2 모두 오류 문구에 칸 이름이나 표 이름이 들어간다
    static boolean isNicknameDuplicate(DataIntegrityViolationException e) {
        String message = String.valueOf(e.getMostSpecificCause().getMessage()).toLowerCase(java.util.Locale.ROOT);
        return message.contains("nickname");
    }
}

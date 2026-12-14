package com.csstudy.backend.controller;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.ErrorResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

// 개발 일지를 같은 순간 두 사람이 저장해 version이 엇갈리면 "다른 사람이 먼저 고쳤어요"로 알려 준다.
// 나머지 오류는 전체 예외 처리(CookieExceptionHandler)가 맡는다
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = DevLogController.class)
public class DevLogErrors {
    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<ErrorResponse> stale(ObjectOptimisticLockingFailureException e) {
        CookieErrorCode code = CookieErrorCode.DEVLOG_EDIT_CONFLICT;
        return ResponseEntity.status(code.status()).body(ErrorResponse.of(code));
    }
}

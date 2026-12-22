package com.csstudy.backend.controller;

import com.csstudy.backend.entity.User;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.NotificationService;
import com.csstudy.backend.service.NotificationStreamService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Map;

// 알림 센터. 로그인한 본인 것만 보고 바꾼다
@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final AuthService auth;
    private final NotificationService notifications;
    private final NotificationStreamService stream;

    // category는 all, social(친구와 대화), reward(등급과 포인트). before는 앞 응답의 next
    @GetMapping
    public NotificationService.Page list(@RequestParam(required = false) Long before,
                                         @RequestParam(defaultValue = "all") String category, HttpServletRequest request) {
        return notifications.page(auth.requireUser(request), before, category);
    }

    @GetMapping("/unread")
    public Map<String, Long> unread(HttpServletRequest request) {
        return Map.of("unread", notifications.unread(auth.requireUser(request).getId()));
    }

    // 하나만 읽으면 id, 화면에 보이는 데까지 모두 읽으면 upTo
    @PostMapping("/read")
    public Map<String, Long> read(@RequestBody Map<String, Long> body, HttpServletRequest request) {
        User user = auth.requireUser(request);
        if (body.get("id") != null) return Map.of("unread", notifications.read(user, body.get("id")));
        if (body.get("upTo") != null) return Map.of("unread", notifications.readUpTo(user, body.get("upTo")));
        throw new CookieException(CookieErrorCode.INVALID_REQUEST);
    }

    @DeleteMapping("/{id}")
    public Map<String, Long> delete(@PathVariable Long id, HttpServletRequest request) {
        return Map.of("unread", notifications.delete(auth.requireUser(request), id));
    }

    @GetMapping("/settings")
    public NotificationService.Settings settings(HttpServletRequest request) {
        return notifications.settings(auth.requireUser(request));
    }

    @PutMapping("/settings")
    public NotificationService.Settings save(@RequestBody NotificationService.Settings body, HttpServletRequest request) {
        return notifications.save(auth.requireUser(request), body);
    }

    // 자리가 없으면 204. 화면은 1분마다 조회로 대신한다
    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(HttpServletRequest request, HttpServletResponse response) {
        User user = auth.requireUser(request);
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("X-Accel-Buffering", "no");
        SseEmitter emitter = stream.subscribe(user.getId());
        if (emitter == null) response.setStatus(HttpServletResponse.SC_NO_CONTENT);
        return emitter;
    }
}

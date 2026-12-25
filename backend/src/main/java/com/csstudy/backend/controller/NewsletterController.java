package com.csstudy.backend.controller;

import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.NewsletterService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/newsletter")
@RequiredArgsConstructor
public class NewsletterController {

    private final NewsletterService newsletter;
    private final ClientAddress addresses;

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("enabled", newsletter.enabled());
    }

    @PostMapping("/subscribe")
    public Map<String, Object> subscribe(@RequestBody Map<String, String> body, HttpServletRequest request) {
        newsletter.subscribe(body.get("email"), addresses.resolve(request));
        return Map.of("ok", true);
    }

    // 메일로 받은 6자리 인증 번호를 확인하면 구독이 시작된다
    @PostMapping("/verify")
    public Map<String, Object> verify(@RequestBody Map<String, String> body) {
        newsletter.verify(body.get("email"), body.get("code"));
        return Map.of("ok", true);
    }

    @PostMapping("/confirm")
    public Map<String, Object> confirm(@RequestBody Map<String, String> body) {
        newsletter.confirm(body.get("token"));
        return Map.of("ok", true);
    }

    // 구독 창에서 해지: 구독한 이메일로 번호를 받고(request), 번호를 넣으면(verify) 해지된다
    @PostMapping("/unsubscribe/request")
    public Map<String, Object> requestCancel(@RequestBody Map<String, String> body, HttpServletRequest request) {
        newsletter.requestCancel(body.get("email"), addresses.resolve(request));
        return Map.of("ok", true);
    }

    @PostMapping("/unsubscribe/verify")
    public Map<String, Object> cancel(@RequestBody Map<String, String> body) {
        newsletter.cancel(body.get("email"), body.get("code"));
        return Map.of("ok", true);
    }

    // 메일 맨 아래 수신 거부 링크
    @PostMapping("/unsubscribe")
    public Map<String, Object> unsubscribe(@RequestBody Map<String, String> body) {
        newsletter.unsubscribe(body.get("key"));
        return Map.of("ok", true);
    }

}

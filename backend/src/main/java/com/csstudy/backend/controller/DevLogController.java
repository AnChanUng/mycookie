package com.csstudy.backend.controller;


import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.DevLogHeaderService;
import com.csstudy.backend.service.DevLogService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Map;

// 팀 개발 일지 API. TEAM 권한 계정(보민, 찬웅, 관리자)만 읽고 쓴다(DevLogService)
@RestController
@RequestMapping("/api/v1/devlog")
@RequiredArgsConstructor
public class DevLogController {

    private final DevLogService devLog;
    private final AuthService auth;
    private final com.csstudy.backend.service.RoleService roles;
    private final DevLogHeaderService header;

    @GetMapping
    public Map<String, Object> list(HttpServletRequest request) {
        roles.require(request, com.csstudy.backend.entity.AccountRole.Role.TEAM);
        return Map.of("canEdit", true, "entries", devLog.list());
    }

    // 맨 위 안내 줄(Grafana, 홈서버 접속 방법 등): TEAM은 읽고, 저장소 주인(OWNER)만 고친다
    @GetMapping("/header")
    public Map<String, Object> header(HttpServletRequest request) {
        var user = roles.require(request, com.csstudy.backend.entity.AccountRole.Role.TEAM);
        Map<String, Object> out = new java.util.LinkedHashMap<>(header.get());
        out.put("canEdit", roles.has(java.util.Optional.of(user), com.csstudy.backend.entity.AccountRole.Role.OWNER));
        return out;
    }

    @PutMapping("/header")
    public Map<String, Object> saveHeader(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        var user = roles.require(request, com.csstudy.backend.entity.AccountRole.Role.OWNER);
        Map<String, Object> out = new java.util.LinkedHashMap<>(guardStale(() -> header.save(body, user)));
        out.put("canEdit", true);
        return out;
    }

    @PutMapping("/{date}")
    public Map<String, Object> save(@PathVariable String date, @RequestBody Map<String, Object> body, HttpServletRequest request) {
        var user = roles.require(request, com.csstudy.backend.entity.AccountRole.Role.TEAM);
        LocalDate day = parse(date);
        return guardStale(() -> devLog.save(day, body, java.util.Optional.of(user)));
    }

    @DeleteMapping("/{date}")
    public Map<String, Object> delete(@PathVariable String date, HttpServletRequest request) {
        roles.require(request, com.csstudy.backend.entity.AccountRole.Role.TEAM);
        LocalDate day = parse(date);
        guardStale(() -> {
            devLog.delete(day);
            return null;
        });
        return Map.of("ok", true);
    }

    // 같은 순간 두 사람이 저장해 version이 엇갈리면(@Version) "다른 사람이 먼저 고쳤어요"로 알려 준다.
    // 저장은 서비스 트랜잭션이 끝날 때 확정되므로 서비스 호출을 감싸 일지 전용 충돌 코드로 바꿔 던진다
    private static <T> T guardStale(java.util.function.Supplier<T> action) {
        try {
            return action.get();
        } catch (ObjectOptimisticLockingFailureException e) {
            throw new CookieException(CookieErrorCode.DEVLOG_EDIT_CONFLICT);
        }
    }

    private static LocalDate parse(String date) {
        try {
            return LocalDate.parse(date);
        } catch (DateTimeParseException e) {
            throw new CookieException(CookieErrorCode.INVALID_REQUEST, "날짜는 2026-11-20 형식이어야 해요.");
        }
    }
}

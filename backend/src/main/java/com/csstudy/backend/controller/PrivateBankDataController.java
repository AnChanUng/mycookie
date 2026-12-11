package com.csstudy.backend.controller;

import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.entity.OwnerDocument;
import com.csstudy.backend.entity.User;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.repository.OwnerDocumentRepository;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.PrivateBankAccess;
import com.csstudy.backend.service.RoleService;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

// 비공개 문제집의 문항과 해설. 화면 코드에 두면 배포 파일로 누구나 받을 수 있어, DB에 두고 볼 수 있는 계정에만 내려 준다.
// 읽기: 소유자(OWNER) 또는 비공개 문제집이 열린 계정(PrivateBankAccess). 쓰기: 소유자만
@RestController
@RequestMapping("/api/v1/private/bank-data")
@RequiredArgsConstructor
public class PrivateBankDataController {

    // owner_documents 표를 같이 쓰되, 소유자 문서 API(/private/docs)의 허용 이름에는 넣지 않아 이 API로만 오간다
    static final String DOC_KEY = "private-bank-data";
    private static final int MAX_CHARS = 4_000_000;

    private final OwnerDocumentRepository docs;
    private final RoleService roles;
    private final AuthService auth;
    private final PrivateBankAccess access;

    @GetMapping
    public ResponseEntity<String> read(HttpServletRequest request) {
        User user = auth.requireUser(request);
        if (!roles.rolesOf(user).contains(Role.OWNER) && !access.allows(user)) throw new CookieException(CookieErrorCode.FORBIDDEN);
        var doc = docs.findById(DOC_KEY);
        // 저장된 JSON 글자를 다시 풀지 않고 그대로 끼워 보낸다(수백 KB라 파싱을 두 번 하지 않는다)
        String body = doc.map(d -> "{\"data\":" + d.getJson() + ",\"updatedAt\":\"" + d.getUpdatedAt() + "\"}")
                .orElse("{\"data\":null,\"updatedAt\":null}");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_JSON).body(body);
    }

    @PutMapping
    public Map<String, Object> write(@RequestBody JsonNode body, HttpServletRequest request) {
        roles.require(request, Role.OWNER);
        JsonNode data = body.get("data");
        // 묶음 목록이어야 하고, 묶음마다 문제집 목록이 있어야 화면이 그릴 수 있다
        if (data == null || !data.isArray() || data.isEmpty()) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        for (JsonNode group : data)
            if (!group.path("key").isTextual() || !group.path("banks").isArray()) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        String text = data.toString();
        if (text.length() > MAX_CHARS) throw new CookieException(CookieErrorCode.PAYLOAD_TOO_LARGE);
        Instant now = Instant.now();
        docs.save(OwnerDocument.builder().key(DOC_KEY).json(text).updatedAt(now).build());
        return Map.of("ok", true, "updatedAt", now);
    }
}

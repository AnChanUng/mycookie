package com.csstudy.backend.controller;

import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.entity.OwnerDocument;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.repository.OwnerDocumentRepository;
import com.csstudy.backend.service.RoleService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

// 소유자(OWNER)만 읽고 쓰는 개인 자료. 이력서에서 만든 기술면접 질문처럼 저장소에 둘 수 없는 내용을 DB에 두고 권한으로 내려 준다
@RestController
@RequestMapping("/api/v1/private/docs")
@RequiredArgsConstructor
public class OwnerDocumentController {

    private static final Set<String> KEYS = Set.of("resume-deck", "tech-interview", "portfolio-interview", "webnote-interview", "portfolio-tech", "official-interview-edits",
            // 화면 코드에 있던 면접 준비 자료. 여러 묶음(분류, 단계, 문항)을 한 문서에 담아 객체로 저장한다
            "experiences", "interview-answers", "interview-snapshots", "answer-cores", "portfolio-followups", "portfolio-topics",
            "prep-focus", "prep-company", "prep-plan", "prep-plan-depth", "others-interviews",
            // 기업별 면접 질문(내가 본 곳, 지인이 본 곳). 외부에 공개하지 않는 후기라 서버에만 둔다
            "company-interviews", "study-glossary", "company-prep-state",
            // 면접 화면의 답변 템플릿을 소유자가 고친 내용
            "answer-templates",
            // 면접 화면 맨 위의 면접준비 방법 안내(글과 도식에 들어갈 내용)
            "interview-method");
    private static final int MAX_CHARS = 300_000;

    private final OwnerDocumentRepository docs;
    private final RoleService roles;
    private final ObjectMapper json;

    @GetMapping("/{key}")
    public ResponseEntity<Map<String, Object>> read(@PathVariable String key, HttpServletRequest request) {
        roles.require(request, Role.OWNER);
        checkKey(key);
        Map<String, Object> out = new LinkedHashMap<>();
        var doc = docs.findById(key);
        out.put("data", doc.map(d -> parse(d.getJson())).orElse(null));
        out.put("updatedAt", doc.map(OwnerDocument::getUpdatedAt).orElse(null));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(out);
    }

    @PutMapping("/{key}")
    public Map<String, Object> write(@PathVariable String key, @RequestBody JsonNode body, HttpServletRequest request) {
        roles.require(request, Role.OWNER);
        checkKey(key);
        JsonNode data = body.get("data");
        if (data == null || !(data.isArray() || (data.isObject() && !data.isEmpty()))) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        String text = data.toString();
        if (text.length() > MAX_CHARS) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        Instant now = Instant.now();
        docs.save(OwnerDocument.builder().key(key).json(text).updatedAt(now).build());
        return Map.of("ok", true, "updatedAt", now);
    }

    // 면접준비 방법의 슬라이드 그림은 한 장씩 따로 둔다(문서 하나의 글자 수 제한 안에 들게)
    private static final Pattern SLIDE_KEY = Pattern.compile("interview-method-slide-\\d{3}");

    private static void checkKey(String key) {
        if (!KEYS.contains(key) && !SLIDE_KEY.matcher(key).matches()) throw new CookieException(CookieErrorCode.NOT_FOUND);
    }

    private JsonNode parse(String text) {
        try { return json.readTree(text); } catch (Exception e) { return null; }
    }
}

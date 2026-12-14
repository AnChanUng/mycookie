package com.csstudy.backend.controller;


import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.entity.ExamProgress;
import com.csstudy.backend.entity.User;
import com.csstudy.backend.repository.ExamProgressRepository;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.ExamProgressService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/exam")
@RequiredArgsConstructor
public class ExamController {

    private static final int MAX_DATA_LENGTH = ExamProgressService.MAX_DATA_LENGTH;

    private final ExamProgressRepository examProgressRepository;
    private final AuthService authService;
    private final ExamProgressService progress;

    // 로그인한 계정의 모든 문제집 기록을 한 번에 준다. 새 기기가 문제집 수만큼 요청하지 않고 한 번에 이어 받는다
    @GetMapping("/progress")
    public ResponseEntity<?> getAllProgress(HttpServletRequest request) {
        User user = authService.requireUser(request);
        Map<String, String> records = new LinkedHashMap<>();
        for (ExamProgress row : examProgressRepository.findByUserId(user.getId())) {
            records.put(row.getCompany(), row.getData());
        }
        return ResponseEntity.ok(Map.of("records", records));
    }

    @GetMapping("/progress/{company}")
    public ResponseEntity<?> getProgress(@PathVariable String company, HttpServletRequest request) {
        User user = authService.requireUser(request);
        Map<String, Object> body = new HashMap<>();
        body.put("company", company);
        Optional<ExamProgress> progress = examProgressRepository.findByUserIdAndCompany(user.getId(), company);
        body.put("data", progress.map(ExamProgress::getData).orElse(null));
        body.put("updatedAt", progress.map(ExamProgress::getUpdatedAt).orElse(null));
        return ResponseEntity.ok(body);
    }

    // 트랜잭션은 ExamProgressService 안에서 짧게 연다. 여기서 트랜잭션을 열면 같은 사용자의 잠금을 기다리는 동안
    // DB 커넥션을 쥐고 있게 되어, 로그인 직후 동기화가 몰리면 다른 요청이 커넥션을 얻지 못한다
    @PutMapping("/progress/{company}")
    public ResponseEntity<?> saveProgress(@PathVariable String company, @RequestBody Map<String, Object> body,
                                          HttpServletRequest request) {
        User user = authService.requireUser(request);
        if (!(body.get("data") instanceof String data)) {
            throw new CookieException(CookieErrorCode.INVALID_REQUEST, "data가 필요합니다.");
        }
        if (data.length() > MAX_DATA_LENGTH) {
            throw new CookieException(CookieErrorCode.INVALID_REQUEST, "저장 데이터가 너무 큽니다.");
        }
        ExamProgressService.Saved result = progress.save(user.getId(), company, data);
        if (result.tooLarge()) {
            throw new CookieException(CookieErrorCode.INVALID_REQUEST, "합친 기록이 너무 큽니다. 백업 후 문의해 주세요.");
        }
        ExamProgress saved = result.progress();
        return ResponseEntity.ok(Map.of("company", company, "updatedAt", saved.getUpdatedAt(), "data", saved.getData()));
    }
}

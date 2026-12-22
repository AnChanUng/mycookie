package com.csstudy.backend.algorithm;

import com.csstudy.backend.entity.User;
import com.csstudy.backend.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

// 코딩테스트 스터디 화면. 주소를 아는 사람은 볼 수 있고, 고치려면 스터디 편집 코드가 있어야 한다
@RestController
@RequestMapping("/api/v1/algorithm")
@RequiredArgsConstructor
class AlgorithmStudyController {

    private final AlgorithmStudy study;
    private final StudyEditors editors;
    private final AuthService auth;

    @GetMapping
    AlgorithmStudy.Overview overview() { return study.overview(); }

    // 화면이 몇 초마다 이 번호만 묻고, 바뀌었을 때만 내용을 다시 받는다
    @GetMapping("/version")
    Map<String, Long> version() { return Map.of("version", study.version()); }

    @GetMapping("/problems/{id}")
    AlgorithmStudy.Detail detail(@PathVariable String id) { return study.detail(id); }

    // 로그인한 계정이 편집 코드 없이 고칠 수 있는지
    @GetMapping("/me")
    Map<String, Boolean> me(HttpServletRequest request) { return Map.of("canEdit", editors.allowed(userId(request))); }

    @PutMapping("/problems/{id}")
    AlgorithmStudy.Detail save(@PathVariable String id, @RequestHeader(value = "X-Study-Code", required = false) String code, @RequestBody AlgorithmStudy.Edit edit,
                               HttpServletRequest request) {
        return editors.save(userId(request), code, id, edit);
    }

    private Long userId(HttpServletRequest request) { return auth.currentUser(request).map(User::getId).orElse(null); }
}

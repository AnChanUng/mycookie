package com.csstudy.backend.algorithm;

import com.csstudy.backend.entity.User;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

// 코딩테스트 스터디 화면. 주소를 아는 사람은 볼 수 있고, 고치려면 스터디 편집 코드가 있어야 한다
@RestController
@RequestMapping("/api/v1/algorithm")
@RequiredArgsConstructor
class AlgorithmStudyController {

    private final AlgorithmStudy study;
    private final StudyEditors editors;
    private final StudyReviews reviews;
    private final AuthService auth;
    private final ClientAddress addresses;

    @GetMapping
    AlgorithmStudy.Overview overview() { return study.overview(); }

    // 화면이 몇 초마다 이 번호만 묻고, 바뀌었을 때만 내용을 다시 받는다
    @GetMapping("/version")
    Map<String, Long> version() { return Map.of("version", study.version()); }

    // 노션을 언제까지 읽었고 무엇에 막혔는지
    @GetMapping("/status")
    AlgorithmStudy.Status status() { return study.status(); }

    @GetMapping("/problems/{id}")
    AlgorithmStudy.Detail detail(@PathVariable String id) { return study.detail(id); }

    // 로그인한 계정이 편집 코드 없이 고칠 수 있는지
    @GetMapping("/me")
    Map<String, Boolean> me(HttpServletRequest request) { return Map.of("canEdit", editors.allowed(userId(request))); }

    @PutMapping("/problems/{id}")
    AlgorithmStudy.Detail save(@PathVariable String id, @RequestHeader(value = "X-Study-Code", required = false) String code, @RequestBody AlgorithmStudy.Edit edit,
                               HttpServletRequest request) {
        return editors.save(userId(request), code, addresses.resolve(request), id, edit);
    }

    // 노션에서 떠 둔 풀이를 한 번에 옮긴다. 빈 칸만 채운다
    @PostMapping("/import")
    Map<String, Integer> importAll(@RequestHeader(value = "X-Study-Code", required = false) String code, @RequestBody List<AlgorithmStudy.Import> rows,
                                   HttpServletRequest request) {
        editors.require(userId(request), code, addresses.resolve(request));
        return Map.of("added", study.importAll(rows));
    }

    // 문제마다 달린 리뷰 수
    @GetMapping("/reviews")
    Map<String, Long> reviewCounts() { return reviews.counts(); }

    @GetMapping("/problems/{id}/reviews")
    List<StudyReviews.View> reviews(@PathVariable String id, HttpServletRequest request) { return reviews.list(userId(request), id); }

    @PostMapping("/problems/{id}/reviews")
    List<StudyReviews.View> addReview(@PathVariable String id, @RequestHeader(value = "X-Study-Code", required = false) String code,
                                      @RequestBody StudyReviews.Draft draft, HttpServletRequest request) {
        return reviews.add(userId(request), code, addresses.resolve(request), id, draft);
    }

    @PostMapping("/problems/{id}/reviews/ai")
    List<StudyReviews.View> askReview(@PathVariable String id, @RequestHeader(value = "X-Study-Code", required = false) String code,
                                      @RequestBody StudyReviews.Draft draft, HttpServletRequest request) {
        return reviews.ask(userId(request), code, addresses.resolve(request), id, draft);
    }

    @DeleteMapping("/problems/{id}/reviews/{reviewId}")
    List<StudyReviews.View> removeReview(@PathVariable String id, @PathVariable Long reviewId,
                                         @RequestHeader(value = "X-Study-Code", required = false) String code, HttpServletRequest request) {
        return reviews.remove(userId(request), code, addresses.resolve(request), id, reviewId);
    }

    private Long userId(HttpServletRequest request) { return auth.currentUser(request).map(User::getId).orElse(null); }
}

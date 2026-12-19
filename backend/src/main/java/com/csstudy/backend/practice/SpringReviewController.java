package com.csstudy.backend.practice;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.service.AuthService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/practice/spring-written")
class SpringReviewController {
    record Submission(@NotBlank @Size(max = 2000) String answer, UUID attemptId, @AssertTrue boolean consent) {}

    private final SpringHeldReview reviewer;
    private final SpringWrittenPractice practice;
    private final SpringAttemptRepository repository;
    private final AuthService auth;
    private final ObjectMapper mapper;

    SpringReviewController(SpringHeldReview reviewer, SpringWrittenPractice practice,
                           SpringAttemptRepository repository, AuthService auth, ObjectMapper mapper) {
        this.reviewer = reviewer;
        this.practice = practice;
        this.repository = repository;
        this.auth = auth;
        this.mapper = mapper;
    }

    @GetMapping("/ai-review")
    boolean available() {
        return reviewer.available();
    }

    @PostMapping("/{question}/ai-review")
    SpringHeldReview.Result review(@PathVariable String question, @Valid @RequestBody Submission input,
                                    HttpServletRequest request) throws JsonProcessingException {
        Long userId = auth.requireUser(request).getId();
        var current = practice.question(question);
        var initial = SpringWrittenGrader.grade(current, input.answer());
        SpringAttempt saved = null;
        if (input.attemptId() != null) {
            saved = repository.findByIdAndOwnerId(input.attemptId(), userId)
                .orElseThrow(() -> new CookieException(CookieErrorCode.SPRING_WRITTEN_ATTEMPT_NOT_FOUND));
            if (!saved.question.equals(question) || !saved.answer.equals(input.answer())) {
                throw new CookieException(CookieErrorCode.SPRING_WRITTEN_ATTEMPT_DUPLICATED);
            }
            var previous = mapper.readValue(saved.gradeJson, SpringWrittenGrader.Grade.class);
            if (!"saved".equals(saved.status) || !current.prompt().equals(saved.prompt) || !initial.equals(previous)) {
                return new SpringHeldReview.Result("UNCHANGED", previous);
            }
        }
        // 외부 응답을 기다리는 동안 DB 트랜잭션을 열어 두지 않는다.
        var result = reviewer.review(userId, current.prompt(), input.answer(), initial);
        if (saved != null && "REVIEWED".equals(result.status())) {
            int updated = repository.replaceGrade(saved.id, userId, saved.version, mapper.writeValueAsString(result.grade()));
            if (updated == 0) return new SpringHeldReview.Result("STALE", initial);
        }
        return result;
    }
}

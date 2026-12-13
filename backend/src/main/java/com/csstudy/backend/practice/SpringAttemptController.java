package com.csstudy.backend.practice;

import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.RoleService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Slice;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/practice/spring-written")
class SpringAttemptController {
    record Save(@NotNull UUID id, @NotBlank @Size(max = 2000) String answer) {}
    record Comment(@NotBlank @Size(max = 500) String text) {}
    record Review(@Pattern(regexp = "confirmed|upheld") @NotNull String decision,
                  @NotBlank @Size(max = 500) String text) {}
    record Entry(UUID id, String question, String prompt, Instant created, String answer,
                 SpringWrittenGrader.Grade grade, String status, String reason, String review) {}
    record Entries(List<Entry> items, boolean more) {}

    private final SpringAttemptRepository repository;
    private final SpringWrittenPractice practice;
    private final AuthService auth;
    private final RoleService roles;
    private final ObjectMapper mapper;

    SpringAttemptController(SpringAttemptRepository repository, SpringWrittenPractice practice,
                            AuthService auth, RoleService roles, ObjectMapper mapper) {
        this.repository = repository;
        this.practice = practice;
        this.auth = auth;
        this.roles = roles;
        this.mapper = mapper;
    }

    @ModelAttribute
    void privateResponse(HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
    }

    private Entry entry(SpringAttempt a) {
        try {
            return new Entry(a.id, a.question, a.prompt, a.created, a.answer,
                mapper.readValue(a.gradeJson, SpringWrittenGrader.Grade.class), a.status, a.reason, a.review);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Cannot read saved grade", ex);
        }
    }

    private Entries entries(Slice<SpringAttempt> slice) {
        return new Entries(slice.stream().map(this::entry).toList(), slice.hasNext());
    }

    private SpringAttempt own(UUID id, HttpServletRequest request) {
        return repository.findByIdAndOwnerId(id, auth.requireUser(request).getId())
            .orElseThrow(() -> new CookieException(CookieErrorCode.SPRING_WRITTEN_ATTEMPT_NOT_FOUND));
    }

    @PostMapping("/{question}/attempts")
    @Transactional
    Entry save(@PathVariable String question, @Valid @RequestBody Save input,
               HttpServletRequest request) throws JsonProcessingException {
        var user = auth.requireUser(request);
        var prior = repository.findByIdAndOwnerId(input.id, user.getId());
        if (prior.isPresent()) {
            var saved = prior.get();
            if (!saved.question.equals(question) || !saved.answer.equals(input.answer))
                throw new CookieException(CookieErrorCode.SPRING_WRITTEN_ATTEMPT_DUPLICATED);
            return entry(saved);
        }
        var result = practice.grade(question, new SpringWrittenPractice.Answer(input.answer));
        var attempt = new SpringAttempt();
        attempt.id = input.id;
        attempt.owner = user;
        attempt.created = Instant.now();
        attempt.question = question;
        attempt.prompt = practice.questions().stream().filter(q -> q.id().equals(question)).findFirst().orElseThrow().prompt();
        attempt.answer = input.answer;
        attempt.gradeJson = mapper.writeValueAsString(result);
        attempt.status = "saved";
        return entry(repository.save(attempt));
    }

    @GetMapping("/{question}/attempts")
    Entries history(@PathVariable String question, @RequestParam(defaultValue = "0") int page,
                    HttpServletRequest request) {
        var user = auth.requireUser(request);
        return entries(repository.findByOwnerIdAndQuestionOrderByCreatedDescIdDesc(
            user.getId(), question, PageRequest.of(Math.max(0, page), 10)));
    }

    @DeleteMapping("/attempts/{id}")
    @Transactional
    void delete(@PathVariable UUID id, HttpServletRequest request) {
        repository.delete(own(id, request));
    }

    @PostMapping("/attempts/{id}/report")
    @Transactional
    Entry report(@PathVariable UUID id, @Valid @RequestBody Comment comment, HttpServletRequest request) {
        var attempt = own(id, request);
        if (!"saved".equals(attempt.status)) throw new CookieException(CookieErrorCode.SPRING_WRITTEN_REPORT_CLOSED);
        attempt.reason = comment.text.strip();
        attempt.status = "pending";
        return entry(attempt);
    }

    @GetMapping("/reports")
    Entries pending(@RequestParam(defaultValue = "0") int page, HttpServletRequest request) {
        roles.require(request, Role.ADMIN);
        return entries(repository.findByStatusOrderByCreatedAscIdAsc("pending", PageRequest.of(Math.max(0, page), 10)));
    }

    @PostMapping("/reports/{id}")
    @Transactional
    Entry resolve(@PathVariable UUID id, @Valid @RequestBody Review review, HttpServletRequest request) {
        roles.require(request, Role.ADMIN);
        var attempt = repository.findById(id)
            .orElseThrow(() -> new CookieException(CookieErrorCode.SPRING_WRITTEN_ATTEMPT_NOT_FOUND));
        if (!"pending".equals(attempt.status)) throw new CookieException(CookieErrorCode.SPRING_WRITTEN_REPORT_CLOSED);
        attempt.status = review.decision;
        attempt.review = review.text.strip();
        return entry(attempt);
    }
}

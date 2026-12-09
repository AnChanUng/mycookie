package com.csstudy.backend.chatbot;

import com.csstudy.backend.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/practice/architecture")
class ArchitecturePracticeController {
    record Submission(@NotNull UUID requestId, @Positive int version, @NotBlank @Size(max=4000) String answer) {}
    private final ArchitectureGrader grader;
    private final ArchitectureSubmissions submissions;
    private final AuthService auth;
    ArchitecturePracticeController(ArchitectureGrader grader, ArchitectureSubmissions submissions, AuthService auth) {
        this.grader = grader; this.submissions = submissions; this.auth = auth;
    }

    @GetMapping("/questions")
    List<ArchitectureGrader.Question> questions() { return grader.questions; }

    @PostMapping("/questions/{id}/submissions")
    ResponseEntity<ArchitectureSubmissions.Receipt> submit(@PathVariable String id, @Valid @RequestBody Submission input,
                                                          HttpServletRequest request) throws Exception {
        long owner = auth.requireUser(request).getId();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                submissions.submit(owner, input.requestId(), grader.find(id), input.version(), input.answer()));
    }

    @GetMapping("/submissions/{key}")
    ResponseEntity<ArchitectureSubmissions.Receipt> result(@PathVariable UUID key, HttpServletRequest request) throws Exception {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(submissions.receipt(auth.requireUser(request).getId(), key));
    }
}

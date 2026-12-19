package com.csstudy.backend.practice;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.util.List;
import com.csstudy.backend.practice.SpringWrittenGrader.Question;
import com.csstudy.backend.practice.SpringWrittenGrader.Grade;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/practice/spring-written")
class SpringWrittenPractice {
    record Overview(String id, String title, String prompt, String source, String url, String note) {}
    record Answer(@NotBlank @Size(max=2000) String answer) {}
    private final List<Question> bank;

    SpringWrittenPractice(ObjectMapper mapper) throws IOException {
        try (var questions = new ClassPathResource("spring-written/questions.json").getInputStream();
             var synonyms = new ClassPathResource("spring-written/synonyms.json").getInputStream()) {
            bank = SpringWrittenRubrics.load(mapper, questions, synonyms);
        }
    }

    @GetMapping
    List<Overview> questions() {
        return bank.stream().map(q -> new Overview(q.id(), q.title(), q.prompt(), q.source(), q.url(), q.note())).toList();
    }

    @PostMapping("/{id}/grade")
    Grade grade(@PathVariable String id, @Valid @RequestBody Answer submission) {
        return SpringWrittenGrader.grade(question(id), submission.answer);
    }

    Question question(String id) {
        return bank.stream().filter(entry -> entry.id().equals(id)).findFirst()
            .orElseThrow(() -> new CookieException(CookieErrorCode.SPRING_WRITTEN_QUESTION_NOT_FOUND));
    }
}

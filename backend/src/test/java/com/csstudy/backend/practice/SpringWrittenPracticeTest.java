package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class SpringWrittenPracticeTest {
    final ObjectMapper mapper = new ObjectMapper();

    @Test void webFlow() throws Exception {
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders
            .standaloneSetup(new SpringWrittenPractice(mapper))
            .setControllerAdvice(new com.csstudy.backend.exception.CookieExceptionHandler()).build();
        String base = "/api/v1/practice/spring-written";
        mvc.perform(get(base)).andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value("di"));
        mvc.perform(post(base + "/di/grade").contentType("application/json")
            .content(mapper.writeValueAsBytes(Map.of("answer", "final 필드는 재할당을 막는다."))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.score").value(1));
        mvc.perform(post(base + "/di/grade").contentType("application/json").content("{\"answer\":\" \"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post(base + "/unknown/grade").contentType("application/json").content("{\"answer\":\"test\"}"))
            .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SPRING_WRITTEN_QUESTION_NOT_FOUND"));
    }

    @Test void negatedExplanationsEarnNothing() throws Exception {
        var grader = new SpringWrittenPractice(mapper);
        assertEquals(0, grader.grade("di", new SpringWrittenPractice.Answer("생성자 인자로 저장소를 받는 것은 아니다.")).score());
        assertEquals(0, grader.grade("di", new SpringWrittenPractice.Answer("스프링 없이 테스트를 할 수 없다.")).score());
        assertEquals(1, grader.grade("di", new SpringWrittenPractice.Answer("생성자 인자로 저장소를 받는다.")).score());
        assertEquals(1, grader.grade("di", new SpringWrittenPractice.Answer("스프링 없이 단위 테스트한다.")).score());
    }

    @Test void oppositeClaimsAreSeparatedFromCorrectOnes() throws Exception {
        var grader = new SpringWrittenPractice(mapper);
        assertEquals(1, score(grader, "di", "필수 의존성이 누락되면 정상적으로 생성할 수 없다."));
        assertEquals(0, score(grader, "di", "필수 의존성이 누락되어도 정상적으로 생성된다."));
        assertEquals(0, score(grader, "proxy", "프록시가 어드바이스를 실행한다. 프록시가 어드바이스를 실행하지 않는다."));
        assertEquals(1, score(grader, "proxy", "프록시가 어드바이스를 실행한다."));
        assertEquals(0, score(grader, "proxy", "this는 프록시를 직접 호출한다."));
        assertEquals(1, score(grader, "proxy", "this는 대상 객체를 직접 호출한다."));
        assertEquals(2, score(grader, "proxy",
            "프록시가 어드바이스를 실행한다. 내부 호출은 프록시를 우회해 어드바이스가 적용되지 않는다."));
    }

    private static int score(SpringWrittenPractice grader, String question, String answer) {
        return grader.grade(question, new SpringWrittenPractice.Answer(answer)).score();
    }

    @Test void evaluateAndExportReferenceVectors() throws Exception {
        var grader = new SpringWrittenPractice(mapper);
        var references = new ArrayList<Map<String,Object>>();
        try (var in = new ClassPathResource("spring-written/questions.json").getInputStream()) {
            for (var q : mapper.readTree(in)) {
                int i = 0;
                for (var c : q.get("criteria")) {
                    references.add(Map.of("question", q.get("id").asText(), "item", ++i,
                        "vector", SpringWrittenGrader.vector(c.get("example").asText())));
                }
            }
        }
        var dir = Files.createDirectories(Path.of("build/reports/spring-written"));
        mapper.writeValue(dir.resolve("vectors.json").toFile(), references);
        var reports = new ArrayList<Map<String,Object>>();
        for (String set : java.util.List.of("cases", "holdout", "fresh")) {
            try (var in = new ClassPathResource("spring-written-" + set + ".json").getInputStream()) {
                for (var row : mapper.readTree(in)) {
                    var answer = row.get(2).asText();
                    var grade = grader.grade(row.get(0).asText(), new SpringWrittenPractice.Answer(answer));
                    assertEquals(5, grade.items().size());
                    grade.items().stream().filter(item -> item.evidence() != null)
                        .forEach(item -> assertTrue(answer.contains(item.evidence())));
                    reports.add(Map.of("set", set, "expected", row.get(1).asInt(), "actual", grade.score(), "answer", answer));
                }
            }
        }
        mapper.writeValue(dir.resolve("evaluation.json").toFile(), reports);
        long matches = reports.stream().filter(r -> r.get("expected").equals(r.get("actual"))).count();
        assertTrue(matches >= 47, "The reference suite previously matched 47 of 52 scores");
        assertEquals(0, grader.grade("di", new SpringWrittenPractice.Answer("모르겠다")).score());
        assertEquals(5, grader.grade("di", new SpringWrittenPractice.Answer(
            "생성자 인자로 저장소를 받는다. 필수 의존성이 빠지면 생성할 수 없다. final 필드는 재할당을 막는다. 테스트에서 가짜 저장소를 전달한다. 스프링 없이 단위 테스트한다.")).score());
    }
}

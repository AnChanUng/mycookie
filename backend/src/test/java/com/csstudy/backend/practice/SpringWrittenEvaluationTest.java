package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenEvaluationTest {
    @Test void contextPreservesTextAndRetractionRemovesBothEvidenceCandidates() throws Exception {
        var grader = new SpringWrittenPractice(new ObjectMapper());
        String answer = "final을 붙인다. 그러면 참조 변경을 막는다";
        var grade = grader.grade("di", new SpringWrittenPractice.Answer(answer));
        assertEquals(answer, grade.items().get(2).evidence());
        assertEquals(0, grader.grade("di", new SpringWrittenPractice.Answer(answer + ". 정정합니다.")).score());
        assertEquals(0, grader.grade("scope", new SpringWrittenPractice.Answer(
            "같은 B를 계속 쓴다. 매번 새 B로 자동 교체된다.")).score());
        assertEquals(0, grader.grade("di", new SpringWrittenPractice.Answer(
            "생성자 인수로 전달한다는 주장은 틀렸다.")).score());
    }

    @Test void compareFrozenAnswers() throws Exception {
        var mapper = new ObjectMapper();
        var grader = new SpringWrittenPractice(mapper);
        var dir = Files.createDirectories(Path.of("build/reports/spring-written"));
        var seen = new HashSet<String>();
        for (String set : java.util.List.of("development", "independent")) {
            var results = new ArrayList<Map<String,Object>>();
            try (var in = new ClassPathResource("spring-written-" + set + ".json").getInputStream()) {
                for (var row : mapper.readTree(in)) {
                    String answer = row.get(3).asText();
                    assertTrue(seen.add(answer), answer);
                    String expected = row.get(2).asText().replace("0", "");
                    var grade = grader.grade(row.get(0).asText(), new SpringWrittenPractice.Answer(answer));
                    StringBuilder actual = new StringBuilder();
                    for (int i = 0; i < 5; i++) {
                        String quote = grade.items().get(i).evidence();
                        if (quote != null) {
                            assertTrue(answer.contains(quote));
                            actual.append(i + 1);
                        }
                    }
                    assertEquals(grade.score(), actual.length());
                    results.add(Map.of("expected",expected,"actual",actual.toString(),"grade",grade));
                }
            }
            assertEquals(100, results.size());
            mapper.writeValue(dir.resolve(set + ".json").toFile(), results);
        }
    }
}

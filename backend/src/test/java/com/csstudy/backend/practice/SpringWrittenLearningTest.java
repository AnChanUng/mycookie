package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenLearningTest {
    @Test void hintsAndExamples() throws Exception {
        var mapper = new ObjectMapper();
        var practice = new SpringWrittenPractice(mapper);
        assertEquals(8, practice.questions().size());
        try (var in = new ClassPathResource("spring-written/questions.json").getInputStream()) {
            for (var q : mapper.readTree(in)) {
                String id = q.get("id").asText();
                assertFalse(q.get("note").asText().isBlank());
                var empty = practice.grade(id, new SpringWrittenPractice.Answer("잘 모르겠습니다"));
                assertEquals(0, empty.score());
                assertTrue(empty.items().stream().allMatch(item -> item.hint().endsWith("?")));
                if (id.equals("di") || id.equals("scope")) continue;
                int index = 0;
                for (var criterion : q.get("criteria")) {
                    var result = practice.grade(id, new SpringWrittenPractice.Answer(criterion.get("example").asText()));
                    var item = result.items().get(index++);
                    assertNotNull(item.evidence(), item.criterion());
                    assertNull(item.hint());
                }
            }
        }
    }
}

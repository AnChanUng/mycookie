package com.csstudy.backend.practice;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SpringWrittenParaphraseTest {
    record Part(List<Integer> criteria, String text) {}
    record Sample(String id, String question, List<Part> parts) {}

    @Test void compareEveryCriterionAndItsEvidence() throws Exception {
        var mapper = new ObjectMapper();
        var grader = new SpringWrittenPractice(mapper);
        var errors = new ArrayList<String>();
        try (var in = new ClassPathResource("spring-written-paraphrases.json").getInputStream()) {
            List<Sample> samples = mapper.readValue(in, new TypeReference<>() {});
            for (var sample : samples) {
                String answer = String.join(". ", sample.parts.stream().map(Part::text).toList()) + ".";
                var result = grader.grade(sample.question, new SpringWrittenPractice.Answer(answer));
                for (int i = 0; i < 5; i++) {
                    int criterion = i + 1;
                    var expected = sample.parts.stream().filter(p -> p.criteria.contains(criterion)).map(Part::text).toList();
                    String actual = result.items().get(i).evidence();
                    if (actual == null ? !expected.isEmpty() : !expected.contains(actual)) {
                        errors.add(sample.id + "/" + criterion + " expected=" + expected + " actual=" + actual);
                    }
                }
                long expectedScore = sample.parts.stream().flatMap(p -> p.criteria.stream()).distinct().count();
                if (result.score() != expectedScore) errors.add(sample.id + " score=" + result.score() + "/" + expectedScore);
            }
        }
        assertTrue(errors.isEmpty(), () -> String.join("\n", errors));
    }
}

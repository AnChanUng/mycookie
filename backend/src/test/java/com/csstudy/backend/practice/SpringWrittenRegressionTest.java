package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenRegressionTest {
    record Sample(String id, String group, String expected, String answer) {}

    private static String resource(String name) throws IOException {
        return new ClassPathResource("spring-written-" + name).getContentAsString(StandardCharsets.UTF_8);
    }

    private static List<Sample> samples(ObjectMapper mapper) throws IOException {
        var samples = new ArrayList<Sample>();
        for (String name : List.of("core", "context", "negation")) {
            for (String line : resource(name + ".tsv").lines().toList()) {
                var row = line.split("\t");
                assertEquals(4, row.length);
                samples.add(new Sample(row[0], row[1], row[2], row[3]));
            }
        }
        for (String name : List.of("development", "independent", "morph")) {
            for (var row : mapper.readTree(resource(name + ".json"))) {
                String indices = row.get(2).asText();
                assertTrue(indices.matches("0|[1-5]+"));
                var bits = new StringBuilder();
                for (int i = 1; i <= 5; i++) bits.append(indices.contains(Integer.toString(i)) ? '1' : '0');
                samples.add(new Sample(row.get(0).asText(), name, bits.toString(), row.get(3).asText()));
            }
        }
        for (String name : List.of("claims", "transfer", "reasoning")) {
            for (String line : resource(name + ".tsv").lines().toList()) {
                var row = line.split("\t");
                assertEquals(3, row.length, line);
                samples.add(new Sample(row[0], name, row[1], row[2]));
            }
        }
        return samples;
    }

    @Test void preventNewMistakesEvenWhenTotalsMatch() throws Exception {
        var mapper = new ObjectMapper();
        var grader = new SpringWrittenPractice(mapper);
        var cases = samples(mapper);
        assertEquals(954, cases.size());
        var errors = new ArrayList<String>();
        var seen = new HashSet<String>();
        int exact = 0, extra = 0, missing = 0;
        for (var sample : cases) {
            assertTrue(seen.add(sample.answer), "Duplicate answer in " + sample.group);
            assertTrue(sample.expected.matches("[01]{5}"));
            var grade = grader.grade(sample.id, new SpringWrittenPractice.Answer(sample.answer));
            assertEquals(5, grade.items().size());
            int awarded = 0, priorErrors = extra + missing;
            for (int i = 0; i < 5; i++) {
                assertNull(grade.items().get(i).holdReason(), sample.answer);
                String evidence = grade.items().get(i).evidence();
                if (evidence != null) {
                    assertTrue(!evidence.isBlank() && sample.answer.contains(evidence));
                    awarded++;
                }
                boolean expected = sample.expected.charAt(i) == '1';
                if (expected == (evidence != null)) continue;
                String key = sample.id + "\t" + (i + 1) + "\t" + sample.answer;
                if (expected) {
                    missing++;
                } else {
                    extra++;
                }
                errors.add(sample.group + (expected ? " 누락 " : " 오가점 ") + key);
            }
            assertEquals(awarded, grade.score());
            if (priorErrors == extra + missing) exact++;
        }
        var dir = Files.createDirectories(Path.of("build/reports/spring-written"));
        Files.writeString(dir.resolve("regression.md"),
            "### Spring 서술형 합성 답안 회귀 검사\n\n"
            + "5항목 전체 일치 " + exact + "/" + cases.size() + "건 · 오가점 " + extra
            + "건 · 누락 " + missing + "건 · 검토 필요 " + errors.size() + "건\n");
        assertTrue(errors.isEmpty(), () -> String.join("\n", errors));
    }
}

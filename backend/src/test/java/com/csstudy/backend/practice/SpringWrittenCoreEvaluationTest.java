package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenCoreEvaluationTest {
    @Test void compareEveryCriterionOnDevelopmentAndFrozenSamples() throws Exception {
        var grader = new SpringWrittenPractice(new ObjectMapper());
        var data = new ClassPathResource("spring-written-core.tsv").getContentAsString(StandardCharsets.UTF_8);
        var development = new Metrics();
        var fresh = new Metrics();
        for (String line : data.lines().toList()) {
            String[] row = line.split("\t");
            assertEquals(4, row.length);
            assertTrue(row[2].matches("[01]{5}"));
            var grade = grader.grade(row[0], new SpringWrittenPractice.Answer(row[3]));
            var metrics = row[1].equals("fresh") ? fresh : development;
            metrics.record(row[2], grade);
            if (row[1].equals("wrong") || row[1].equals("conflict")) {
                assertEquals(0, grade.score(), line);
            }
        }
        development.verify(300, 288, 2, 10);
        fresh.verify(36, 35, 0, 1);
    }

    private static class Metrics {
        int count, exact, extra, missing;

        void record(String expected, SpringWrittenGrader.Grade grade) {
            count++;
            int errors = extra + missing;
            for (int i = 0; i < expected.length(); i++) {
                boolean awarded = grade.items().get(i).evidence() != null;
                if (awarded && expected.charAt(i) == '0') extra++;
                if (!awarded && expected.charAt(i) == '1') missing++;
            }
            if (errors == extra + missing) exact++;
        }

        void verify(int size, int minExact, int maxExtra, int maxMissing) {
            assertEquals(size, count);
            assertTrue(exact >= minExact, "Exact matches: " + exact);
            assertTrue(extra <= maxExtra, "False positives: " + extra);
            assertTrue(missing <= maxMissing, "False negatives: " + missing);
        }
    }
}

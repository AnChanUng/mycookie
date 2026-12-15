package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenContextTest {
    @Test void compareItemDecisionsOnShortAndLongAnswers() throws Exception {
        var grader = new SpringWrittenPractice(new ObjectMapper());
        var data = new ClassPathResource("spring-written-context.tsv").getContentAsString(StandardCharsets.UTF_8);
        int shortCount = 0;
        int[] longCount = new int[6];
        int[] misses = new int[6];
        for (String line : data.lines().toList()) {
            var row = line.split("\t");
            assertEquals(4, row.length);
            assertTrue(row[2].matches("[01]{5}"));
            var grade = grader.grade(row[0], new SpringWrittenPractice.Answer(row[3]));
            boolean training = row[1].equals("blind");
            int expected = row[2].replace("0", "").length();
            if (training) {
                shortCount++;
            } else {
                assertEquals("long", row[1]);
                assertTrue(expected >= 3);
                longCount[expected]++;
            }
            for (int i = 0; i < 5; i++) {
                boolean granted = grade.items().get(i).evidence() != null;
                boolean required = row[2].charAt(i) == '1';
                if (training || granted) assertEquals(required, granted, line);
                else if (required) misses[expected]++;
            }
        }
        assertEquals(48, shortCount);
        for (int score = 3; score <= 5; score++) {
            assertEquals(8, longCount[score]);
            assertTrue(misses[score] <= 1, "Missing items at score " + score);
        }
    }

    @Test void similarWordsAloneDoNotProveTheClaim() throws Exception {
        var grader = new SpringWrittenPractice(new ObjectMapper());
        String[][] negatives = {
            {"di", "생성자에서 repository를 직접 만들었다."},
            {"di", "final이라 내부 데이터를 덮어쓸 수 없다."},
            {"di", "단위 테스트에 스프링을 켤 필요가 없지 않다."},
            {"scope", "여러 번 호출해도 B는 최초에 받은 것과 다르다."},
            {"scan", "주문 서비스는 빈 목록에 올라가지 않는다."},
            {"qualifier", "Qualifier가 특정 후보만 남기지 않는다."},
            {"qualifier", "Qualifier가 후보를 제한하는 것은 아닙니다."}
        };
        for (String[] row : negatives) {
            assertEquals(0, grader.grade(row[0], new SpringWrittenPractice.Answer(row[1])).score(), row[1]);
        }
    }
}

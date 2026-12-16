package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenClaimsTest {
    private final SpringWrittenPractice grader = new SpringWrittenPractice(new ObjectMapper());

    SpringWrittenClaimsTest() throws Exception {}

    @Test void compareEveryCriterionAndOriginalEvidence() throws Exception {
        var seen = new HashSet<String>();
        for (String name : new String[]{"claims", "transfer"}) {
            var data = new ClassPathResource("spring-written-" + name + ".tsv")
                .getContentAsString(StandardCharsets.UTF_8);
            for (String line : data.lines().toList()) {
                String[] row = line.split("\t");
                assertEquals(3, row.length, line);
                assertTrue(seen.add(row[2]), line);
                check(row[0], row[1], row[2]);
            }
        }
        assertEquals(50, seen.size());
    }

    @Test void keepUnrelatedSubjectsAndRebuttalsSeparate() {
        check("di", "00100", "final로 참조 재할당을 막는다. 그 필드의 내부 데이터는 변경할 수 있다.");
        check("di", "00100", "final로 재할당을 막는다. 그 필드를 교체할 수 있다는 주장은 틀렸다.");
        check("di", "00100", "final로 재할당을 막는다. 다른 설정 필드도 있다. 이 필드는 교체가 가능하다.");
        check("di", "00000", "로그 자리를 비우면 빌드에 실패한다. 프레임워크 없이 서비스를 직접 검사할 수 없다.");
        check("di", "00000", "실제 저장소 대신 미리 정한 값을 반환하는 객체를 주입하지 않는다.");
        check("scope", "01000", "프로토타입은 조회할 때마다 새 객체를 준다. 이 빈은 늘 같은 객체를 반환하지 않는다.");
    }

    private void check(String question, String expected, String answer) {
        var grade = grader.grade(question, new SpringWrittenPractice.Answer(answer));
        var bits = new StringBuilder();
        for (var item : grade.items()) {
            String quote = item.evidence();
            if (quote != null) assertTrue(!quote.isBlank() && answer.contains(quote), answer);
            bits.append(quote == null ? '0' : '1');
        }
        assertEquals(expected, bits.toString(), answer);
        assertEquals(expected.chars().filter(bit -> bit == '1').count(), grade.score(), answer);
    }
}

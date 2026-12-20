package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenConfidenceTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final SpringWrittenPractice practice = new SpringWrittenPractice(mapper);

    SpringWrittenConfidenceTest() throws Exception {}

    private SpringWrittenGrader.Grade grade(String text) {
        return practice.grade("di", new SpringWrittenPractice.Answer(text));
    }

    @Test void checkMissingDependencyAndCreationInOrder() throws Exception {
        var resource = new org.springframework.core.io.ClassPathResource("spring-written-omission.tsv");
        var cases = resource.getContentAsString(java.nio.charset.StandardCharsets.UTF_8).lines().toList();
        assertEquals(44, cases.size());
        assertNotNull(grade("필수 인자를 안 넘기면 컴파일에 실패한다.").items().get(1).evidence());
        for (var line : cases) {
            var row = line.split("\t");
            var grade = practice.grade(row[0], new SpringWrittenPractice.Answer(row[2]));
            var bits = new StringBuilder();
            for (var item : grade.items()) {
                bits.append(item.holdReason() != null ? '?' : item.evidence() == null ? '0' : '1');
                if (item.evidence() != null) assertTrue(row[2].contains(item.evidence()));
            }
            assertEquals(row[1], bits.toString(), row[2]);
        }
    }

    @Test void holdOnlyTheWithdrawnClaim() throws Exception {
        var result = grade("생성자 인자로 저장소를 받는다. final로 참조 재할당을 막는다. 이 말은 틀렸다.");
        assertEquals(1, result.score());
        assertEquals(1, result.getHeldCount());
        assertNotNull(result.items().get(2).holdReason());
        assertNull(result.items().get(2).evidence());
        var json = mapper.writeValueAsString(result);
        assertEquals("REVIEW_REQUIRED", mapper.readTree(json).path("confidence").asText());
        assertEquals(result, mapper.readValue(json, SpringWrittenGrader.Grade.class));
    }

    @Test void uncertainRelationIsNeitherCreditNorAConfirmedMiss() {
        var result = grade("필수 인자가 빌드에 영향을 준다.");
        assertEquals(0, result.score());
        assertEquals(1, result.getHeldCount());
        assertNotNull(result.items().get(1).holdReason());
        assertNotNull(result.items().get(1).hint());
        assertEquals("AUTO", grade("필수 인자를 생략해도 컴파일에 성공한다.").getConfidence());
        assertEquals("AUTO", grade("빌드 방법은 잘 모르겠습니다.").getConfidence());
    }

    @Test void readOldGradesWithoutReviewFields() throws Exception {
        var legacy = mapper.readValue("""
            {"score":0,"items":[{"criterion":"기준","evidence":null,"hint":"힌트"}]}
            """, SpringWrittenGrader.Grade.class);
        assertEquals(0, legacy.getHeldCount());
        assertEquals("AUTO", legacy.getConfidence());
    }
}

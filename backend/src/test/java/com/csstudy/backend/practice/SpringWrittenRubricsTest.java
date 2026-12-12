package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenRubricsTest {
    private static final String SAMPLE = """
        [{"id":"example","title":"예시","prompt":"설명하세요","source":"테스트","url":"https://example.org",
          "criteria":[
            {"label":"대상","example":"C++","terms":["{{language}}"]},
            {"label":"비교","example":"비교한다","terms":["비교"],"reject":"비교하지"},
            {"label":"선택","example":"선택한다","terms":["선택"],"alternatives":[["고른다"]]},
            {"label":"검증","example":"검증한다","terms":["검증"],"contradiction":"확인하지 않는다"},
            {"label":"설명","example":"이유를 적는다","terms":["이유","적는다"]}
          ]}]
        """;

    private SpringWrittenGrader.Question load(String json) throws Exception {
        return SpringWrittenRubrics.load(new ObjectMapper(),
            new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)),
            new ByteArrayInputStream("{\"language\":[\"c++\",\"씨플플\"]}".getBytes(StandardCharsets.UTF_8))).get(0);
    }

    @Test void newQuestionUsesOnlyData() throws Exception {
        var q = load(SAMPLE);
        assertEquals(5, SpringWrittenGrader.grade(q, "C++을 비교한다. 고른다. 검증한다. 이유를 적는다.").score());
        assertEquals(1, SpringWrittenGrader.grade(q, "씨플플. 비교하지 않는다. 검증한다. 확인하지 않는다.").score());
        assertEquals(0, SpringWrittenGrader.grade(q, "ccc. 이유.").score());
    }

    @Test void rejectsBrokenRubricsDuringLoad() {
        assertThrows(IllegalArgumentException.class, () -> load(SAMPLE.replace("language", "missing")));
        assertThrows(IllegalArgumentException.class, () -> load(SAMPLE.replace("비교", "대상")));
        assertThrows(IllegalArgumentException.class, () -> load(SAMPLE.replace("고른다", ".*")));
        assertThrows(IllegalArgumentException.class, () -> load(SAMPLE.replace("선택", "[")));
        assertThrows(IllegalArgumentException.class, () -> load(SAMPLE.replace("[\"이유\",\"적는다\"]", "[]")));
    }
}

package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenMorphTest {
    @Test void preservesOriginalQuoteAndRejectsNegatedVariants() throws Exception {
        var grader = new SpringWrittenPractice(new ObjectMapper());
        String answer = "필수 인자가 빠졌다면 생성 오류가 납니다";
        var result = grader.grade("di", new SpringWrittenPractice.Answer(answer));
        assertEquals(1, result.score());
        assertEquals(answer, result.items().get(1).evidence());
        assertEquals(0, grader.grade("di", new SpringWrittenPractice.Answer("가짜 객체를 넣지 않습니다.")).score());
        assertEquals(0, grader.grade("scope", new SpringWrittenPractice.Answer(
            "프로토타입 요청마다 새 객체가 생기는 것은 아니다.")).score());
    }
}

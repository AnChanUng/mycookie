package com.csstudy.backend.service;

import com.csstudy.backend.dto.GradeResponse;
import com.csstudy.backend.entity.Answer;
import com.csstudy.backend.entity.Question;
import com.csstudy.backend.repository.AnswerRepository;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GradingEvidenceTest {
    private final QuestionService questions = mock(QuestionService.class);
    private final AnswerRepository answers = mock(AnswerRepository.class);
    private final GradingService service = new GradingService(answers, questions);

    private GradeResponse grade(String model, String answer) {
        when(questions.findById(1L)).thenReturn(Question.builder().id(1L).answer(model).build());
        when(answers.save(any(Answer.class))).thenAnswer(call -> call.getArgument(0));
        return service.gradeAnswer(1L, answer, null);
    }

    private static final String MODEL = "트랜잭션은 **원자성**과 **격리성**을 보장한다.";

    @ParameterizedTest
    @CsvSource(value = {
        "원자성 격리성|0", "원자성, 격리성입니다.|0", "원자성은 보장하지 않는다.|0",
        "원자성은 보장하지만 격리성은 제공하지 않는다.|30",
        "원자성과 격리성을 보장한다.|60", "격리성을 보장한다는 설명은 틀렸다.|0",
        "원자성을 보장하지 않는다는 주장은 틀렸다.|30",
        "원자성을 보장한다. 이 설명은 틀렸다.|0",
        "원자성을 보장한다. 격리성을 보장한다. 앞의 주장을 철회한다.|30"
    }, delimiter = '|')
    void scoreOnlySupportedClaims(String answer, int score) {
        assertEquals(score, grade(MODEL, answer).getScore());
    }

    @Test void rejectPaddingAndRequireHalfForBonuses() {
        String padding = "장점 예시 비교 1. ".repeat(50);
        assertEquals(0, grade(MODEL, "원자성, 격리성 " + padding).getScore());
        String model = MODEL + " **지속성**";
        assertEquals(20, grade(model, "원자성을 보장한다. " + padding).getScore());
    }

    @Test void allowNegativeReference() {
        assertEquals(0, grade("**UDP**는 순서를 보장하지 않는다.", "UDP는 순서를 보장한다.").getScore());
        assertEquals(60, grade("**UDP**는 순서를 보장하지 않는다.", "UDP는 순서를 보장하지 않습니다.").getScore());
    }
}

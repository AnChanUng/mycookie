package com.csstudy.backend.service;

import com.csstudy.backend.dto.GradeResponse;
import com.csstudy.backend.entity.Answer;
import com.csstudy.backend.entity.Question;
import com.csstudy.backend.repository.AnswerRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GradingTermTest {
    private final QuestionService questions = mock(QuestionService.class);
    private final AnswerRepository answers = mock(AnswerRepository.class);
    private final GradingService service = new GradingService(answers, questions);

    private GradeResponse grade(String model, String answer) {
        when(questions.findById(1L)).thenReturn(Question.builder().id(1L).answer(model).build());
        when(answers.save(any(Answer.class))).thenAnswer(call -> call.getArgument(0));
        return service.gradeAnswer(1L, answer, null);
    }

    @ParameterizedTest
    @CsvSource({
        "큐는 요청을 처리한다,100", "큐에서 요청을 꺼낸다,100", "큐를 이용한다,100",
        "queue에 요청을 넣는다,100", "다큐는 정보를 제공한다,0", "큐브는 면이 있다,0",
        "큐장점은 빠르다,0", "큐,0", "큐는 요청을 처리하지 않는다,0"
    })
    void shortTermNeedsWordBoundaryAndEvidence(String answer, int expected) {
        assertEquals(expected, grade("**큐(Queue)**는 요청을 처리한다.", answer).getScore());
    }

    @Test void separatelyCountExplicitConcepts() {
        var result = grade("**락**과 **세마포어**는 접근을 제어한다.", "세마포어는 접근을 제어한다.");
        assertEquals(50, result.getScore());
        assertEquals(List.of("락"), result.getMissedKeywords());
        assertEquals(100, grade("**큐**는 선입선출이다.", "큐는 먼저 넣은 값을 먼저 꺼낸다.").getScore());
        assertEquals(0, grade("## 핵심 키워드\n- 힙", "힙합은 음악이다.").getScore());
    }

    @ParameterizedTest
    @CsvSource({
        "해시맵은 입력 순서를 보장하지 않는다,100",
        "해시맵은 데이터 삽입 순서를 보장하지 않습니다,100",
        "해시맵은 입력 순서를 보장한다,0",
        "해시맵은 입력 순서를 보장하지 않는다는 말은 틀렸다,0",
        "해시맵은 입력 시간을 보장하지 않는다,0",
        "해시맵은 다른 순서를 보장하지 않는다,0",
        "해시맵은 순서를 보장하지 않는다. 이 설명은 틀렸다,0"
    })
    void keepSubjectObjectVerbAndPolarity(String answer, int expected) {
        assertEquals(expected, grade("**해시맵**은 순서를 보장하지 않는다.", answer).getScore());
    }
}

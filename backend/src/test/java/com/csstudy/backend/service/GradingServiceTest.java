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

class GradingServiceTest {
    private final QuestionService questions = mock(QuestionService.class);
    private final AnswerRepository answers = mock(AnswerRepository.class);
    private final GradingService service = new GradingService(answers, questions);

    private GradeResponse grade(String model, String answer) {
        when(questions.findById(1L)).thenReturn(Question.builder().id(1L).answer(model).build());
        when(answers.save(any(Answer.class))).thenAnswer(call -> call.getArgument(0));
        return service.gradeAnswer(1L, answer, null);
    }

    @Test void extractInPriorityOrderAndExcludeFencedCodeAndOtherLists() {
        String model = """
            **교착 상태**
            ## 핵심 키워드
            - `상호 배제`
            * **비선점**
            ## 답변
            - 일반 항목
            Redis 사용. Redis 설명. Kafka 사용.
            ```java
            **코드 내부** Kafka
            ```
            """;
        assertIterableEquals(List.of("상호 배제", "비선점"), service.extractKeywords(model));
        assertIterableEquals(List.of("교착 상태", "Redis"), service.extractKeywords(model.replace("## 핵심 키워드", "## 참고").replace("**비선점**", "비선점")));
        assertTrue(service.extractKeywords(null).isEmpty());
        assertTrue(service.extractKeywords(" ").isEmpty());
    }

    private static List<String> terms(int count) {
        return IntStream.range(0, count).mapToObj(i -> "항" + (char) ('가' + i)).toList();
    }

    private static String model(int count) {
        return "## 핵심 키워드\n- " + String.join("\n- ", terms(count));
    }

    @Test void limitToFirstTwentyDistinctTerms() {
        assertIterableEquals(terms(20), service.extractKeywords(model(21)));
    }

    @ParameterizedTest
    @CsvSource({"무관,0", "원자성을 보장한다,50", "원자성과 격리성을 보장한다,100"})
    void keywordCoverage(String answer, int expected) {
        assertEquals(expected, grade("**원자성** **격리성**", answer).getScore());
    }

    @Test void roundRatherThanTruncate() {
        assertEquals(14, grade(model(7), "항가를 보장한다").getScore());
    }

    @Test void conciseAnswersAndPaddedAnswersEarnTheSameConceptCredit() {
        String padding = " 첫째, 장점과 단점을 예시로 비교한다.".repeat(30);
        for (String suffix : List.of("", padding)) {
            assertEquals(100, grade(model(2), "항가와 항각을 보장한다." + suffix).getScore());
            assertEquals(50, grade(model(2), "항가를 보장한다." + suffix).getScore());
            assertEquals(0, grade(model(2), padding).getScore());
        }
    }

    @Test void noKeywordsReturnsComparisonWithoutScoreOrSave() {
        var result = grade("강조 없는 답변", "장점 예시 비교 1." + "가".repeat(400));
        assertNull(result.getScore());
        assertNull(result.getGrade());
        assertEquals("강조 없는 답변", result.getModelAnswer());
        verify(answers, never()).save(any());
    }

    @ParameterizedTest
    @CsvSource({
        "5,25,F,많은 핵심 개념이 빠져있습니다.",
        "6,30,D,핵심 개념 일부를 놓치고 있습니다.",
        "9,45,D,핵심 개념 일부를 놓치고 있습니다.",
        "10,50,C,기본적인 이해는 있지만",
        "13,65,C,기본적인 이해는 있지만",
        "14,70,B,좋습니다!",
        "17,85,B,좋습니다!",
        "18,90,A,훌륭합니다!"
    })
    void feedbackAndGradeBoundaries(int hits, int expected, String grade, String prefix) {
        var result = grade(model(20), String.join("", terms(hits)) + " 보장한다");
        assertEquals(expected, result.getScore());
        assertEquals(grade, result.getGrade());
        assertTrue(result.getFeedback().startsWith(prefix), result.getFeedback());
    }

    @ParameterizedTest
    @CsvSource({"10,true", "11,false"})
    void onlyFeedbackTextOmitsLongLists(int count, boolean visible) {
        var result = grade(model(count + 1), "항가를 제공한다");
        assertEquals(List.of("항가"), result.getMatchedKeywords());
        assertEquals(count, result.getMissedKeywords().size());
        assertTrue(result.getFeedback().contains("잘 설명한 키워드: 항가"));
        assertEquals(visible, result.getFeedback().contains("놓친 키워드:"));
    }
}

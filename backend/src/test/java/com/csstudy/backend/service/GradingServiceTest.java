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
        assertIterableEquals(List.of("상호 배제", "비선점", "교착 상태", "Redis"), service.extractKeywords(model));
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
    @CsvSource({"무관,0", "원자성,30", "원자성과 격리성,60"})
    void keywordCoverage(String answer, int expected) {
        assertEquals(expected, grade("**원자성** **격리성**", answer).getScore());
    }

    @Test void roundRatherThanTruncate() {
        assertEquals(9, grade(model(7), "항가").getScore());
    }

    @ParameterizedTest
    @CsvSource({"49,0", "50,5", "99,5", "100,10", "199,10", "200,15", "399,15", "400,20"})
    void lengthBoundaries(int length, int points) {
        assertEquals(points, grade("**교착 상태**", "가".repeat(length)).getScore());
    }

    @ParameterizedTest
    @CsvSource({"장점 단점,5", "예시,5", "비교,5", "첫째,5", "장점 단점 예시 비교 먼저 1.,20"})
    void structureCountsEachCategoryOnce(String answer, int points) {
        assertEquals(points, grade("**원자성**", answer).getScore());
    }

    @Test void maximumScoreIncludesAllThreeComponents() {
        assertEquals(100, grade("**원자성**", "원자성 장점 예시 비교 먼저 " + "가".repeat(400)).getScore());
    }

    @Test void documentCurrentFallbackUntilScoringPolicyChanges() {
        assertEquals(30, grade("강조 없는 답변", "무관").getScore());
        assertEquals(70, grade("강조 없는 답변", "장점 예시 비교 1." + "가".repeat(400)).getScore());
    }

    @ParameterizedTest
    @CsvSource({
        "8,50,0,29,F,많은 핵심 개념이 빠져있습니다.",
        "10,20,0,30,D,핵심 개념 일부를 놓치고 있습니다.",
        "13,100,0,49,D,핵심 개념 일부를 놓치고 있습니다.",
        "15,50,0,50,C,기본적인 이해는 있지만",
        "18,200,0,69,C,기본적인 이해는 있지만",
        "20,100,0,70,B,좋습니다!",
        "18,400,3,89,B,좋습니다!",
        "20,400,2,90,A,훌륭합니다!"
    })
    void feedbackAndGradeBoundaries(int hits, int length, int categories, int expected, String grade, String prefix) {
        String text = String.join("", terms(hits)) + String.join("", List.of("장점", "예시", "비교").subList(0, categories));
        var result = grade(model(20), text + "가".repeat(length - text.length()));
        assertEquals(expected, result.getScore());
        assertEquals(grade, result.getGrade());
        assertTrue(result.getFeedback().startsWith(prefix), result.getFeedback());
    }

    @ParameterizedTest
    @CsvSource({"10,true", "11,false"})
    void onlyFeedbackTextOmitsLongLists(int count, boolean visible) {
        var result = grade(model(count + 1), "항가");
        assertEquals(List.of("항가"), result.getMatchedKeywords());
        assertEquals(count, result.getMissedKeywords().size());
        assertTrue(result.getFeedback().contains("잘 설명한 키워드: 항가"));
        assertEquals(visible, result.getFeedback().contains("놓친 키워드:"));
    }
}

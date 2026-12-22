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

class GradingKeywordAliasTest {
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
        "환형 대기 (Circular Wait),환형 대기,환형대기",
        "환형 대기 (Circular Wait),환형 대기,circular WAIT",
        "사용자 모드(User Mode),사용자 모드,UserMode에서",
        "AOF (Append Only File),AOF,aof를",
        "AOF (Append Only File),AOF,append only file",
        "은행원(Banker's Algorithm),은행원,Banker's Algorithm",
        "제1정규형 (1NF),제1정규형,1NF"
    })
    void acceptEitherForm(String term, String name, String answer) {
        for (String model : List.of("**" + term + "**", "## 핵심 키워드\n- " + term)) {
            var result = grade(model, answer + " 개념을 설명한다");
            assertEquals(100, result.getScore());
            assertEquals(List.of(name), result.getMatchedKeywords());
            assertTrue(result.getMissedKeywords().isEmpty());
        }
    }

    @Test void countAliasesOnceIncludingRepeatedEnglishAndBoldTerms() {
        String model = "## 핵심 키워드\n- BST\n- 이진 탐색 트리\n- 깊이\n## 답변\n**이진 탐색 트리 (BST)** BST. **깊이(Depth)**";
        var result = grade(model, "이진탐색트리 BST는 탐색을 지원한다");
        assertEquals(50, result.getScore());
        assertEquals(List.of("이진 탐색 트리"), result.getMatchedKeywords());
        assertEquals(List.of("깊이"), result.getMissedKeywords());
        assertFalse(result.getFeedback().contains("Depth"));
    }

    @Test void requireTokenBoundariesButAllowKoreanParticles() {
        String model = "**운영체제(OS)** **주소(IP)** **데이터베이스(DB)** **변수(X)**";
        assertEquals(0, grade(model, "POST SCRIPT DBMS X_1을 기록한다").getScore());
        assertEquals(100, grade(model, "OS는 IP와 DB에 (x)를 기록한다").getScore());
    }

    @Test void longLabelsCannotAddNewScoringRequirements() {
        String model = "**원자성** **중복 부분 문제 (Overlapping Subproblems)**";
        assertEquals(100, grade("## 핵심 키워드\n- 은행원 알고리즘(Banker's Algorithm)", "Banker's Algorithm으로 교착을 피한다").getScore());
        assertEquals(100, grade(model, "원자성을 보장한다").getScore());
        assertEquals(100, grade("**LSD** **LSD (Least Significant Digit)**", "Least Significant Digit부터 정렬한다").getScore());
    }

    @Test void skipSharedAliasAndExplanatoryParentheses() {
        assertEquals(0, grade("**가나다(AB)** **라마바(AB)**", "AB를 제공한다").getScore());
        assertEquals(0, grade("**Minor GC (Young Generation)** **자동(묵시적)**", "Young Generation 묵시적 처리를 한다").getScore());
    }
}

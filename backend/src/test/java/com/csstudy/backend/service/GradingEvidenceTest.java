package com.csstudy.backend.service;

import com.csstudy.backend.dto.GradeResponse;
import com.csstudy.backend.entity.Answer;
import com.csstudy.backend.entity.Question;
import com.csstudy.backend.repository.AnswerRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GradingEvidenceTest {
    @Test void glossaryOnlyExpandsTheNamedCriterion() {
        String rubric = "## 핵심 키워드\n- 클래스 로더\n- 가상 메모리";
        assertEquals(java.util.List.of("클래스 로더"),
                grade(rubric, "Class Loader는 클래스 파일을 읽는다. 클래스 로더는 클래스를 적재한다.").getMatchedKeywords());
        for (String answer : java.util.List.of("MyClassLoaderFactory는 도구다.", "Class Loader, 가상 메모리",
                "클래스 로더라는 용어가 있다.", "Class Loader는 클래스를 읽지 않는다.")) {
            assertEquals(0, grade(rubric, answer).getScore(), answer);
        }
    }

    @Test void requireBothRelatedPredicatesAndRejectAnUnrelatedObject() {
        String rubric = "## 핵심 키워드\n- 장치 연결/해제";
        assertEquals(60, grade(rubric, "장치를 연결한다. 장치를 해제한다.").getScore());
        assertEquals(0, grade(rubric, "장치를 연결한다. 잠금을 해제한다.").getScore());
        assertEquals(0, grade(rubric, "장치를 연결한다. 장치를 해제하지 않는다.").getScore());
        assertEquals(0, grade(rubric, "장치를 연결한다. 메뉴를 선택한다. 장치를 해제한다.").getScore());
    }

    @Test void titleRequiresEvidenceFromItsOwnSection() {
        String model = "## 핵심 키워드\n- 점검\n## 답변\n### 점검\n매분 서버 상태를 확인한다.";
        assertEquals(60, grade(model, "### 점검\n매분 서버 상태를 확인한다.").getScore());
        assertEquals(0, grade(model, "### 점검\n서버를 재시작한다.").getScore());
        assertEquals(0, grade(model, "### 점검\n### 배포\n매분 서버 상태를 확인한다.").getScore());
    }

    @Test void codeEvidencePreservesOperators() {
        String model = "## 핵심 키워드\n- 임계값 검사\n## 답변\n### 임계값 검사\n```java\nif (count > 12) alert();\n```";
        assertEquals(60, grade(model, model.substring(model.indexOf("###"))).getScore());
        assertEquals(0, grade(model, model.substring(model.indexOf("###")).replace(">", "<")).getScore());
    }

    @Test void aDiagramWithoutLanguageCanExplainAHeading() {
        String example = "### 작업 순서\n```\n준비 → 실행 → 종료\n```";
        String model = "## 핵심 키워드\n- 작업 순서\n## 답변\n" + example;
        assertEquals(60, grade(model, example).getScore());
        assertEquals(0, grade(model, example.replace("준비", "종료")).getScore());
    }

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

    @Test void bindHeadingToFirstExplanationOnly() {
        String model = "**장애 복구:**\n1. 백업에서 상태를 복원한다.";
        assertEquals(60, grade(model, "장애 복구:\n백업에서 상태를 복원한다.").getScore());
        assertEquals(0, grade(model, "장애 복구:\n서비스를 시작한다. 백업에서 상태를 복원한다.").getScore());
        assertEquals(0, grade(model, "장애 복구:\n백업에서 상태를 복원하지 않는다.").getScore());
        assertEquals(0, grade(model, model + " 이 설명은 틀렸다.").getScore());
    }

    @Test void tableNeedsEvidenceBeyondKeywordsAndMustKeepNumericValues() {
        String model = "**대기 시간**: 최대 15초";
        assertEquals(60, grade(model, "| 대기 시간 | 최대 15초 |").getScore());
        assertEquals(0, grade(model, "| 대기 시간 | 최대 30초 |").getScore());
        assertEquals(0, grade(MODEL, "| 원자성 | 격리성 |").getScore());
        assertEquals(60, grade("| 0.5 | **평균** | 표본의 산술 합을 개수로 나눈 값 |",
                "| 0.5 | 평균 | 표본의 산술 합을 개수로 나눈 값 |").getScore());
    }

    @Test void checkShortAndEnglishDefinitionsAgainstTheRightConcept() {
        assertEquals(60, grade("**다중 접속**: 가능", "다중 접속: 가능").getScore());
        assertEquals(0, grade("**저장**: 기본값 없음", "저장: 기본값 있음").getScore());
        assertEquals(60, grade("**탐색**: Breadth First Search", "탐색: Breadth First Search").getScore());
        assertEquals(0, grade("**탐색**: Breadth First Search", "탐색: Depth First Search").getScore());
    }
}

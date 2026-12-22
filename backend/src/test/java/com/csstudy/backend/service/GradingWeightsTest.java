package com.csstudy.backend.service;

import com.csstudy.backend.entity.Answer;
import com.csstudy.backend.entity.Question;
import com.csstudy.backend.repository.AnswerRepository;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GradingWeightsTest {
    @Test void rejectStaleDuplicateAndInvalidWeights() {
        var terms = List.of(GradingKeyword.parse("개념"));
        for (String rule : List.of("99:개념", "100:오타", "50:개념;50:개념", "0:개념;100:+다른 항목",
                "50:개념;50:+다른 항목|개념", "50:개념;50:+")) {
            assertThrows(IllegalArgumentException.class, () -> GradingWeights.apply(terms, rule), rule);
        }
    }

    private Map<String, Question> loadNotes() throws IOException {
        var notes = new HashMap<String, Question>();
        var files = new PathMatchingResourcePatternResolver().getResources("classpath*:content/**/*.md");
        for (var file : files) {
            String text = file.getContentAsString(StandardCharsets.UTF_8).replace("\r\n", "\n");
            String title = text.split("title: ", 2)[1].split("\n")[0].replace("\"", "").strip();
            String prompt = text.split("\n## 질문", 2)[1].split("\n## ", 2)[0].strip();
            String model = text.split("\n## 답변", 2)[1].split("\n## ", 2)[0].strip();
            var question = Question.builder().id(1L).title(title).content(prompt).answer(model).build();
            assertNull(notes.put(file.getFilename(), question), file.getFilename());
            var terms = GradingRubrics.find(question);
            assertFalse(terms.isEmpty(), title);
            assertTrue(terms.stream().allMatch(k -> k.weight() == 1)
                    || terms.stream().mapToInt(GradingKeyword::weight).sum() == 100, title);
        }
        return notes;
    }

    @Test void pairedAnswersOnlyCreditTheTargetConceptWhenExplained() throws IOException {
        checkPairs("grading-concept-pairs.tsv");
        checkPairs("grading-relation-pairs.tsv");
    }

    private void checkPairs(String file) throws IOException {
        var rows = new ClassPathResource(file)
                .getContentAsString(StandardCharsets.UTF_8).lines().toList();
        var notes = loadNotes();
        assertEquals(24, rows.size());
        for (String row : rows) {
            String[] fields = row.split("\t");
            assertEquals(4, fields.length, row);
            var note = notes.get(fields[0]);
            var terms = GradingRubrics.find(note);
            var concept = terms.stream().filter(k -> k.name().equals(fields[1])).findFirst().orElseThrow();
            assertTrue(new GradingEvidence(terms, note.getAnswer(), fields[2]).supports(concept), row);
            assertFalse(new GradingEvidence(terms, note.getAnswer(), fields[3]).supports(concept), row);
        }
    }

    @Test void scoreConceptsIndependentlyOfLengthAndStructure() throws IOException {
        var notes = loadNotes();
        var questions = mock(QuestionService.class);
        var answers = mock(AnswerRepository.class);
        var service = new GradingService(answers, questions);
        when(answers.save(any(Answer.class))).thenAnswer(call -> call.getArgument(0));
        record Example(String file, int points, String answer) {}
        var examples = List.of(
                new Example("01-bubble-sort.md", 100, "인접한 두 원소를 비교해 앞이 더 크면 교환하는 과정을 반복한다. 평균 시간은 O(n²)이다."),
                new Example("01-bubble-sort.md", 30, "평균 시간 복잡도는 O(n²)이다."),
                new Example("01-bubble-sort.md", 25, "서로 이웃한 원소를 비교한다."),
                new Example("01-bubble-sort.md", 0, "인접한 두 원소를 비교하지 않는다."),
                new Example("01-bubble-sort.md", 0, "안정 정렬이고 제자리 정렬이다."),
                new Example("04-oop.md", 100, "캡슐화로 상태를 숨기고 상속으로 기능을 물려받는다. 다형성으로 같은 호출에 다르게 응답하며 추상화로 본질만 드러낸다."),
                new Example("04-oop.md", 25, "캡슐화는 내부 상태를 숨긴다."),
                new Example("04-oop.md", 0, "SOLID 원칙을 지켜야 한다."),
                new Example("08-transaction.md", 100, "트랜잭션은 원자성, 일관성, 격리성, 지속성을 보장한다."),
                new Example("08-transaction.md", 20, "원자성은 모두 성공하거나 전부 취소됨을 보장한다."),
                new Example("08-transaction.md", 0, "원자성, 일관성, 격리성, 지속성"),
                new Example("01-key.md", 20, "외래키는 다른 테이블의 키를 참조한다."),
                new Example("01-key.md", 0, "외래키를 사용하지 않는다."),
                new Example("04-stack-queue.md", 60, "스택은 LIFO이고 큐는 FIFO이다."),
                new Example("04-stack-queue.md", 100, "스택은 LIFO로 함수 호출에 쓰이고 큐는 FIFO로 작업 대기열에 쓰인다."),
                new Example("04-stack-queue.md", 0, "덱은 양쪽에서 삽입과 삭제가 가능하다."),
                new Example("06-http-https.md", 0, "상태 코드를 쓰며 Stateless 방식으로 동작한다."),
                new Example("06-http-https.md", 100, "HTTP는 평문으로 전송하고 HTTPS는 TLS로 암호화한다."),
                new Example("01-osi-7-layer.md", 0, "TCP/IP 4계층을 설명한다."),
                new Example("01-osi-7-layer.md", 100, "물리 계층은 비트를 보낸다. 데이터링크 계층은 프레임을 보낸다. 네트워크 계층은 경로를 결정한다. 전송 계층은 종단 간 통신을 맡는다. 세션 계층은 연결을 관리한다. 표현 계층은 형식을 변환한다. 응용 계층은 서비스를 제공한다."),
                new Example("14-solid.md", 20, "단일 책임 원칙은 변경의 이유를 하나로 제한한다."),
                new Example("14-solid.md", 0, "단일 책임 원칙, 개방-폐쇄 원칙, 리스코프 치환 원칙, 인터페이스 분리 원칙, 의존 역전 원칙"),
                new Example("18-component-annotation.md", 25, "@Controller는 웹 요청을 처리한다."),
                new Example("18-component-annotation.md", 0, "@Component, @Service, @Repository, @Controller"),
                new Example("04-stack-queue.md", 0, "스택은 FIFO로 동작하며 큐는 LIFO로 동작한다."),
                new Example("04-stack-queue.md", 0, "스택은 FIFO로 동작한다."),
                new Example("04-stack-queue.md", 0, "큐는 LIFO로 동작한다."),
                new Example("04-stack-queue.md", 30, "스택은 LIFO로 동작한다."),
                new Example("04-stack-queue.md", 30, "큐는 FIFO로 동작한다."),
                new Example("11-dfs-bfs.md", 0, "BFS는 스택으로 구현한다."),
                new Example("11-dfs-bfs.md", 0, "DFS는 큐를 쓰며 BFS는 스택을 쓴다."),
                new Example("15-dijkstra.md", 20, "방문하지 않은 정점 중 거리가 최소인 정점을 뽑는다."),
                new Example("15-dijkstra.md", 0, "방문하지 않은 정점 중 거리가 최소인 정점을 뽑지 않는다."),
                new Example("10-observer-pattern.md", 0, "상태를 변경한다."),
                new Example("10-observer-pattern.md", 25, "상태 변화가 생기면 관찰자에게 알림을 보낸다.")
        );
        String padding = " 첫째, 예시와 장점 및 단점을 비교한다. " + "이 문장은 부연 설명이다. ".repeat(32);
        for (var item : examples) {
            var question = notes.get(item.file());
            assertNotNull(question, item.file());
            when(questions.findById(1L)).thenReturn(question);
            for (String suffix : List.of("", padding)) {
                var result = service.gradeAnswer(1L, item.answer() + suffix, null);
                assertEquals(item.points(), result.getScore(), item.answer() + result.getMatchedKeywords());
            }
        }
    }
}

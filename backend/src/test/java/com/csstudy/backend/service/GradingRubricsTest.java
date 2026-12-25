package com.csstudy.backend.service;

import com.csstudy.backend.entity.Answer;
import com.csstudy.backend.entity.Question;
import com.csstudy.backend.repository.AnswerRepository;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GradingRubricsTest {
    private final QuestionService questions = mock(QuestionService.class);
    private final GradingService grader = new GradingService(mock(AnswerRepository.class), questions);

    private Question note(org.springframework.core.io.Resource file) throws IOException {
        String text = file.getContentAsString(StandardCharsets.UTF_8).replace("\r\n", "\n");
        return Question.builder().id(1L)
                .title(text.split("title: ", 2)[1].split("\n")[0].replace("\"", "").strip())
                .content(text.split("\n## 질문", 2)[1].split("\n## ", 2)[0].strip())
                .answer(text.split("\n## 답변", 2)[1].split("\n## ", 2)[0].strip()).build();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "data-structure/04-stack-queue.md|스택은 마지막에 넣은 것이 먼저 나오고 큐는 먼저 넣은 것이 먼저 나온다.|60",
        "data-structure/04-stack-queue.md|스택은 먼저 넣은 것이 먼저 나오고 큐는 마지막에 넣은 것이 먼저 나온다.|0",
        "data-structure/04-stack-queue.md|스택과 큐는 각각 LIFO와 FIFO 방식으로 동작한다.|60",
        "data-structure/04-stack-queue.md|스택과 큐는 각각 FIFO와 LIFO 방식으로 동작한다.|0",
        "data-structure/04-stack-queue.md|스택은 실행 취소에 쓰고 큐는 프린터 대기열에 쓴다.|40",
        "data-structure/04-stack-queue.md|큐는 실행 취소에 쓰고 스택은 프린터 대기열에 쓴다.|0",
        "algorithm/11-dfs-bfs.md|DFS와 BFS는 각각 스택과 큐를 사용한다.|80",
        "algorithm/11-dfs-bfs.md|DFS와 BFS는 각각 큐와 스택을 사용한다.|0",
        "data-structure/04-stack-queue.md|FIFO를 공부했다. 스택은 후입선출 방식이다.|30",
        "data-structure/04-stack-queue.md|스택은 마지막에 넣은 원소를 먼저 꺼내지 않는다.|0"
    })
    void compareRelatedClaims(String path, String answer, int expected) throws IOException {
        when(questions.findById(1L)).thenReturn(note(new org.springframework.core.io.ClassPathResource("content/" + path)));
        assertEquals(expected, grader.gradeAnswer(1L, answer, null).getScore());
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "data-structure/04-stack-queue.md|스택은 LIFO로 동작한다. 큐는 LIFO와 달리 FIFO로 동작한다.|60",
        "data-structure/04-stack-queue.md|스택은 FIFO가 아닌 LIFO로 동작한다. 큐는 FIFO로 동작한다.|60",
        "data-structure/04-stack-queue.md|큐는 후입선출 방식이 아니라 선입선출 방식으로 동작한다.|30",
        "algorithm/11-dfs-bfs.md|DFS는 스택을 사용한다. BFS는 스택 대신 큐를 사용한다.|80",
        "algorithm/11-dfs-bfs.md|DFS는 스택을 사용한다. BFS는 스택을 사용하는 대신 큐를 사용한다.|80",
        "algorithm/11-dfs-bfs.md|DFS는 큐가 아닌 스택을 사용하고 BFS는 스택이 아닌 큐를 사용한다.|80",
        "algorithm/11-dfs-bfs.md|DFS는 스택이 아닌 큐를 사용하고 BFS는 큐가 아닌 스택을 사용한다.|0",
        "data-structure/04-stack-queue.md|스택은 LIFO로 동작한다. 큐는 FIFO와 달리 LIFO로 동작한다.|0",
        "data-structure/04-stack-queue.md|큐는 FIFO가 아닌 LIFO로 동작한다.|0",
        "data-structure/04-stack-queue.md|스택은 LIFO가 아니라 FIFO로 동작한다.|0",
        "data-structure/04-stack-queue.md|스택은 FIFO와 달리 LIFO로 동작하지 않는다.|0",
        "algorithm/11-dfs-bfs.md|BFS는 큐 대신 스택을 사용한다.|0"
    })
    void contrastedPropertyIsNotTheSubjectsProperty(String path, String answer, int expected) throws IOException {
        compareRelatedClaims(path, answer, expected);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "data-structure/04-stack-queue.md|스택은 나중에 넣은 것이 먼저 나가고 큐는 먼저 넣은 것이 먼저 나간다.|60",
        "data-structure/04-stack-queue.md|스택은 나중에 넣은 것이 먼저 나갑니다. 큐는 먼저 넣은 것이 먼저 나갑니다.|60",
        "data-structure/04-stack-queue.md|스택은 나중에 넣은 것이 먼저 빠집니다. 큐는 먼저 넣은 것이 먼저 빠집니다.|60",
        "data-structure/04-stack-queue.md|스택은 나중에 넣은 것을 먼저 꺼내고, 큐는 먼저 넣은 것을 먼저 꺼낸다.|60",
        "data-structure/04-stack-queue.md|스택은 나중에 넣은 것이 먼저 처리되고 큐는 먼저 넣은 것이 먼저 처리됩니다.|60",
        "data-structure/04-stack-queue.md|스택은 나중에 넣은 것이 먼저 제거되고, 큐는 먼저 넣은 것이 먼저 제거됩니다.|60",
        "data-structure/04-stack-queue.md|스택은 먼저 넣은 것이 먼저 나가고, 큐는 나중에 넣은 것이 먼저 나간다.|0",
        "data-structure/04-stack-queue.md|스택은 먼저 넣은 것이 먼저 빠집니다. 큐는 나중에 넣은 것이 먼저 처리됩니다.|0",
        "data-structure/04-stack-queue.md|스택은 나중에 넣은 것이 먼저 나가지 않는다.|0"
    })
    void sameRemovalOrderScoresTheSameForEveryPredicate(String path, String answer, int expected) throws IOException {
        compareRelatedClaims(path, answer, expected);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "network/06-http-https.md|HTTP는 데이터를 평문으로 전송한다. HTTPS는 TLS를 사용해 데이터를 암호화한다. HTTP는 데이터를 암호화하지 않는다.|100",
        "network/06-http-https.md|HTTP는 데이터를 암호화하지 않고 평문으로 전송한다. HTTPS는 SSL/TLS로 데이터를 암호화해 전송한다.|100",
        "network/06-http-https.md|HTTP는 데이터를 암호화하지 않는다.|0",
        "network/06-http-https.md|HTTP는 평문으로 전송한다. HTTPS는 TLS를 사용한다. HTTPS는 HTTP와 달리 데이터를 암호화하지 않는다.|50",
        "network/06-http-https.md|HTTP는 평문으로 전송한다. TLS는 데이터를 암호화한다. TLS는 데이터를 암호화하지 않는다.|25"
    })
    void plainHttpDoesNotDenyHttpsEncryption(String path, String answer, int expected) throws IOException {
        compareRelatedClaims(path, answer, expected);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "algorithm/01-bubble-sort.md|인접한 두 원소를 비교해서 순서가 틀리면 교환하는 과정을 반복한다.|70",
        "algorithm/01-bubble-sort.md|인접한 두 원소를 비교해서 순서가 맞지 않으면 교환하는 과정을 반복한다.|70",
        "algorithm/01-bubble-sort.md|순서가 틀리면 교환하지 않는다.|0",
        "algorithm/01-bubble-sort.md|인접한 두 원소를 비교한다는 설명은 틀리다.|0"
    })
    void wrongOrderIsAConditionNotADenial(String path, String answer, int expected) throws IOException {
        compareRelatedClaims(path, answer, expected);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "data-structure/07-binary-search-tree.md|왼쪽 자식이 부모보다 작고 오른쪽 자식이 부모보다 크다.|35",
        "data-structure/07-binary-search-tree.md|왼쪽 서브트리에는 작은 값을, 오른쪽 서브트리에는 큰 값을 저장한다.|35",
        "data-structure/07-binary-search-tree.md|부모보다 작은 값은 왼쪽 자식에, 큰 값은 오른쪽 자식에 둔다.|35",
        "data-structure/07-binary-search-tree.md|부모는 왼쪽 자식보다 크고 오른쪽 자식보다 작다.|35",
        "data-structure/07-binary-search-tree.md|왼쪽 자식은 부모보다 작다.|35",
        "data-structure/07-binary-search-tree.md|왼쪽 자식 < 부모 < 오른쪽 자식 규칙을 만족한다.|35",
        "data-structure/07-binary-search-tree.md|찾는 값 < 노드이면 왼쪽 자식으로, 찾는 값 > 노드이면 오른쪽 자식으로 이동한다.|35",
        "data-structure/07-binary-search-tree.md|왼쪽 자식이 부모보다 크고 오른쪽 자식이 부모보다 작다.|0",
        "data-structure/07-binary-search-tree.md|부모보다 큰 값은 왼쪽 자식에, 작은 값은 오른쪽 자식에 둔다.|0",
        "data-structure/07-binary-search-tree.md|부모는 왼쪽 자식보다 작고 오른쪽 자식보다 크다.|0",
        "data-structure/07-binary-search-tree.md|왼쪽 자식과 오른쪽 자식은 모두 부모보다 작다.|0",
        "data-structure/07-binary-search-tree.md|왼쪽 자식 > 부모 > 오른쪽 자식 규칙을 만족한다.|0",
        "data-structure/07-binary-search-tree.md|왼쪽 자식은 부모보다 작지 않다.|0",
        "data-structure/07-binary-search-tree.md|왼쪽 자식과 오른쪽 자식을 가진다.|0"
    })
    void binarySearchTreeNeedsTheRightOrder(String path, String answer, int expected) throws IOException {
        compareRelatedClaims(path, answer, expected);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "operating-system/13-page-replacement.md|LRU는 먼저 들어온 페이지가 아니라 가장 오랫동안 사용되지 않은 페이지를 교체한다.|25",
        "operating-system/13-page-replacement.md|LRU는 먼저 들어온 순서와 상관없이 가장 오랫동안 사용되지 않은 페이지를 교체한다.|25",
        "operating-system/13-page-replacement.md|LRU는 오랫동안 사용되지 않은, 즉 최근에 사용된 적이 없는 페이지를 교체한다.|25",
        "operating-system/13-page-replacement.md|LRU는 가장 오랫동안 사용되지 않은 페이지가 아니라 먼저 들어온 페이지를 교체한다.|0",
        "operating-system/13-page-replacement.md|LRU는 오랫동안 사용되지 않은 페이지보다 먼저 들어온 페이지를 교체한다.|0",
        "operating-system/13-page-replacement.md|FIFO는 먼저 들어온 순서와 상관없이 최근에 사용한 페이지를 교체한다.|0"
    })
    void replacementOrderIgnoresTheContrastedCriterion(String path, String answer, int expected) throws IOException {
        compareRelatedClaims(path, answer, expected);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "software-engineering/04-oop.md|캡슐화는 내부 구현을 몰라도 객체를 사용할 수 있게 한다.|25",
        "software-engineering/04-oop.md|캡슐화를 지키면 클라이언트는 객체의 내부 구현을 모른다.|25",
        "software-engineering/04-oop.md|캡슐화는 몰라도 된다.|0",
        "software-engineering/04-oop.md|캡슐화를 몰라도 개발할 수 있다.|0",
        "software-engineering/04-oop.md|캡슐화는 뜻을 몰라도 된다.|0",
        "software-engineering/04-oop.md|저는 캡슐화의 내부 구현을 모른다.|0",
        "software-engineering/04-oop.md|사용자는 캡슐화를 모른다.|0",
        "software-engineering/04-oop.md|캡슐화는 내부 구현을 몰라도 되는지 모르겠다.|0"
    })
    void onlyTheWritersIgnoranceIsDiscarded(String path, String answer, int expected) throws IOException {
        compareRelatedClaims(path, answer, expected);
    }

    @Test void readingDataIsAnExplanationButReadingAboutAConceptIsNot() throws IOException {
        when(questions.findById(1L)).thenReturn(note(new org.springframework.core.io.ClassPathResource(
                "content/database/09-transaction-isolation.md")));
        for (String answer : List.of("REPEATABLE READ에서는 두 번째 조회도 처음과 같은 값을 읽었습니다.",
                "REPEATABLE READ에서는 같은 값을 두 번 읽었다.")) {
            assertEquals(List.of("REPEATABLE READ"), grader.gradeAnswer(1L, answer, null).getMatchedKeywords(), answer);
        }
        assertEquals(List.of("READ COMMITTED"),
                grader.gradeAnswer(1L, "READ COMMITTED는 커밋된 데이터만 읽었습니다.", null).getMatchedKeywords());
        for (String answer : List.of("REPEATABLE READ를 읽었다.", "REPEATABLE READ에 대해 읽었습니다.",
                "REPEATABLE READ에 대한 책을 읽었어요.", "REPEATABLE READ 관련 데이터를 읽었다.")) {
            assertEquals(0, grader.gradeAnswer(1L, answer, null).getScore(), answer);
        }
    }

    @Test void packagedExamplesExplainTheConceptsButListsDoNot() throws IOException {
        var files = new PathMatchingResourcePatternResolver().getResources("classpath*:content/**/*.md");
        for (var file : files) {
            var question = note(file);
            doReturn(question).when(questions).findById(1L);
            String list = String.join(", ", GradingRubrics.find(question).stream().map(GradingKeyword::name).toList());
            assertEquals(100, grader.gradeAnswer(1L, question.getAnswer(), null).getScore(), file.getFilename());
            for (String suffix : List.of("", "에 대해 공부했다.", "는 모두 중요하다.")) {
                assertEquals(0, grader.gradeAnswer(1L, list + suffix, null).getScore(), file.getFilename() + suffix);
            }
        }
    }

    @Test void ignoreCopiedTitleAndPromptWithoutDiscardingTheExplanation() {
        var question = Question.builder().title("AOP란 무엇인가요?")
                .content("AOP의 동작 방식을 설명해주세요.").build();
        String copy = "## **AOP란 무엇인가요?**\n> AOP의 동작 방식을 설명해주세요.";
        assertEquals("", GradingRubrics.explanation(question, copy));
        String claim = "AOP는 공통 관심사를 분리한다.";
        assertEquals(claim, GradingRubrics.explanation(question, copy + "\n" + claim));
    }

    @Test void everyPackagedQuestionHasItsOwnConcepts() throws IOException {
        var files = new PathMatchingResourcePatternResolver().getResources("classpath*:content/**/*.md");
        assertTrue(files.length >= 109);
        for (var file : files) {
            String text = file.getContentAsString(StandardCharsets.UTF_8).replace("\r\n", "\n");
            String title = text.split("title: ", 2)[1].split("\n")[0].replace("\"", "").strip();
            String prompt = text.split("\n## 질문", 2)[1].split("\n## ", 2)[0].strip();
            var question = Question.builder().title(title).content(prompt).build();
            var terms = GradingRubrics.find(question);
            assertTrue(GradingRubrics.explanation(question, title).isBlank(), title);
            assertTrue(GradingRubrics.explanation(question, prompt).isBlank(), title);
            assertFalse(terms.isEmpty(), title);
            for (var term : terms) {
                assertFalse(GradingRubrics.isLabel(term.name()), title);
                assertFalse(term.name().contains(",") || term.name().contains("|"), term.name());
            }
            assertTrue(GradingRubrics.find(Question.builder().title(title).content("다른 질문").build()).isEmpty());
        }
    }

    @Test void alternativesAreOneConceptAndListsAreSeparateConcepts() {
        var terms = GradingRubrics.keywords("""
                ## 핵심 키워드
                - 장점:
                - 의미 있는 네이밍 | 의미 있는 이름
                - FIFO, LRU, LFU, OPT
                ## 답변
                - 해설
                """);
        assertEquals(List.of("의미 있는 네이밍", "FIFO", "LRU", "LFU", "OPT"),
                terms.stream().map(GradingKeyword::name).toList());
        assertTrue(terms.get(0).forms().contains("의미 있는 이름"));
    }

    @Test void storedAnswerNeedsNoKeywordSection() {
        var questions = mock(QuestionService.class);
        var answers = mock(AnswerRepository.class);
        var service = new GradingService(answers, questions);
        String model = "**장점:** 단순하다.\n**단점:** 느리다.";
        when(questions.findById(1L)).thenReturn(Question.builder().id(1L)
                .title("거품 정렬(Bubble Sort)")
                .content("버블 정렬(Bubble Sort)의 동작 원리와 시간 복잡도에 대해 설명해주세요.")
                .answer(model).build());
        when(answers.save(any(Answer.class))).thenAnswer(call -> call.getArgument(0));
        var result = service.gradeAnswer(1L,
                "It compares neighboring values and swaps them when needed. Average time is O(n²).", null);
        assertEquals(List.of("인접 요소 비교", "조건부 교환", "O(n^2) 시간 복잡도"), result.getMatchedKeywords());
        assertEquals(model, result.getModelAnswer());
        assertTrue(service.gradeAnswer(1L, "인접한 두 원소를 비교하고 순서가 맞지 않으면 교환한다.", null)
                .getMatchedKeywords().containsAll(List.of("인접 요소 비교", "조건부 교환")));
        assertEquals(80, result.getScore());
        assertEquals(100, service.gradeAnswer(1L,
                "인접한 두 원소를 비교해 앞이 더 크면 교환하는 과정을 반복한다. 평균 시간은 O(n²)이다.", null).getScore());
        for (String answer : List.of("장점과 단점을 설명한다.", "인접 요소 비교/교환, 안정 정렬",
                "불안정 정렬이다.", "시간 복잡도는 O(n log n)이다.",
                "It does not compare adjacent elements or swap them.")) {
            assertEquals(0, service.gradeAnswer(1L, answer, null).getScore(), answer);
        }
    }
}

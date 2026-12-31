package com.csstudy.backend.algorithm;

import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.*;
import java.util.List;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("test")
class NotionSolutionsTest {

    @Autowired AlgorithmProblemRepository problems;
    @Autowired AlgorithmSolutionRepository solutions;
    private final StudyNotifier notifier = mock(StudyNotifier.class);
    private FakeNotion notion;
    private AlgorithmStudy study;
    private NotionSolutions service;
    private String one, two;

    @BeforeEach
    void setUp() throws Exception {
        solutions.deleteAll();
        problems.deleteAll();
        notion = new FakeNotion();
        Clock clock = new Clock() {
            @Override public ZoneId getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(ZoneId zone) { return this; }
            @Override public Instant instant() { return notion.now; }
        };
        NotionClient client = new NotionClient(notion.url(), "key", Duration.ZERO);
        study = new AlgorithmStudy(client, problems, solutions, notifier, "problems", "", "", clock);
        service = new NotionSolutions(study, client, () -> true, "solutions", clock);
        one = notion.problem("치킨", "week2");
        two = notion.problem("토마토", "week2");
        study.sync();
        study.importAll(List.of(row(one, "가", "class A {}"), row(one, "나", "class B {}")));
    }

    @AfterEach
    void close() { service.stop(); study.stop(); notion.close(); }

    private static AlgorithmStudy.Import row(String problem, String member, String code) {
        return new AlgorithmStudy.Import(problem, member, "", List.of(new SolutionBody.Code("", "java", code, "")), "", null, null, null);
    }
    private ObjectNode[] blocks(String code) { return new ObjectNode[]{notion.block("heading_3", "코드"), notion.block("code", code), notion.block("heading_3", "회고")}; }
    private String code(String problem, String member) {
        return study.detail(problem).solutions().stream().filter(s -> s.member().equals(member)).findFirst().map(s -> s.codes().get(0).text()).orElse(null);
    }
    private void rewrite(String page, String code) { notion.children.remove(page); String made = notion.solution("x", "x", blocks(code)); notion.children.put(page, notion.children.remove(made)); notion.solutions.remove(made); notion.edit(page); }
    private void later(Duration by) { notion.now = notion.now.plus(by); }

    @Test
    void 노션에서_고치면_따라가고_화면에서_고친_풀이는_두며_새로_푼_것만_알린다() {
        String mine = notion.solution(one, "가", blocks("class A {}")), other = notion.solution(one, "나", blocks("class B {}"));
        notion.solution(two, "나", blocks("old"));
        notion.solution(two, "그만둔 사람", blocks("x"));
        later(Duration.ofHours(2));
        service.tick();
        assertThat(solutions.count()).isEqualTo(3);
        assertThat(code(two, "나")).isEqualTo("old");
        verify(notifier, never()).solved(any(), any(), anyInt(), anyInt());

        AlgorithmStudy.Solution edit = study.detail(one).solutions().get(1);
        study.save(one, new AlgorithmStudy.Edit("나", edit.codes().get(0).id(), "web", "java", null, edit.base()));
        rewrite(mine, "class A2 {}");
        rewrite(other, "class B2 {}");
        String fresh = notion.solution(two, "가", blocks(""));
        service.tick();
        assertThat(code(one, "가")).isEqualTo("class A2 {}");
        assertThat(code(one, "나")).isEqualTo("web");
        assertThat(code(two, "가")).as("아직 빈 페이지").isNull();

        later(Duration.ofMinutes(10));
        rewrite(fresh, "new");
        service.tick();
        service.tick();
        assertThat(code(two, "가")).isEqualTo("new");
        verify(notifier, times(1)).solved(eq("가"), eq("토마토"), eq(2), eq(2));

        later(Duration.ofMinutes(10));
        rewrite(mine, "");
        service.tick();
        assertThat(code(one, "가")).as("노션에서 코드를 지워도 남긴다").isEqualTo("class A2 {}");
        assertThat(solutions.count()).isEqualTo(4);
    }

    @Test
    void 연결되지_않았으면_쉬었다가_연결된_뒤_저절로_받는다() {
        notion.solution(two, "가", blocks("code"));
        notion.failNext = 404;
        service.tick();
        assertThat(study.status().problem()).contains("404");
        int calls = notion.calls.size();
        service.tick();
        assertThat(notion.calls).as("쉬는 동안 묻지 않는다").hasSize(calls);
        later(Duration.ofMinutes(6));
        service.tick();
        assertThat(code(two, "가")).isEqualTo("code");
        assertThat(study.status().problem()).isEmpty();
    }

    @Test
    void 한_사람이_같은_문제에_페이지를_두_장_만들어도_번갈아_덮어쓰지_않는다() {
        notion.solution(two, "가", blocks("first"));
        notion.solution(two, "가", blocks("second"));
        service.tick();
        String kept = code(two, "가");
        service.tick();
        assertThat(code(two, "가")).isEqualTo(kept);
        assertThat(solutions.count()).isEqualTo(3);
    }

    @Test
    void 저장소에서_온_풀이를_보존하면서_다른_담당자의_노션_풀이를_같은_문제로_가져온다() {
        study.saveFromGithub(two, new AlgorithmStudy.Edit("가", null, "github", "java", null, null), true);
        String id = study.detail(two).solutions().get(0).codes().get(0).id();
        notion.relatedDb = "solutions";
        study.sync();
        assertThat(solutions.findByProblemId(two).get(0).getNotionPage()).isNull();

        notion.solution(two, "가", blocks("notion copy"));
        notion.solution(two, "나", blocks("notion code"));
        service.tick();

        assertThat(code(two, "가")).isEqualTo("github");
        assertThat(code(two, "나")).isEqualTo("notion code");
        assertThat(study.detail(two).solutions().stream().filter(s -> s.member().equals("가"))
                .findFirst().orElseThrow().codes().get(0).id()).isEqualTo(id);
    }

    @Test
    void 앞의_코드를_지우고_뒤의_코드를_고쳐도_번호가_다른_코드로_옮겨_가지_않는다() {
        String a = "class A {\n  int a = 1;\n  int b = 2;\n}", b = "class B {\n  long x = 1;\n  long y = 2;\n}";
        study.importAll(List.of(new AlgorithmStudy.Import(two, "가", "", List.of(new SolutionBody.Code("", "java", a, ""), new SolutionBody.Code("", "java", b, "")), "", null, null, null)));
        List<SolutionBody.Code> old = study.detail(two).solutions().get(0).codes();
        String page = notion.solution(two, "가", blocks(b.replace("2", "3")));
        service.tick();
        assertThat(study.detail(two).solutions().get(0).codes()).extracting(SolutionBody.Code::id).containsExactly(old.get(1).id());

        // 비슷한 코드가 없고 수도 다르면 새 번호를 쓴다
        String made = notion.solution("x", "x", notion.block("heading_3", "코드"), notion.block("code", "print(1)"), notion.block("code", "print(2)"));
        notion.children.put(page, notion.children.remove(made));
        notion.solutions.remove(made);
        notion.edit(page);
        service.tick();
        assertThat(study.detail(two).solutions().get(0).codes()).hasSize(2).extracting(SolutionBody.Code::id).doesNotContain(old.get(0).id(), old.get(1).id());
    }

    @Test
    void 화면에서_지운_풀이는_노션에서_되살아나지_않는다() {
        notion.solution(one, "가", blocks("class A {}"));
        AlgorithmStudy.Solution edit = study.detail(one).solutions().get(0);
        study.save(one, new AlgorithmStudy.Edit("가", edit.codes().get(0).id(), "", "java", null, edit.base()));
        service.tick();
        assertThat(code(one, "가")).isEmpty();
    }

    @Test
    void 문제가_늦게_생긴_풀이도_한_시간_안에_받는다() {
        notion.solution(two, "가", blocks("a"));
        notion.solution(two, "나", blocks("b"));
        service.tick();
        later(Duration.ofHours(2));
        String late = notion.problem("나중 문제", "week3");
        notion.solution(late, "가", blocks("late"));
        service.tick();
        assertThat(solutions.count()).as("문제가 아직 없다").isEqualTo(4);
        study.sync();
        later(Duration.ofHours(1));
        service.tick();
        assertThat(code(late, "가")).isEqualTo("late");
    }
}

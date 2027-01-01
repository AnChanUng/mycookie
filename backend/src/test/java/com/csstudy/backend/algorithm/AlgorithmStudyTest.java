package com.csstudy.backend.algorithm;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.*;
import java.util.List;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AlgorithmStudyTest {

    @Autowired AlgorithmProblemRepository problems;
    @Autowired AlgorithmSolutionRepository solutions;
    @Autowired AlgorithmEditorRepository editors;
    @Autowired AlgorithmEditRepository edits;
    @Autowired AlgorithmReviewRepository reviews;
    @Autowired com.csstudy.backend.service.AuthService auth;
    @Autowired MockMvc app;
    private final StudyNotifier notifier = mock(StudyNotifier.class);
    private FakeNotion notion;
    private AlgorithmStudy study;
    private String problem;

    @BeforeEach
    void setUp() throws Exception {
        solutions.deleteAll();
        problems.deleteAll();
        editors.deleteAll();
        edits.deleteAll();
        reviews.deleteAll();
        notion = new FakeNotion();
        switchMode("solutions");
        problem = notion.problem("빙산", "week2");
    }

    private void switchMode(String solutionDb) {
        if (study != null) study.stop();
        study = new AlgorithmStudy(new NotionClient(notion.url(), "key", Duration.ZERO), problems, solutions, notifier, "problems", solutionDb, "edit-code-1", notionClock());
    }

    private Clock notionClock() {
        return new Clock() {
            @Override public ZoneId getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(ZoneId zone) { return this; }
            @Override public Instant instant() { return notion.now; }
        };
    }

    @AfterEach
    void close() { study.stop(); notion.close(); }

    private String page(String member, String code) {
        return notion.solution(problem, member, notion.block("heading_3", "코드"), notion.block("code", code), notion.block("heading_3", "회고"), notion.block("paragraph", ""));
    }
    private AlgorithmStudy.Solution of(String member) {
        return study.detail(problem).solutions().stream().filter(s -> s.member().equals(member)).findFirst().orElseThrow();
    }
    private AlgorithmStudy.Edit edit(String member, String code, String retro) {
        AlgorithmStudy.Solution now = of(member);
        return new AlgorithmStudy.Edit(member, now.codes().isEmpty() ? null : now.codes().get(0).id(), code, "java", retro, now.base());
    }

    private void importLocal(String member, String code) {
        study.importAll(List.of(new AlgorithmStudy.Import(problem, member, "",
                List.of(new SolutionBody.Code("", "java", code, "")), "", null, null, null)));
    }

    @Test
    void 외부_풀이_DB가_설정되어도_빈_칸을_채우고_기존_풀이는_보존한다() {
        page("가", "web original");
        study.sync();
        var incoming = List.of(
                new AlgorithmStudy.Import(problem, "가", "", List.of(new SolutionBody.Code("", "java", "remote other", "")), "other", null, null, null),
                new AlgorithmStudy.Import(problem, "나", "", List.of(new SolutionBody.Code("", "java", "remote code", "")), "remote notes", null, null, null));
        assertThat(study.importAll(incoming)).isEqualTo(1);
        assertThat(study.importAll(incoming)).isZero();
        assertThat(of("가").codes().get(0).text()).isEqualTo("web original");
        assertThat(of("나").codes().get(0).text()).isEqualTo("remote code");
        assertThat(of("나").retro()).isEqualTo("remote notes");
        assertThat(study.overview().problems().get(0).solved()).containsExactly("가", "나");
    }

    @Test
    void 열두_주차에_코드를_저장한_참가자의_시작_주차를_바로잡는다() {
        problem = notion.problem("탑", "week12");
        study.starts(java.util.Map.of("가", 13, "나", 13, "다", 8));
        page("가", "saved");
        notion.solution(problem, "나", notion.block("heading_3", "회고"), notion.block("paragraph", "reflection"));
        page("다", "original");
        study.sync();

        assertThat(study.overview().starts()).containsEntry("가", 12).containsEntry("나", 13).containsEntry("다", 8);
        assertThat(of("가").codes().get(0).text()).isEqualTo("saved");
        assertThat(of("나").retro()).isEqualTo("reflection");
    }

    @Test
    void 주차별_참가자는_풀이가_없어도_보이고_코드만_풀이로_센다() {
        study.starts(java.util.Map.of("가", 1, "나", 2, "다", 3));
        page("가", "saved");
        notion.solution(problem, "나", notion.block("heading_3", "회고"), notion.block("paragraph", "reflection"));
        study.sync();

        var overview = study.overview();
        assertThat(overview.members()).containsExactly("가", "나", "다");
        assertThat(overview.starts()).containsEntry("다", 3);
        assertThat(overview.problems().get(0).solved()).containsExactly("가");
        assertThat(of("가").codes().get(0).text()).isEqualTo("saved");
        assertThat(of("나").retro()).isEqualTo("reflection");
    }

    @Test
    void 풀이_DB가_404면_연결된_풀이만_빈_칸에_가져온다() {
        page("가", "original");
        study.sync();
        study.save(problem, edit("가", "web code", "web reflection"));
        String remoteExisting = page("가", "incoming");
        String remoteNew = page("나", "new code");
        String other = notion.problem("다른 문제", "week2");
        String wrongProblem = notion.solution(other, "다", notion.block("code", "wrong"));
        notion.link(problem, "inaccessible", wrongProblem, remoteExisting, remoteNew);
        notion.solutionsHidden = true;
        notion.now = notion.now.plusSeconds(3601);

        study.sync();

        assertThat(of("가").codes().get(0).text()).isEqualTo("web code");
        assertThat(of("가").retro()).isEqualTo("web reflection");
        assertThat(of("나").codes().get(0).text()).isEqualTo("new code");
        assertThat(study.overview().problems()).filteredOn(p -> p.id().equals(problem))
                .singleElement().satisfies(p -> assertThat(p.solved()).containsExactlyInAnyOrder("가", "나"));
        assertThat(notion.calls).doesNotContain("GET /v1/blocks/" + wrongProblem + "/children");
    }

    @Test
    void 노션에서_가져올_때도_기존_풀이와_리뷰가_가리키는_코드_번호를_유지한다() {
        switchMode("");
        study.sync();
        importLocal("가", "original");
        importLocal("나", "local only");
        String id = solutions.findByProblemId(problem).stream().filter(s -> s.getMember().equals("가")).findFirst().orElseThrow().getId();
        String codeId = of("가").codes().get(0).id();
        String remote = page("가", "original");

        switchMode("solutions");
        study.sync();
        assertThat(solutions.findById(id).orElseThrow().getNotionPage()).isEqualTo(remote);
        assertThat(of("나").codes().get(0).text()).isEqualTo("local only");

        notion.now = notion.now.plusSeconds(300);
        notion.children.get(remote).set(1, code(remote, "original with Notion edit"));
        notion.edit(remote);
        study.sync();
        assertThat(of("가").codes().get(0).id()).isEqualTo(codeId);
        assertThat(of("가").codes().get(0).text()).isEqualTo("original with Notion edit");

        study.save(problem, edit("가", "updated from site", "site reflection"));
        study.sync();
        assertThat(notion.shape(remote)).contains("code:original with Notion edit").doesNotContain("paragraph:site reflection");
        assertThat(of("가").codes().get(0).id()).isEqualTo(codeId);
        assertThat(solutions.findByProblemId(problem)).hasSize(2);
    }

    @Test
    void 다른_상태로_연결하면_양쪽_내용을_보존한다() {
        switchMode("");
        study.sync();
        importLocal("가", "imported");
        study.save(problem, edit("가", "site draft", null));
        String remote = page("가", "different Notion draft");

        switchMode("solutions");
        study.sync();
        assertThat(of("가").codes().get(0).text()).isEqualTo("site draft");
        study.save(problem, edit("가", "site edit", null));
        study.sync();
        assertThat(of("가").syncState()).isEqualTo("local");
        assertThat(of("가").codes().get(0).text()).isEqualTo("site edit");
        assertThat(notion.shape(remote)).contains("code:different Notion draft");
        assertThat(solutions.findByProblemId(problem)).hasSize(1);
    }

    @Test
    void 사이트에서_새로_저장해도_노션_페이지를_만들지_않는다() {
        switchMode("");
        study.sync();
        importLocal("가", "old draft");
        String codeId = of("가").codes().get(0).id();
        switchMode("solutions");
        study.sync();
        assertThat(notion.solutions).isEmpty();

        study.save(problem, edit("가", "first site edit", null));
        study.sync();
        study.save(problem, edit("가", "second site edit", "new reflection"));
        study.sync();
        assertThat(notion.solutions).isEmpty();
        assertThat(of("가").retro()).isEqualTo("new reflection");
        assertThat(of("가").codes().get(0).id()).isEqualTo(codeId);
        assertThat(solutions.findByProblemId(problem)).hasSize(1);
    }

    @Test
    void 담당자_속성이_없는_예전_노션_풀이는_이름으로_찾아_중복_생성을_막는다() {
        switchMode("");
        study.sync();
        importLocal("가", "old draft");

        switchMode("solutions");
        study.sync();
        String remote = page("가", "old draft");
        ((com.fasterxml.jackson.databind.node.ObjectNode) notion.solutions.get(remote).path("properties")).remove("담당자");

        study.save(problem, edit("가", "updated", null));
        study.sync();
        assertThat(notion.solutions).hasSize(1);
        assertThat(notion.shape(remote)).contains("code:old draft").doesNotContain("code:updated");
    }

    @Test
    void 코드_칸에_코드가_있어야_푼_것이고_전략과_회고의_코드는_세지_않는다() {
        notion.solution(problem, "가", notion.block("heading_3", "✅\n\n전략"), notion.block("code", "// 생각"), notion.block("heading_3", "코드"), notion.block("code", " \n"),
                notion.block("heading_3", "회고"), notion.block("code", "int x;"));
        notion.solution(problem, "나", notion.block("heading_3", "코드"), notion.block("toggle", "다른 풀이", notion.block("code", "int y;")));
        notion.solution(problem, "다", notion.block("code", "제목 없이 붙인 코드"));
        study.sync();
        var row = study.overview().problems().get(0);
        assertThat(row.solved()).containsExactly("나", "다");
        assertThat(row.written()).containsExactly("가", "나", "다");
        assertThat(of("가").strategy()).contains("// 생각");
        assertThat(of("가").retro()).isEqualTo("```javascript\nint x;\n```");
        assertThat(of("나").codes().get(0).label()).isEqualTo("다른 풀이");
    }

    @Test
    void 노션에서_고치면_바뀐_페이지만_다시_읽고_처음_풀었을_때_한_번_알린다() {
        String page = page("가", ""), other = page("나", "done");
        page("다", "");
        notion.now = notion.now.plus(Duration.ofHours(2));
        study.sync();
        verifyNoInteractions(notifier); // 처음 옮길 때는 조용히
        notion.now = notion.now.plusSeconds(300);
        long before = study.version();
        notion.calls.clear();
        study.sync();
        assertThat(study.version()).isEqualTo(before);
        assertThat(notion.calls).noneMatch(c -> c.contains("/blocks/"));

        notion.children.get(page).set(1, code(page, "class Main {}"));
        notion.edit(page);
        notion.calls.clear();
        study.sync();
        assertThat(study.version()).isGreaterThan(before);
        assertThat(notion.calls).noneMatch(c -> c.contains(other));
        assertThat(study.overview().problems().get(0).solved()).containsExactly("가", "나");
        verify(notifier).solved("가", "빙산", 2, 3);

        // 같은 분 안에 또 고쳐도 가져온다. 알림은 다시 보내지 않는다
        notion.children.get(page).set(1, code(page, ""));
        study.sync();
        assertThat(of("가").solved()).isFalse();
        notion.children.get(page).set(1, code(page, "again"));
        study.sync();
        assertThat(of("가").solved()).isTrue();
        verifyNoMoreInteractions(notifier);
    }

    private com.fasterxml.jackson.databind.node.ObjectNode code(String page, String text) {
        var block = notion.block("code", text);
        return block.put("id", notion.children.get(page).get(1).get("id").asText()).put("has_children", false);
    }

    @Test
    void 웹에서_올린_코드와_회고가_웹에만_저장된다() {
        String page = page("가", "");
        page("나", "");
        study.sync();
        String code = "a".repeat(1999) + "😀" + "b".repeat(2500);
        var saved = study.save(problem, edit("가", code, "- 첫 줄\n둘째 줄\n- [x] 끝"));
        study.sync();
        assertThat(notion.shape(page)).doesNotContain("code:" + code, "paragraph:둘째 줄");
        assertThat(saved.solutions().get(0).codes().get(0).language()).isEqualTo("java");
        assertThat(saved.solutions().get(0).retro()).isEqualTo("- 첫 줄\n둘째 줄\n- [x] 끝");
        verify(notifier).solved("가", "빙산", 1, 2);

        verifyNoMoreInteractions(notifier);
    }

    @Test
    void 노션에서_먼저_바뀌었으면_덮어쓰지_않는다() {
        String page = page("가", "old");
        study.sync();
        var mine = edit("가", "from web", null);
        notion.children.get(page).set(1, code(page, "from notion"));
        study.save(problem, mine);
        study.sync();
        assertThat(of("가").syncState()).isEqualTo("local");
        assertThat(of("가").codes().get(0).text()).isEqualTo("from web");
        assertThat(notion.shape(page)).contains("code:from notion");
    }

    @Test
    void 다시_만들_수_없는_회고는_웹에서_고치지_못하고_코드만_고친다() {
        String page = notion.solution(problem, "가", notion.block("heading_3", "코드"), notion.block("code", "old"), notion.block("heading_3", "회고"), notion.block("image", ""));
        study.sync();
        assertThat(of("가").retroEditable()).isFalse();
        assertThatThrownBy(() -> study.save(problem, edit("가", "new", "지움"))).isInstanceOf(CookieException.class);
        study.save(problem, edit("가", "new", null));
        study.sync();
        assertThat(notion.shape(page)).containsExactly("heading_3:코드", "code:old", "heading_3:회고", "image:");
    }

    @Test
    void 처음_옮기다_끊겨도_예전_풀이를_알리지_않고_이어서_옮긴다() {
        for (String member : List.of("가", "나", "다")) page(member, "old");
        notion.now = notion.now.plus(Duration.ofHours(2));
        notion.failAfter = 4;
        assertThatThrownBy(study::sync).isInstanceOf(NotionClient.NotionException.class);
        assertThat(solutions.count()).isBetween(1L, 2L);
        notion.failAfter = 0;
        study.sync();
        assertThat(solutions.count()).isEqualTo(3);
        verifyNoInteractions(notifier);
    }

    @Test
    void 읽은_뒤_같은_분에_또_고친_것은_한참_뒤에라도_가져온다() {
        String page = page("가", "one");
        study.sync();
        notion.children.get(page).set(1, code(page, "two"));
        notion.now = notion.now.plus(Duration.ofHours(1)); // 그사이 서버가 멈춰 있었다
        study.sync();
        assertThat(of("가").codes().get(0).text()).isEqualTo("two");
    }

    @Test
    void 링크나_굵은_글씨가_있는_회고와_접는_제목은_보여_주기만_한다() {
        var linked = notion.block("paragraph", "참고");
        ((com.fasterxml.jackson.databind.node.ObjectNode) linked.at("/paragraph/rich_text/0")).put("type", "text").put("href", "https://example.test/a").putObject("annotations").put("bold", true).put("color", "default");
        notion.solution(problem, "가", notion.block("heading_3", "코드"), notion.block("code", "x"), notion.block("heading_3", "회고"), linked);
        notion.solution(problem, "나", notion.block("heading_3", "코드"), notion.block("code", "x"), notion.block("heading_3", "회고", notion.block("paragraph", "접은 글")));
        study.sync();
        assertThat(of("가").retro()).isEqualTo("[**참고**](https://example.test/a)");
        assertThat(of("가").retroEditable()).isFalse();
        assertThat(of("나").retro()).isEqualTo("접은 글");
        assertThat(of("나").retroEditable()).isFalse();
    }

    @Test
    void 한_사람의_페이지가_두_장이어도_한_번만_알리고_문제를_늦게_연결하면_그때_알린다() {
        page("가", "x");
        page("가", "y");
        String late = page("나", "z");
        var relation = (com.fasterxml.jackson.databind.node.ArrayNode) notion.solutions.get(late).at("/properties/문제/relation");
        relation.removeAll();
        study.sync();
        verify(notifier).solved("가", "빙산", 1, 1);
        verifyNoMoreInteractions(notifier);
        relation.addObject().put("id", problem);
        notion.now = notion.now.plusSeconds(60);
        notion.edit(late);
        study.sync();
        verify(notifier).solved("나", "빙산", 2, 2);
    }

    @Test
    void 익명_풀이는_코드_없이_저장되고_보호된_작업에는_권한을_확인한다() {
        page("가", "a");
        study.sync();
        StudyEditors service = new StudyEditors(study, editors, edits);
        assertThat(service.allowed(7L)).isFalse();
        assertThatThrownBy(() -> service.require(7L, null, "192.0.2.1")).isInstanceOf(CookieException.class);
        assertThat(edits.count()).isZero();
        service.save(null, problem, edit("가", "b", "느낀 점"));
        service.require(7L, "edit-code-1", "192.0.2.1");
        assertThat(service.allowed(7L)).isTrue();
        assertThat(service.allowed(8L)).isFalse();
        assertThat(service.allowed(null)).isFalse();
        service.save(7L, problem, edit("가", "c", "느낀 점"));
        assertThat(edits.findByProblemIdOrderByIdAsc(problem)).extracting(AlgorithmEdit::getUserId, AlgorithmEdit::getMember, AlgorithmEdit::getCode, AlgorithmEdit::getRetro)
                .as("덮어쓰기 전 코드도 남는다").containsExactly(org.assertj.core.groups.Tuple.tuple(null, "가", "a", ""), org.assertj.core.groups.Tuple.tuple(null, "가", "b", "느낀 점"), org.assertj.core.groups.Tuple.tuple(7L, "가", "c", "느낀 점"));
        // 편집 코드를 바꾸면 다시 물어본다
        AlgorithmEditor old = editors.findById(7L).orElseThrow();
        old.setCodeMark("0".repeat(64));
        editors.save(old);
        assertThat(service.allowed(7L)).isFalse();
    }

    @Test
    void 편집_코드를_여러_번_틀린_곳만_하루_동안_막고_모두_합쳐_많이_틀리면_다_막는다() {
        for (int i = 0; i < 20; i++) assertThatThrownBy(() -> study.requireEditor("0000", "192.0.2.1")).isInstanceOfSatisfying(CookieException.class,
                e -> assertThat(e.getErrorCode()).isEqualTo(CookieErrorCode.ALGORITHM_EDIT_CODE_WRONG));
        assertThatThrownBy(() -> study.requireEditor("edit-code-1", "192.0.2.1")).isInstanceOfSatisfying(CookieException.class,
                e -> assertThat(e.getErrorCode()).isEqualTo(CookieErrorCode.ALGORITHM_EDIT_LOCKED));
        study.requireEditor("edit-code-1", "192.0.2.2");
        for (int i = 0; i < 80; i++) {
            String from = "2001:db8:0:" + i / 20 + ":" + i + ":0:0:1"; // 끝자리만 바꾸면 같은 곳으로 센다
            assertThatThrownBy(() -> study.requireEditor("0000", from)).isInstanceOfSatisfying(CookieException.class,
                    e -> assertThat(e.getErrorCode()).isEqualTo(CookieErrorCode.ALGORITHM_EDIT_CODE_WRONG));
        }
        assertThatThrownBy(() -> study.requireEditor("edit-code-1", "192.0.2.2")).isInstanceOf(CookieException.class);
        notion.now = notion.now.plus(Duration.ofDays(1));
        study.requireEditor("edit-code-1", "192.0.2.1");
    }

    @Test
    void 풀이_페이지가_없는_사람은_새로_만들고_모르는_이름은_막는다() {
        page("가", "x");
        problem = notion.problem("토마토", "week2");
        study.sync();
        study.save(problem, new AlgorithmStudy.Edit("가", null, "new", "java", "좋았다", null));
        assertThat(of("가").codes().get(0).text()).isEqualTo("new");
        assertThat(of("가").retro()).isEqualTo("좋았다");
        assertThatThrownBy(() -> study.save(problem, new AlgorithmStudy.Edit("모르는 사람", null, "x", "java", null, null))).isInstanceOf(CookieException.class);
    }

    @Test
    void 이전_주차_참가자는_명단에_남고_지운_노션_페이지는_목록에서_빠진다() {
        page("이전 참가자", "x");
        String gone = null;
        for (String week : List.of("Week9", "week10")) {
            problem = notion.problem(week, week);
            gone = page("가", "x");
            page("나", "");
        }
        study.sync();
        assertThat(study.overview().members()).containsExactly("가", "나", "이전 참가자");
        notion.solutions.remove(gone);
        notion.now = notion.now.plusSeconds(601);
        study.sync();
        assertThat(study.detail(problem).solutions()).extracting(AlgorithmStudy.Solution::member).containsExactly("나");
        notion.solutions.clear(); // 연결이 풀려 목록이 비어도 저장한 것은 지우지 않는다
        notion.now = notion.now.plusSeconds(601);
        study.sync();
        assertThat(study.detail(problem).solutions()).hasSize(1);
    }

    @Test
    void 예전에_쌓인_전송_대기_풀이를_웹에_보존한다() {
        String page = page("가", "old");
        study.sync();
        study.save(problem, edit("가", "new", "느낀 점"));
        var draft = solutions.findByProblemId(problem).get(0);
        draft.setPendingBase(draft.getBody());
        solutions.save(draft);
        switchMode("solutions");
        study.sync();
        assertThat(notion.shape(page)).contains("code:old").doesNotContain("code:new");
        assertThat(of("가").codes().get(0).text()).isEqualTo("new");
        assertThat(of("가").retro()).isEqualTo("느낀 점");
        assertThat(of("가").syncState()).isEqualTo("local");
    }

    @Test
    void 연결이_없는_동안_여러_번_저장한_풀이는_웹에만_남는다() {
        page("가", "예전 코드");
        String next = notion.problem("새 문제", "week18");
        study.sync();
        study.stop();
        study = new AlgorithmStudy(new NotionClient(notion.url(), "", Duration.ZERO), problems, solutions, notifier, "", "", "", notionClock());
        notion.calls.clear();
        study.save(next, new AlgorithmStudy.Edit("가", null, "one", "java", "첫 회고", null));
        var draft = study.detail(next).solutions().get(0);
        study.save(next, new AlgorithmStudy.Edit("가", draft.codes().get(0).id(), "two", "java", "최종 회고", draft.base()));
        assertThat(study.overview().problems().stream().filter(p -> p.id().equals(next)).findFirst().orElseThrow().solved()).containsExactly("가");
        assertThat(notion.calls).isEmpty();
        switchMode("");
        notion.relatedDb = "solutions";
        study.sync();
        study.sync();
        assertThat(notion.solutions).hasSize(1);
        assertThat(notion.calls).filteredOn("POST /v1/pages"::equals).isEmpty();
        var row = solutions.findByProblemId(next).get(0);
        assertThat(row.getPendingBase()).isNull();
        assertThat(row.getNotionPage()).isNull();
        assertThat(study.detail(next).solutions().get(0).retro()).isEqualTo("최종 회고");
    }

    @Test
    void 같은_코드에_AI_리뷰를_함께_부탁해도_한_번만_묻는다() throws Exception {
        page("가", "x");
        study.sync();
        var started = new java.util.concurrent.CountDownLatch(1);
        var finish = new java.util.concurrent.CountDownLatch(1);
        StudyReviewer reviewer = mock(StudyReviewer.class);
        when(reviewer.configured()).thenReturn(true);
        when(reviewer.review(any(), any(), any())).thenAnswer(call -> { started.countDown(); finish.await(10, java.util.concurrent.TimeUnit.SECONDS); return "총평"; });
        StudyReviews service = new StudyReviews(study, new StudyEditors(study, editors, edits), reviews, reviewer);
        var ask = new StudyReviews.Draft("가", of("가").codes().get(0).id(), null, null, null);
        var first = java.util.concurrent.CompletableFuture.runAsync(() -> service.ask(null, "edit-code-1", "192.0.2.1", problem, ask));
        try {
            assertThat(started.await(10, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(() -> service.ask(null, "edit-code-1", "192.0.2.1", problem, ask)).isInstanceOfSatisfying(CookieException.class,
                    e -> assertThat(e.getErrorCode()).isEqualTo(CookieErrorCode.TOO_MANY_REQUESTS));
        } finally {
            finish.countDown();
        }
        first.get(10, java.util.concurrent.TimeUnit.SECONDS);
        assertThat(service.ask(null, "edit-code-1", "192.0.2.1", problem, ask)).hasSize(1);
        verify(reviewer, times(1)).review(any(), any(), any());
    }

    @Test
    void 노션이_404여도_웹에서_저장하고_다시_열_수_있다() {
        String page = page("가", "x");
        notion.failNext = 429;
        study.sync();
        var mine = edit("가", "y", "회고");
        notion.failNext = 404;
        study.save(problem, mine);
        assertThatThrownBy(study::sync).isInstanceOfSatisfying(NotionClient.NotionException.class,
                e -> assertThat(e.description()).contains("문제은행 DB", "404"));
        switchMode("solutions");
        assertThat(of("가").syncState()).isEqualTo("local");
        assertThat(of("가").retro()).isEqualTo("회고");
        study.sync();
        assertThat(notion.shape(page)).contains("code:x").doesNotContain("code:y", "paragraph:회고");
    }

    @Test
    void 줄을_골라_리뷰를_달고_로그인하고_쓴_리뷰는_쓴_계정만_지운다() {
        page("가", "a\n  b");
        page("나", "c");
        study.sync();
        StudyReviews service = new StudyReviews(study, new StudyEditors(study, editors, edits), reviews, mock(StudyReviewer.class));
        String code = of("가").codes().get(0).id();
        assertThatThrownBy(() -> service.add(null, "wrong", "192.0.2.1", problem, new StudyReviews.Draft("가", code, null, "나", "좋아요"))).isInstanceOf(CookieException.class);
        assertThatThrownBy(() -> service.add(null, "edit-code-1", "192.0.2.1", problem, new StudyReviews.Draft("가", code, 3, "나", "없는 줄"))).isInstanceOf(CookieException.class);
        assertThatThrownBy(() -> service.add(null, "edit-code-1", "192.0.2.1", problem, new StudyReviews.Draft("가", code, null, "모르는 사람", "x"))).isInstanceOf(CookieException.class);
        assertThatThrownBy(() -> service.add(null, "edit-code-1", "192.0.2.1", problem, new StudyReviews.Draft("나", code, null, "나", "남의 코드 번호"))).isInstanceOf(CookieException.class);
        assertThat(reviews.count()).isZero();
        long before = study.version();
        StudyReviews.View made = service.add(7L, "edit-code-1", "192.0.2.1", problem, new StudyReviews.Draft("가", code, 2, "나", " 이름을 바꿔요 ")).get(0);
        assertThat(made).extracting(StudyReviews.View::line, StudyReviews.View::quote, StudyReviews.View::author, StudyReviews.View::body, StudyReviews.View::ai, StudyReviews.View::removable)
                .containsExactly(2, "b", "나", "이름을 바꿔요", false, true);
        assertThat(study.version()).isGreaterThan(before);
        assertThat(service.counts()).containsEntry(problem, 1L);
        assertThat(service.list(8L, problem).get(0).removable()).isFalse();
        assertThatThrownBy(() -> service.remove(null, "edit-code-1", "192.0.2.1", problem, made.id())).isInstanceOf(CookieException.class);
        assertThat(service.remove(7L, null, "192.0.2.1", problem, made.id())).isEmpty();
    }

    @Test
    void 풀이_DB를_비우면_풀이는_여기에만_저장하고_떠_둔_풀이는_빈_칸에만_넣는다() {
        study.stop();
        study = new AlgorithmStudy(new NotionClient(notion.url(), "key", Duration.ZERO), problems, solutions, notifier, "problems", "", "edit-code-1",
                Clock.fixed(notion.now, ZoneOffset.UTC));
        study.sync();
        var old = new AlgorithmStudy.Import(problem, "가", "전략", List.of(new SolutionBody.Code("x", "java", "class A {}", "")), "회고", null, "30분", null);
        var blank = new AlgorithmStudy.Import(problem, "나", "", List.of(), "", null, null, null);
        var gone = new AlgorithmStudy.Import("없는 문제", "가", "", List.of(), "", null, null, null);
        assertThat(study.importAll(List.of(old, blank, gone))).isEqualTo(2);
        assertThat(study.importAll(List.of(old))).isZero();
        verifyNoInteractions(notifier);
        assertThat(study.overview().members()).containsExactly("가", "나");
        notion.calls.clear();

        study.save(problem, edit("가", "class B {}", "고친 회고"));
        assertThat(of("가").codes()).extracting(SolutionBody.Code::text).containsExactly("class B {}");
        assertThat(of("가").strategy()).isEqualTo("전략");
        assertThat(of("가").retro()).isEqualTo("고친 회고");
        var stale = edit("나", "int x;", null);
        study.save(problem, stale);
        verify(notifier).solved("나", "빙산", 2, 2);
        assertThatThrownBy(() -> study.save(problem, stale)).isInstanceOf(CookieException.class);
        assertThatThrownBy(() -> study.save(problem, new AlgorithmStudy.Edit("다", null, "x", "java", null, null))).isInstanceOf(CookieException.class);
        assertThat(notion.calls).isEmpty();

        study.sync();
        assertThat(study.overview().problems().get(0).solved()).containsExactly("가", "나");
        String next = notion.problem("새 문제", "week3");
        study.sync();
        study.save(next, new AlgorithmStudy.Edit("가", null, "print(1)", "python", "", null));
        assertThat(study.detail(next).solutions()).extracting(AlgorithmStudy.Solution::member).containsExactly("가");
        verify(notifier).solved("가", "새 문제", 1, 2);
    }

    @Test
    void 한_장을_옮기지_못해도_나머지는_옮기고_막힌_까닭을_알려_준다() {
        String broken = page("가", "a");
        page("나", "b");
        notion.solutions.get(broken).put("created_time", "이상한 값");
        study.sync();
        assertThat(study.detail(problem).solutions()).extracting(AlgorithmStudy.Solution::member).containsExactly("나");
        assertThat(study.version()).isPositive();
    }

    @Test
    void AI_리뷰는_이름을_보내지_않고_같은_코드는_다시_묻지_않는다() throws Exception {
        page("가나다", "one\ntwo");
        study.sync();
        var seen = new java.util.concurrent.CopyOnWriteArrayList<String>();
        var gemini = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        gemini.createContext("/", exchange -> {
            seen.add(new String(exchange.getRequestBody().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
            var answer = notion.json.createObjectNode();
            var candidate = answer.putArray("candidates").addObject().put("finishReason", seen.size() == 3 ? "MAX_TOKENS" : "STOP");
            candidate.putObject("content").putArray("parts").addObject().put("text", "{\"summary\":\"총평\",\"time\":\"O(N)\",\"space\":\"O(1)\",\"good\":[\"짧아요\"],"
                    + "\"improve\":[{\"line\":2,\"text\":\"이름\"},{\"line\":9,\"text\":\"없는 줄\"}]}");
            byte[] body = notion.json.writeValueAsBytes(answer);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        gemini.start();
        try {
            StudyReviewer reviewer = new StudyReviewer("key", java.net.URI.create("http://127.0.0.1:" + gemini.getAddress().getPort() + "/"));
            StudyReviews service = new StudyReviews(study, new StudyEditors(study, editors, edits), reviews, reviewer);
            var ask = new StudyReviews.Draft("가나다", of("가나다").codes().get(0).id(), null, null, null);
            assertThatThrownBy(() -> service.ask(null, null, "192.0.2.1", problem, ask)).isInstanceOf(CookieException.class);
            StudyReviews.View made = service.ask(null, "edit-code-1", "192.0.2.1", problem, ask).get(0);
            assertThat(made.ai()).isTrue();
            assertThat(made.stale()).isFalse();
            assertThat(made.body()).contains("총평", "시간 복잡도: O(N)", "**2번째 줄** 이름", "- 없는 줄").doesNotContain("9번째");
            service.ask(null, "edit-code-1", "192.0.2.1", problem, ask);
            assertThat(seen).hasSize(1);
            assertThat(seen.get(0)).contains("1: one").doesNotContain("가나다");
            study.save(problem, edit("가나다", "three", ""));
            assertThat(service.list(null, problem).get(0).stale()).isTrue();
            assertThat(service.ask(null, "edit-code-1", "192.0.2.1", problem, ask)).hasSize(1).allMatch(r -> !r.stale());
            study.save(problem, edit("가나다", "four", ""));
            // 답이 끊기면 예전 리뷰를 지우지 않는다
            assertThatThrownBy(() -> service.ask(null, "edit-code-1", "192.0.2.1", problem, ask)).isInstanceOfSatisfying(CookieException.class,
                    e -> assertThat(e.getErrorCode()).isEqualTo(CookieErrorCode.BAD_GATEWAY));
            assertThat(reviews.count()).isEqualTo(1);
        } finally {
            gemini.stop(0);
        }
    }

    @Test
    void 풀이는_편집_코드_없이_쓰고_서버_설정이_없으면_꺼져_있다() throws Exception {
        String page = page("가", "");
        study.sync();
        assertThatThrownBy(() -> study.requireEditor("wrong", "192.0.2.1")).isInstanceOfSatisfying(CookieException.class,
                e -> assertThat(e.getErrorCode()).isEqualTo(CookieErrorCode.ALGORITHM_EDIT_CODE_WRONG));
        assertThatThrownBy(() -> study.requireEditor(null, "192.0.2.1")).isInstanceOf(CookieException.class);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new AlgorithmStudyController(study, new StudyEditors(study, editors, edits), mock(StudyReviews.class), auth,
                new com.csstudy.backend.security.ClientAddress(false), mock(com.csstudy.backend.service.RoleService.class))).build();
        var edit = edit("가", "web", "");
        mvc.perform(put("/api/v1/algorithm/problems/" + problem).contentType(MediaType.APPLICATION_JSON)
                .content(notion.json.writeValueAsString(edit))).andExpect(status().isOk()).andExpect(jsonPath("$.solutions[0].codes[0].text").value("web"));
        mvc.perform(get("/api/v1/algorithm")).andExpect(jsonPath("$.problems[0].solved[0]").value("가")).andExpect(jsonPath("$.editable").value(true))
                .andExpect(jsonPath("$.solutionEditable").value(true));
        study.sync();
        assertThat(notion.shape(page)).doesNotContain("code:web");

        app.perform(get("/api/v1/algorithm")).andExpect(status().isOk());
        solutions.deleteAll();
        problems.deleteAll();
        app.perform(get("/api/v1/algorithm")).andExpect(status().isServiceUnavailable());
        app.perform(put("/api/v1/algorithm/problems/x").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isServiceUnavailable());
    }
}

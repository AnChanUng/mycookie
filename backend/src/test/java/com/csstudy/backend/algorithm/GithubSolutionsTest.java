package com.csstudy.backend.algorithm;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.*;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("test")
class GithubSolutionsTest {

    @Autowired AlgorithmProblemRepository problems;
    @Autowired AlgorithmSolutionRepository solutions;
    @Autowired AlgorithmGithubStateRepository states;
    private final StudyNotifier notifier = mock(StudyNotifier.class);
    private final Map<String, String> files = new LinkedHashMap<>();
    private final List<String> oldPaths = new ArrayList<>();
    private final Set<String> plainCommits = new HashSet<>();
    private final List<String> changed = new ArrayList<>(), calls = new CopyOnWriteArrayList<>();
    private String head = "c1";
    private boolean rewritten;
    private FakeNotion notion;
    private HttpServer github;
    private AlgorithmStudy study;
    private GithubSolutions service;

    @BeforeEach
    void setUp() throws Exception {
        solutions.deleteAll();
        problems.deleteAll();
        states.deleteAll();
        notion = new FakeNotion();
        Clock clock = new Clock() {
            @Override public ZoneId getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(ZoneId zone) { return this; }
            @Override public Instant instant() { return notion.now; }
        };
        study = new AlgorithmStudy(new NotionClient(notion.url(), "key", Duration.ZERO), problems, solutions, notifier, "problems", "solutions", "", clock);
        github = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        github.createContext("/", http -> {
            String path = http.getRequestURI().getPath();
            calls.add(path);
            int status = 200;
            String body;
            ObjectNode out = notion.json.createObjectNode();
            if (path.endsWith("/commits") && http.getRequestURI().getQuery().contains("until=")) {
                body = oldPaths.isEmpty() ? "[]" : "[{\"sha\":\"before-start\"}]";
            } else if (path.endsWith("/commits") && http.getRequestURI().getQuery().contains("since=")) {
                String file = Arrays.stream(http.getRequestURI().getQuery().split("&"))
                        .filter(part -> part.startsWith("path=")).map(part -> part.substring(5)).findFirst().orElse("");
                String message = plainCommits.contains(file) ? "파일 정리" : "[Gold] Title: 탑, Time: 420 ms, Memory: 61332 KB -BaekjoonHub";
                ArrayNode commits = notion.json.createArrayNode();
                commits.addObject().put("sha", head).putObject("commit").put("message", message)
                        .putObject("committer").put("date", "2026-12-31T15:00:00Z");
                body = commits.toString();
            } else if (path.endsWith("/commits")) {
                http.getResponseHeaders().add("ETag", "\"" + head + "\"");
                if (("\"" + head + "\"").equals(http.getRequestHeaders().getFirst("If-None-Match"))) status = 304;
                body = "[{\"sha\":\"" + head + "\"}]";
            } else if (path.contains("/git/trees/")) {
                ArrayNode tree = out.putArray("tree");
                (path.endsWith("/before-start") ? oldPaths : files.keySet())
                        .forEach(f -> tree.addObject().put("path", f).put("type", "blob"));
                body = out.toString();
            } else if (path.contains("/compare/")) {
                if (rewritten) status = 404;
                ArrayNode list = out.put("status", "ahead").putArray("files");
                changed.forEach(f -> list.addObject().put("filename", f).put("status", "added"));
                body = out.toString();
            } else body = files.getOrDefault(path.split("/", 5)[4], "");
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            http.sendResponseHeaders(status, status == 304 ? -1 : bytes.length);
            if (status != 304) http.getResponseBody().write(bytes);
            http.close();
        });
        github.start();
        String url = "http://127.0.0.1:" + github.getAddress().getPort();
        service = new GithubSolutions(study, problems, states, () -> true, " 가 = o/r , 잘못, 나=../x/y", "", url, url);
    }

    @AfterEach
    void close() { service.stop(); study.stop(); github.stop(0); notion.close(); }

    private String page(String problem, String member, String code) {
        return notion.solution(problem, member, notion.block("heading_3", "코드"), notion.block("code", code), notion.block("heading_3", "회고"), notion.block("paragraph", ""));
    }

    private void push(String path, String code) { files.put(path, code); changed.clear(); changed.add(path); head += "x"; }

    @Test
    void 예전_문제의_파일_편집은_제외하고_기준일_이후_다시_제출하면_가져온다() throws Exception {
        String old = notion.problem("이전 문제", "week18", "https://acmicpc.net/problem/14719");
        String recent = notion.problem("새 문제", "week18", "https://acmicpc.net/problem/2668");
        page(old, "가", "");
        page(recent, "가", "");
        study.sync();
        oldPaths.add("백준/Gold/14719. 이전 문제/old.py");
        String oldFile = "백준/Gold/14719. 이전 문제/new.java";
        plainCommits.add(oldFile);
        files.put(oldFile, "old code");
        files.put("백준/Gold/2668. 새 문제/new.java", "new code");
        service.syncAll();
        assertThat(study.detail(old).solutions()).allMatch(s -> !s.solved());
        assertThat(study.detail(recent).solutions()).anyMatch(AlgorithmStudy.Solution::solved);

        plainCommits.remove(oldFile);
        push(oldFile, "new submission");
        service.syncAll();
        assertThat(study.detail(old).solutions()).filteredOn(AlgorithmStudy.Solution::solved)
                .singleElement().satisfies(s -> assertThat(s.codes().get(0).text()).isEqualTo("new submission"));
    }

    @Test
    void 처음에는_있던_풀이를_조용히_넣고_그_뒤에는_새로_올린_것만_넣으며_적힌_코드는_덮지_않는다() throws Exception {
        String empty = notion.problem("치킨 배달", "week2", "https://acmicpc.net/problem/15686"), written = notion.problem("토마토", "week2", "https://acmicpc.net/problem/7576");
        String card = notion.problem("홍팀과 백팀", "week2", "https://www.codetree.ai/ko/trails/complete/curated-cards/challenge-red-team-and-white-team/description");
        String mine = page(empty, "가", ""), kept = page(written, "가", "내가 쓴 코드");
        String nfd = Normalizer.normalize("백준/Gold/15686.\u2005치킨\u2005배달/치킨\u2005배달", Normalizer.Form.NFD);
        files.put(nfd + ".py", "print(1)");
        files.put(nfd + ".java", "class A {}");
        files.put("백준/Gold/7576. 토마토/토마토.java", "class B {}");
        files.put("백준/Gold/7576. 토마토/README.md", "글");
        files.put("백준/Gold/1. 다른 문제/x.java", "class C {}");
        files.put("240906/홍팀과 백팀/red-team-and-white-team.py", "old");
        files.put("261117/홍팀과 백팀/red-team-and-white-team.java", "new");

        service.syncAll();
        assertThat(calls).as("노션을 다 읽기 전").isEmpty();
        notion.now = notion.now.plus(Duration.ofHours(2)); // 예전에 쓴 페이지는 알리지 않는다
        study.sync();
        service.syncAll();
        study.sync();
        assertThat(notion.shape(mine)).doesNotContain("code:class A {}");
        assertThat(study.detail(empty).solutions().get(0).codes().get(0).text()).isEqualTo("class A {}");
        assertThat(notion.shape(kept)).contains("code:내가 쓴 코드");
        assertThat(study.detail(card).solutions()).singleElement().satisfies(s -> {
            assertThat(s.member()).isEqualTo("가");
            assertThat(s.codes().get(0).text()).isEqualTo("new");
        });
        verify(notifier, never()).solved(any(), any(), anyInt(), anyInt());

        int before = calls.size();
        service.syncAll();
        assertThat(calls).hasSize(before + 1); // 바뀐 것이 없으면 한 번만 묻는다

        String next = notion.problem("도넛", "week2", "https://school.programmers.co.kr/learn/courses/30/lessons/258711?x=1");
        String wait = page(next, "가", "");
        study.sync();
        service.syncAll();
        push("프로그래머스/2/258711.\u2005도넛/도넛.sql", "select 1");
        service.syncAll();
        study.sync();
        assertThat(notion.shape(wait)).doesNotContain("code:select 1");
        assertThat(study.detail(next).solutions().get(0).codes().get(0).text()).isEqualTo("select 1");
        verify(notifier).solved(eq("가"), eq("도넛"), anyInt(), anyInt());
    }

    @Test
    void 코드가_먼저_올라온_문제도_나중에_노션에_생기면_넣고_기록이_다시_쓰여도_이어_간다() throws Exception {
        String first = notion.problem("빙산", "week2", "https://acmicpc.net/problem/2573");
        page(first, "가", "x");
        study.sync();
        service.syncAll();
        push("SWEA/D4/1249. 보급로/보급로.cc", "int main(){}");
        service.syncAll();
        String lateProblem = notion.problem("SWEA_1249_보급로", "week2", "https://swexpertacademy.com/x"), late = page(lateProblem, "가", "");
        study.sync();
        service.syncAll();
        study.sync();
        assertThat(notion.shape(late)).doesNotContain("code:int main(){}");
        assertThat(study.detail(lateProblem).solutions().get(0).codes().get(0).text()).isEqualTo("int main(){}");

        String otherProblem = notion.problem("백준_2458_키 순서", "week2", "https://swexpertacademy.com/y"), other = page(otherProblem, "가", "");
        study.sync();
        service.syncAll();
        rewritten = true;
        push("백준/Gold/2458. 키 순서/키 순서.java", "class K {}");
        service.syncAll();
        study.sync();
        assertThat(notion.shape(other)).doesNotContain("code:class K {}");
        assertThat(study.detail(otherProblem).solutions().get(0).codes().get(0).text()).isEqualTo("class K {}");
    }

    @Test
    void 풀이를_웹에만_저장할_때는_스터디원이_된_뒤에_넣는다() throws Exception {
        String chicken = notion.problem("치킨", "week2", "https://acmicpc.net/problem/15686"), other = notion.problem("토마토", "week2", "https://acmicpc.net/problem/7576");
        study.stop();
        study = new AlgorithmStudy(new NotionClient(notion.url(), "key", Duration.ZERO), problems, solutions, notifier, "problems", "", "", Clock.fixed(notion.now, ZoneOffset.UTC));
        String url = "http://127.0.0.1:" + github.getAddress().getPort();
        service = new GithubSolutions(study, problems, states, () -> true, "가=o/r", "", url, url);
        files.put("백준/Gold/15686. 치킨/치킨.java", "class A {}");
        study.sync();
        service.syncAll();
        assertThat(states.count()).isZero();

        study.importAll(List.of(new AlgorithmStudy.Import(other, "가", "", List.of(new SolutionBody.Code("x", "java", "class Mine {}", "")), "", null, null, null)));
        service.syncAll();
        assertThat(study.detail(chicken).solutions().get(0).codes().get(0).text()).isEqualTo("class A {}");
        verify(notifier, never()).solved(any(), any(), anyInt(), anyInt());
        push("백준/Gold/7576. 토마토/토마토.java", "class B {}");
        service.syncAll();
        assertThat(study.detail(other).solutions().get(0).codes().get(0).text()).isEqualTo("class Mine {}");
    }

    @Test
    void 문제_링크를_바로잡으면_이미_올라온_풀이를_다시_찾는다() throws Exception {
        String problem = notion.problem("치킨", "week2", "https://acmicpc.net/problem/1568"), page = page(problem, "가", "");
        files.put("백준/Gold/15686. 치킨/치킨.java", "class A {}");
        study.sync();
        service.syncAll();
        study.sync();
        assertThat(notion.shape(page)).doesNotContain("code:class A {}");
        ((ObjectNode) notion.problems.get(problem).at("/properties/url")).put("url", "https://acmicpc.net/problem/15686");
        study.sync();
        service.syncAll();
        study.sync();
        assertThat(notion.shape(page)).doesNotContain("code:class A {}");
        assertThat(study.detail(problem).solutions().get(0).codes().get(0).text()).isEqualTo("class A {}");
        int before = calls.size();
        service.syncAll();
        assertThat(calls).hasSize(before + 1);
    }

    @Test
    void 문제_번호만_적힌_예전_기록도_링크를_고치면_다시_찾는다() throws Exception {
        String problem = notion.problem("치킨", "week2", "https://acmicpc.net/problem/1568"), page = page(problem, "가", "");
        files.put("백준/Gold/15686. 치킨/치킨.java", "class A {}");
        study.sync();
        service.syncAll();
        AlgorithmGithubState old = states.findAll().get(0);
        old.setProblems(problem);
        states.save(old);
        service.syncAll();
        ((ObjectNode) notion.problems.get(problem).at("/properties/url")).put("url", "https://acmicpc.net/problem/15686");
        study.sync();
        service.syncAll();
        study.sync();
        assertThat(notion.shape(page)).doesNotContain("code:class A {}");
        assertThat(study.detail(problem).solutions().get(0).codes().get(0).text()).isEqualTo("class A {}");
    }

    @Test
    void 노션_연결이_끊겨도_깃허브_코드는_웹에_저장한다() throws Exception {
        String problem = notion.problem("치킨", "week2", "https://acmicpc.net/problem/15686"), page = page(problem, "가", "");
        files.put("백준/Gold/15686. 치킨/치킨.java", "class A {}");
        study.sync();
        notion.down = true;
        service.syncAll();
        assertThat(states.count()).isOne();
        assertThat(solutions.pendingIds()).isEmpty();
        notion.down = false;
        service.syncAll();
        study.sync();
        assertThat(notion.shape(page)).doesNotContain("code:class A {}");
        assertThat(study.detail(problem).solutions().get(0).codes().get(0).text()).isEqualTo("class A {}");
    }
}

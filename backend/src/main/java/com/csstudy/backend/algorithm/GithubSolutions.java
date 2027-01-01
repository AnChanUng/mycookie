package com.csstudy.backend.algorithm;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * 백준허브, 코드트리가 GitHub 저장소에 올린 풀이를 스터디 문제에 넣는다.
 * 그 사람의 코드가 아직 없는 문제에만 넣고, 이미 적힌 코드는 건드리지 않는다.
 */
@Service
@Slf4j
class GithubSolutions {

    record Source(String member, String repo) {
        String id() { return member + "=" + repo; }
    }

    // 키 없이 부르면 한 시간에 60번까지라, 저장소 두 곳을 봐도 넘지 않는 간격
    private static final int EVERY_SECONDS = 180, REST_SECONDS = 1800;
    // 2027년 1월 1일 00:00 한국 시간 직전
    private static final String BEFORE_START = "2026-12-31T14:59:59Z";
    private static final Instant START = Instant.parse("2026-12-31T15:00:00Z");
    private static final Pattern BAEKJOON_SUBMISSION = Pattern.compile("Time: \\d+ ms, Memory: \\d+ KB -BaekjoonHub");
    private static final Map<String, String> LANGUAGES = Map.ofEntries(Map.entry("java", "java"), Map.entry("kt", "kotlin"), Map.entry("cpp", "c++"),
            Map.entry("cc", "c++"), Map.entry("cxx", "c++"), Map.entry("c", "c"), Map.entry("cs", "c#"), Map.entry("py", "python"),
            Map.entry("js", "javascript"), Map.entry("ts", "typescript"), Map.entry("sql", "sql"));
    // 한 문제를 여러 언어로 풀었으면 앞의 것을 쓴다
    private static final List<String> FIRST = List.of("java", "kotlin", "c++", "c", "python", "javascript", "typescript", "c#", "sql");
    private static final Pattern REPO = Pattern.compile("[\\w.-]+/[\\w.-]+"), FOLDER = Pattern.compile("(\\d+)\\..*"), DATE = Pattern.compile("\\d{6}"),
            BOJ_URL = Pattern.compile("acmicpc\\.net/problem/(\\d+)"), PROGRAMMERS_URL = Pattern.compile("programmers\\.co\\.kr/.*lessons/(\\d+)"),
            CODETREE_URL = Pattern.compile("codetree\\.ai/.*/([\\w-]+)/description"), TITLE_NUMBER = Pattern.compile("(?<!\\d)\\d{4,5}(?!\\d)");

    private final AlgorithmStudy study;
    private final AlgorithmProblemRepository problems;
    private final AlgorithmGithubStateRepository states;
    private final BooleanSupplier filled;
    private final List<Source> sources;
    private final String token, api, raw;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NORMAL).build();
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor(task -> {
        Thread thread = new Thread(task, "algorithm-github");
        thread.setDaemon(true);
        return thread;
    });
    private final Map<String, String> tags = new HashMap<>(), heads = new HashMap<>();
    private final Map<String, Set<String>> oldProblems = new HashMap<>();
    private long restUntil;
    private String lastProblem = "";

    @Autowired
    GithubSolutions(AlgorithmStudy study, AlgorithmProblemRepository problems, AlgorithmGithubStateRepository states, FirstSolutions first,
                    @Value("${app.algorithm.github-sources:}") String sources, @Value("${app.algorithm.github-token:}") String token) {
        this(study, problems, states, first::done, sources.isBlank() ? first.sources() : sources, token, "https://api.github.com", "https://raw.githubusercontent.com");
    }

    GithubSolutions(AlgorithmStudy study, AlgorithmProblemRepository problems, AlgorithmGithubStateRepository states, BooleanSupplier filled,
                    String sources, String token, String api, String raw) {
        this.study = study;
        this.problems = problems;
        this.states = states;
        this.filled = filled;
        this.sources = parse(sources);
        this.token = token.strip();
        this.api = api;
        this.raw = raw;
    }

    static List<Source> parse(String text) {
        List<Source> out = new ArrayList<>();
        for (String part : text.split(",")) {
            String[] pair = part.split("=", 2);
            if (pair.length != 2) continue;
            Source source = new Source(Normalizer.normalize(pair[0].strip(), Normalizer.Form.NFC), pair[1].strip());
            if (!source.member().isEmpty() && REPO.matcher(source.repo()).matches()) out.add(source);
        }
        return out;
    }

    @EventListener(ApplicationReadyEvent.class)
    void start() {
        if (!sources.isEmpty()) worker.scheduleWithFixedDelay(this::tick, 30, EVERY_SECONDS, TimeUnit.SECONDS);
    }

    @PreDestroy
    void stop() { worker.shutdownNow(); }

    private void tick() {
        if (System.currentTimeMillis() < restUntil) return;
        String problem = "";
        for (Source source : sources) {
            try {
                sync(source);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            } catch (IOException | RuntimeException e) {
                problem = e instanceof GithubException g ? "GitHub 응답 " + g.status : e.getClass().getSimpleName();
                if (e instanceof GithubException g && (g.status == 403 || g.status == 429)) {
                    restUntil = System.currentTimeMillis() + REST_SECONDS * 1000L;
                    break;
                }
            }
        }
        if (!problem.isEmpty() && !problem.equals(lastProblem)) log.warn("GitHub 풀이를 가져오지 못했습니다: {}", problem);
        lastProblem = problem;
    }

    void syncAll() throws IOException, InterruptedException { for (Source source : sources) sync(source); }

    /** 새로 올라온 파일은 모든 문제와, 저장소 전체는 새로 생긴 문제하고만 맞춰 본다. 중간에 실패하면 다음에 처음부터 다시 한다 */
    private void sync(Source source) throws IOException, InterruptedException {
        // 노션의 풀이 페이지를 다 읽기 전에는, 이미 있는 페이지를 모르고 새로 만들 수 있다
        if (!study.ready() || !filled.getAsBoolean()) return;
        // 아직 스터디원으로 잡히지 않으면 넣을 수 없으니 기록도 남기지 않고 다음에 다시 본다
        if (!study.overview().members().contains(source.member())) return;
        String head = head(source.repo());
        AlgorithmGithubState state = states.findById(source.id()).orElse(null);
        Map<String, AlgorithmProblem> all = new HashMap<>(), added = new HashMap<>();
        Set<String> known = state == null ? Set.of() : Set.of(state.getProblems().split("\n"));
        List<String> ids = new ArrayList<>();
        // 같은 문제를 두 번 올렸으면 나중 것에 넣는다
        for (AlgorithmProblem p : problems.findAll().stream().sorted(Comparator.comparing(AlgorithmProblem::getCreatedAt)).toList()) {
            String key = key(p);
            if (key == null) continue;
            // 링크를 고쳐 플랫폼 번호가 바뀌면 새 문제로 본다
            String seen = p.getId() + " " + key;
            ids.add(seen);
            all.put(key, p);
            if (!known.contains(seen) && !known.contains(p.getId())) added.put(key, p);
        }
        boolean moved = state == null || !state.getHead().equals(head);
        // 문제 번호만 적힌 예전 기록은 플랫폼 번호까지 적어 둬야 나중에 링크를 고친 것을 알아본다
        if (!moved && added.isEmpty() && known.containsAll(ids)) return;

        List<String> changed = state != null && moved ? changed(source.repo(), state.getHead(), head) : List.of();
        if (changed == null) {
            changed = List.of();
            added = all;
            oldProblems.remove(source.repo());
        }
        put(source, head, changed, all, false);
        // 저장소 전체에서 찾은 것은 예전에 푼 풀이라 새로 풀었다고 알리지 않는다
        if (!added.isEmpty()) put(source, head, tree(source.repo(), head), added, true);

        AlgorithmGithubState next = new AlgorithmGithubState();
        next.setId(source.id());
        next.setHead(head);
        next.setProblems(String.join("\n", ids));
        states.save(next);
    }

    private void put(Source source, String head, List<String> paths, Map<String, AlgorithmProblem> wanted, boolean quiet) throws IOException, InterruptedException {
        Map<String, List<String>> found = new TreeMap<>();
        for (String path : paths) {
            String key = key(path);
            if (key != null && wanted.containsKey(key)) found.computeIfAbsent(key, ignored -> new ArrayList<>()).add(path);
        }
        for (var entry : found.entrySet()) {
            AlgorithmProblem problem = wanted.get(entry.getKey());
            AlgorithmStudy.Solution mine = mine(problem.getId(), source.member());
            if (mine != null && mine.solved()) continue;
            Submission submission;
            if (entry.getKey().startsWith("백준 ")) {
                submission = latestBaekjoonSubmission(source.repo(), head, entry.getValue());
            } else {
                if (beforeStart(source.repo(), head).contains(entry.getKey())) continue;
                submission = new Submission(entry.getValue().stream().min(ORDER).orElseThrow(), head, START);
            }
            if (submission == null) continue;
            String path = submission.path();
            String code = get(raw + "/" + source.repo() + "/" + submission.sha() + "/" + encode(path), null).body().replace("\u0000", "");
            if (code.isBlank()) continue;
            String codeId = mine == null || mine.codes().isEmpty() ? null : mine.codes().get(0).id();
            try {
                // base를 같이 보내서, 그사이 노션에 적었으면 덮어쓰지 않는다
                study.saveFromGithub(problem.getId(), new AlgorithmStudy.Edit(source.member(), codeId, code, language(path), null, mine == null ? null : mine.base()), quiet);
            } catch (CookieException e) {
                // 너무 길거나 스터디원이 아니면 다시 해도 같다. 그 밖에는 다음에 다시 한다
                if (e.getErrorCode() != CookieErrorCode.PAYLOAD_TOO_LARGE && e.getErrorCode() != CookieErrorCode.INVALID_REQUEST) throw e;
            }
        }
    }

    private record Submission(String path, String sha, Instant at) {}

    private Submission latestBaekjoonSubmission(String repo, String head, List<String> paths) throws IOException, InterruptedException {
        Submission latest = null;
        for (String path : paths.stream().sorted(ORDER).distinct().toList()) {
            JsonNode commits = json.readTree(get(api + "/repos/" + repo + "/commits?sha=" + head
                    + "&path=" + encode(path) + "&since=" + START + "&per_page=30", null).body());
            if (!commits.isArray()) throw new IOException("제출 커밋 목록을 읽지 못했습니다");
            for (JsonNode row : commits) {
                JsonNode commit = row.path("commit");
                String message = commit.path("message").asText().lines().findFirst().orElse("");
                String sha = row.path("sha").asText();
                if (sha.isBlank() || !BAEKJOON_SUBMISSION.matcher(message).find()) continue;
                Instant at = Instant.parse(commit.path("committer").path("date").asText());
                if (!at.isBefore(START) && (latest == null || at.isAfter(latest.at()))) latest = new Submission(path, sha, at);
            }
        }
        return latest;
    }

    private Set<String> beforeStart(String repo, String head) throws IOException, InterruptedException {
        Set<String> known = oldProblems.get(repo);
        if (known != null) return known;
        JsonNode commits = json.readTree(get(api + "/repos/" + repo + "/commits?sha=" + head
                + "&until=" + BEFORE_START + "&per_page=1", null).body());
        if (!commits.isArray()) throw new IOException("커밋 목록을 읽지 못했습니다");
        String cutoffHead = commits.path(0).path("sha").asText();
        Set<String> keys = cutoffHead.isEmpty() ? Set.of() : tree(repo, cutoffHead).stream()
                .map(GithubSolutions::key).filter(Objects::nonNull).collect(Collectors.toUnmodifiableSet());
        oldProblems.put(repo, keys);
        return keys;
    }

    private AlgorithmStudy.Solution mine(String problemId, String member) {
        return study.detail(problemId).solutions().stream().filter(s -> s.member().equals(member)).findFirst().orElse(null);
    }

    // 문제와 파일을 "플랫폼 번호"로 맞춘다. 코드트리는 번호 대신 주소의 이름을 쓴다
    static String key(AlgorithmProblem problem) {
        String url = Objects.toString(problem.getUrl(), ""), title = Normalizer.normalize(problem.getTitle(), Normalizer.Form.NFC);
        Matcher boj = BOJ_URL.matcher(url), programmers = PROGRAMMERS_URL.matcher(url), codetree = CODETREE_URL.matcher(url), number = TITLE_NUMBER.matcher(title);
        if (boj.find()) return "백준 " + boj.group(1);
        if (programmers.find()) return "프로그래머스 " + programmers.group(1);
        if (codetree.find()) return "코드트리 " + codetree.group(1).replaceFirst("^(challenge|intro|test)-", "");
        // 백준 문제에 SWEA 링크를 건 것도 있어 제목을 먼저 본다
        if (title.contains("백준") && number.find()) return "백준 " + number.group();
        if ((title.contains("SWEA") || url.contains("swexpertacademy.com")) && number.reset().find()) return "SWEA " + number.group();
        return null;
    }

    static String key(String path) {
        String[] part = Normalizer.normalize(path, Normalizer.Form.NFC).split("/");
        if (language(path) == null) return null;
        Matcher folder = part.length == 4 ? FOLDER.matcher(part[2]) : null;
        if (folder != null && List.of("백준", "프로그래머스", "SWEA").contains(part[0]) && folder.matches()) return part[0] + " " + folder.group(1);
        if (part.length == 3 && DATE.matcher(part[0]).matches()) return "코드트리 " + part[2].substring(0, part[2].lastIndexOf('.')).replaceFirst("^(challenge|intro|test)-", "");
        return null;
    }

    static String language(String path) { return LANGUAGES.get(path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)); }

    // 코드트리는 나중 날짜 폴더, 그다음은 언어 순서
    private static final Comparator<String> ORDER = Comparator.comparing((String p) -> DATE.matcher(p.split("/")[0]).matches() ? p.split("/")[0] : "", Comparator.reverseOrder())
            .thenComparing(p -> FIRST.indexOf(language(p))).thenComparing(Comparator.naturalOrder());

    private String head(String repo) throws IOException, InterruptedException {
        HttpResponse<String> response = get(api + "/repos/" + repo + "/commits?per_page=1", tags.get(repo));
        if (response.statusCode() == 304) return heads.get(repo);
        String head = json.readTree(response.body()).path(0).path("sha").asText();
        if (head.isEmpty()) throw new IOException("커밋이 없습니다");
        heads.put(repo, head);
        response.headers().firstValue("ETag").ifPresent(tag -> tags.put(repo, tag));
        return head;
    }

    /** 바뀐 파일. 기록이 다시 쓰였거나 너무 많이 바뀌어 다 알 수 없으면 null */
    private List<String> changed(String repo, String from, String to) throws IOException, InterruptedException {
        try {
            JsonNode compare = json.readTree(get(api + "/repos/" + repo + "/compare/" + from + "..." + to, null).body()), files = compare.path("files");
            if (!compare.path("status").asText().equals("ahead") || files.size() >= 300) return null;
            return stream(files).filter(f -> !f.path("status").asText().equals("removed")).map(f -> f.path("filename").asText()).toList();
        } catch (GithubException e) {
            if (e.status == 404) return null;
            throw e;
        }
    }

    private List<String> tree(String repo, String sha) throws IOException, InterruptedException {
        return stream(json.readTree(get(api + "/repos/" + repo + "/git/trees/" + sha + "?recursive=1", null).body()).path("tree"))
                .filter(f -> f.path("type").asText().equals("blob")).map(f -> f.path("path").asText()).toList();
    }

    private static Stream<JsonNode> stream(JsonNode array) { return java.util.stream.StreamSupport.stream(array.spliterator(), false); }

    private static String encode(String path) {
        return Arrays.stream(path.split("/")).map(p -> URLEncoder.encode(p, StandardCharsets.UTF_8).replace("+", "%20")).collect(Collectors.joining("/"));
    }

    // 아주 큰 파일이 올라와도 메모리를 다 쓰지 않게 앞부분만 읽는다. 잘린 코드는 길이 제한에 걸려 저장되지 않는다
    private static final int BODY_LIMIT = 8 * 1024 * 1024;
    private static final HttpResponse.BodyHandler<String> LIMITED = info -> HttpResponse.BodySubscribers.mapping(HttpResponse.BodySubscribers.ofInputStream(), in -> {
        try (in) {
            return new String(in.readNBytes(BODY_LIMIT), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    });

    private HttpResponse<String> get(String url, String tag) throws IOException, InterruptedException {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).header("User-Agent", "study-sync");
        if (!token.isEmpty()) request.header("Authorization", "Bearer " + token);
        if (tag != null) request.header("If-None-Match", tag);
        HttpResponse<String> response = http.send(request.build(), LIMITED);
        if (response.statusCode() != 200 && !(tag != null && response.statusCode() == 304)) throw new GithubException(response.statusCode());
        return response;
    }

    static final class GithubException extends RuntimeException {
        final int status;
        GithubException(int status) { super("GitHub " + status); this.status = status; }
    }
}

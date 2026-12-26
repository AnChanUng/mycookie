package com.csstudy.backend.algorithm;

import com.csstudy.backend.algorithm.AlgorithmSolutionRepository.Row;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * 코딩테스트 스터디 노션과 화면을 잇는다. 원본은 노션이다.
 * 노션에서 고친 것은 몇 초마다 물어 가져오고, 화면에서 고친 것은 노션에 먼저 쓴 뒤 다시 읽어 저장한다.
 * 풀이 DB 번호를 비우면 문제 목록만 노션에서 가져오고, 풀이는 화면에서 받아 여기에만 저장한다.
 */
@Service
@Slf4j
public class AlgorithmStudy {

    // starts: 스터디를 시작한 주차. 적혀 있지 않은 사람은 화면이 처음 푼 주차로 본다
    record Overview(long version, boolean editable, List<String> members, List<Problem> problems, Map<String, Integer> starts) {}
    /** 노션과 맞춘 상태. problem은 마지막 확인이 실패한 까닭이고, 잘 됐으면 비어 있다 */
    record Status(Instant syncedAt, String problem, int pages, int skipped) {}
    record Problem(String id, String title, String url, String level, List<String> weeks, List<String> solved, List<String> written) {}
    record Detail(long version, String id, String title, String url, List<Solution> solutions) {}
    record Solution(String member, boolean solved, String base, String strategy, List<SolutionBody.Code> codes, String retro,
                    boolean retroEditable, String result, String timeSpent, String complexity) {}
    record Edit(String member, String codeId, String code, String language, String retro, String base) {}

    record Import(String problemId, String member, String strategy, List<SolutionBody.Code> codes, String retro,
                  String result, String timeSpent, String complexity) {}

    private static final Duration FULL_EVERY = Duration.ofMinutes(10);
    // 노션의 고친 시각은 분 단위라, 방금 고친 페이지는 시각이 같아도 다시 읽는다
    private static final Duration SETTLE = Duration.ofMinutes(3);
    private static final Duration QUIET_AGE = Duration.ofHours(1);
    private static final String BY_HAND = "by-hand";
    private static final int CODE_LIMIT = 100_000, RETRO_LIMIT = 20_000, BLOCK_LIMIT = 100, IMPORT_LIMIT = 500;
    // 편집 코드가 숫자 4자리여도 하나씩 넣어 맞히지 못하게, 한곳에서 하루에 이만큼 틀리면 그곳만 막는다.
    // 여러 곳에서 나눠 넣어도 모두 합쳐 WRONG_TOTAL번 틀리면 코드로 고치기를 막는다
    private static final int WRONG_LIMIT = 20, WRONG_TOTAL = 100;
    private static final Duration WRONG_WINDOW = Duration.ofDays(1);
    private static final Pattern NUMBER = Pattern.compile("\\d+");

    private final NotionClient notion;
    private final AlgorithmProblemRepository problems;
    private final AlgorithmSolutionRepository solutions;
    private final StudyNotifier notifier;
    private final Clock clock;
    private final ObjectMapper json = new ObjectMapper();
    private final String problemDb;
    private final String solutionDb;
    private final String editCode;
    private final AtomicLong version = new AtomicLong(System.currentTimeMillis());
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor(task -> {
        Thread thread = new Thread(task, "algorithm-sync");
        thread.setDaemon(true);
        return thread;
    });
    private final ReentrantLock lock = new ReentrantLock();
    private volatile Overview cached;
    private volatile Status status = new Status(null, "", 0, 0);
    private int seen, skipped;
    private String pageProblem = "";
    private volatile Instant lastFull = Instant.EPOCH;
    private volatile String solutionProblem = "";
    private volatile Map<String, Integer> starts = Map.of();
    private Instant since = Instant.EPOCH;
    private String lastProblem = "";
    private Instant wrongSince = Instant.EPOCH;
    private int wrong;
    private final Map<String, Integer> wrongFrom = new HashMap<>();
    // 노션에 코드만 쓰고 회고를 못 쓴 페이지. 같은 내용을 다시 저장하면 이어서 쓴다
    private final Map<String, Partial> partial = new HashMap<>();

    @Autowired
    AlgorithmStudy(NotionClient notion, AlgorithmProblemRepository problems, AlgorithmSolutionRepository solutions, StudyNotifier notifier,
                   @Value("${app.algorithm.problem-db:}") String problemDb,
                   @Value("${app.algorithm.solution-db:}") String solutionDb,
                   @Value("${app.algorithm.edit-code:}") String editCode) {
        this(notion, problems, solutions, notifier, problemDb, solutionDb, editCode, Clock.systemUTC());
    }

    AlgorithmStudy(NotionClient notion, AlgorithmProblemRepository problems, AlgorithmSolutionRepository solutions, StudyNotifier notifier,
                   String problemDb, String solutionDb, String editCode, Clock clock) {
        this.notion = notion;
        this.problems = problems;
        this.solutions = solutions;
        this.notifier = notifier;
        this.problemDb = problemDb.strip();
        this.solutionDb = solutionDb.strip();
        this.editCode = editCode.strip();
        this.clock = clock;
    }

    private boolean enabled() { return notion.enabled() && !problemDb.isEmpty(); }
    boolean webOnly() { return solutionDb.isEmpty(); }
    /** 서버를 켠 뒤 노션을 끝까지 한 번 읽었는지 */
    boolean ready() { return enabled() && !lastFull.equals(Instant.EPOCH); }
    String editCode() { return editCode; }
    boolean editable() { return editCode.length() >= 4; }

    // 처음에는 풀이 수백 개를 읽느라 몇 분 걸려서, 다른 예약 작업을 막지 않게 따로 돌린다
    @EventListener(ApplicationReadyEvent.class)
    void start() {
        if (enabled()) worker.scheduleWithFixedDelay(this::tick, 5, 5, TimeUnit.SECONDS);
    }

    @PreDestroy
    void stop() { worker.shutdownNow(); }

    private void tick() {
        try {
            sync();
            lastProblem = "";
            status = new Status(clock.instant(), pageProblem, seen, skipped);
        } catch (RuntimeException e) {
            String problem = e instanceof NotionClient.NotionException n ? "노션 응답 " + n.status : e.getClass().getSimpleName();
            if (!problem.equals(lastProblem)) log.warn("코딩테스트 노션을 읽지 못했습니다: {}", problem);
            lastProblem = problem;
            status = new Status(status.syncedAt(), problem, seen, skipped);
        }
    }

    /** 노션에서 바뀐 것을 가져온다. 화면에서 저장하는 사람이 오래 기다리지 않게 페이지마다 잠갔다 푼다 */
    void sync() {
        Instant began = clock.instant();
        boolean full = Duration.between(lastFull, began).compareTo(FULL_EVERY) >= 0;
        String from = full ? null : since.minus(SETTLE).truncatedTo(ChronoUnit.MINUTES).toString();
        int changed = 0;
        try {
            List<JsonNode> rows = notion.query(problemDb, from);
            for (JsonNode row : rows) if (saveProblem(row)) changed++;
            List<JsonNode> pages = webOnly() ? List.of() : notion.query(solutionDb, from);
            if (full) { seen = pages.size(); skipped = 0; pageProblem = ""; }
            pages = pages.stream().sorted(Comparator.comparing((JsonNode p) -> p.path("last_edited_time").asText()).reversed()).toList();
            for (JsonNode page : pages) {
                if (!syncPage(page)) continue;
                // 처음 옮길 때 화면이 한 장마다 새로 받지 않게 묶어서 알린다
                if (++changed % 20 == 0) version.incrementAndGet();
            }
            if (full) {
                // 끝까지 읽은 목록에 없으면 노션에서 지운 것이다. 목록이 통째로 비면 연결이 풀린 것으로 보고 지우지 않는다
                if (!rows.isEmpty()) changed += removeMissing(problems.findAll().stream().map(AlgorithmProblem::getId).toList(), rows, problems::deleteById);
                // 기존 사이트 풀이와 리뷰는 노션 페이지가 없어도 남긴다.
                if (!pages.isEmpty()) changed += removeMissing(solutions.notionOnlyIdsBefore(began), pages, solutions::deleteById);
                lastFull = began;
            }
            since = began;
        } finally {
            if (changed > 0) version.incrementAndGet();
        }
    }

    private boolean syncPage(JsonNode page) {
        Saved saved;
        lock.lock();
        try {
            String id = page.path("id").asText();
            AlgorithmSolution old = solutions.findFirstByNotionPageOrderByIdAsc(id)
                    .orElseGet(() -> solutions.findById(id).orElse(null));
            if (old == null && problemId(page) != null) {
                AlgorithmSolution local = best(problemId(page)).get(member(page));
                if (localCopy(local)) {
                    if (local.getNotionPage() != null && !id.equals(local.getNotionPage())) return false;
                    old = local;
                }
            }
            Instant edited = Instant.parse(page.path("last_edited_time").asText());
            if (localCopy(old)) {
                if (!sameOwner(page, old)) return false;
                if (id.equals(old.getNotionPage()) && old.getNotionReadAt() != null
                        && !old.getNotionReadAt().isBefore(edited.plus(SETTLE))) return false;
            } else if (old != null && (old.getEditedAt().isAfter(edited)
                    || old.getEditedAt().equals(edited) && !old.getSyncedAt().isBefore(edited.plus(SETTLE)))) return false;
            saved = saveSolution(page, old, true);
        } catch (NotionClient.NotionException e) {
            if (e.status != 400 && e.status != 404) throw e;
            return skip(page, "노션 응답 " + e.status); // 이 페이지만 읽을 수 없다. 다음 전체 확인 때 다시 본다
        } catch (RuntimeException e) {
            return skip(page, e.getClass().getSimpleName()); // 한 장이 잘못돼도 나머지는 옮긴다
        } finally {
            lock.unlock();
        }
        if (saved.fresh()) announce(saved.id());
        return saved.changed();
    }

    private boolean skip(JsonNode page, String problem) {
        if (!problem.equals(pageProblem)) log.warn("코딩테스트 풀이 한 장을 옮기지 못했습니다: {} ({})", problem, page.path("id").asText());
        pageProblem = problem;
        skipped++;
        return false;
    }

    Status status() {
        requireEnabled();
        Status now = status;
        return now.problem().isEmpty() ? new Status(now.syncedAt(), solutionProblem, now.pages(), now.skipped()) : now;
    }

    void starts(Map<String, Integer> starts) {
        this.starts = Map.copyOf(starts);
        version.incrementAndGet();
    }

    /** 노션 풀이를 따로 읽는 쪽에서 생긴 문제. 없으면 빈 글 */
    void solutionProblem(String problem) { solutionProblem = problem; }

    private static int removeMissing(List<String> stored, List<JsonNode> rows, java.util.function.Consumer<String> delete) {
        Set<String> alive = rows.stream().map(r -> r.path("id").asText()).collect(Collectors.toSet());
        List<String> gone = stored.stream().filter(id -> !alive.contains(id)).toList();
        gone.forEach(delete);
        return gone.size();
    }

    private boolean saveProblem(JsonNode row) {
        String id = row.path("id").asText();
        AlgorithmProblem old = problems.findById(id).orElse(null), next = new AlgorithmProblem();
        JsonNode props = row.path("properties");
        next.setId(id);
        next.setTitle(cut(title(props), 500));
        next.setUrl(props.path("url").path("url").asText(null));
        next.setLevel(cut(rich(props.path("난이도")), 200));
        next.setWeeks(cut(String.join("\n", options(props.path("주차"))), 500));
        next.setCreatedAt(Instant.parse(row.path("created_time").asText()));
        next.setEditedAt(Instant.parse(row.path("last_edited_time").asText()));
        if (old != null && old.getTitle().equals(next.getTitle()) && Objects.equals(old.getUrl(), next.getUrl())
                && Objects.equals(old.getLevel(), next.getLevel()) && old.getWeeks().equals(next.getWeeks())) return false;
        problems.save(next);
        return true;
    }

    // fresh: 처음 푼 것이라 알려야 한다
    private record Saved(String id, boolean changed, boolean fresh) {}

    private static boolean localCopy(AlgorithmSolution solution) {
        return solution != null && solution.getNotionMark() != null;
    }

    private static String problemId(JsonNode page) {
        return page.path("properties").path("문제").path("relation").path(0).path("id").asText(null);
    }

    private static String member(JsonNode page) {
        JsonNode props = page.path("properties");
        List<String> people = options(props.path("담당자"));
        return cut(people.isEmpty() ? title(props) : people.get(0), 100);
    }

    private static boolean sameOwner(JsonNode page, AlgorithmSolution solution) {
        return !page.path("archived").asBoolean() && !page.path("in_trash").asBoolean()
                && Objects.equals(problemId(page), solution.getProblemId()) && member(page).equals(solution.getMember());
    }

    private Saved saveSolution(JsonNode page, AlgorithmSolution old, boolean incoming) {
        Instant reading = clock.instant();
        JsonNode props = page.path("properties");
        String pageId = page.path("id").asText();
        SolutionBody body = SolutionBody.parse(notion.blocks(pageId)).body();
        AlgorithmSolution next = new AlgorithmSolution();
        next.setId(pageId);
        if (localCopy(old)) {
            SolutionBody local = read(old.getBody());
            boolean unaligned = old.getNotionPage() == null || BY_HAND.equals(old.getNotionMark());
            if (incoming && unaligned && !local.mark().equals(body.mark())) {
                old.setNotionPage(pageId);
                old.setNotionMark(BY_HAND);
                old.setNotionReadAt(reading);
                solutions.save(old);
                return new Saved(old.getId(), false, false);
            }
            next.setId(old.getId());
            next.setNotionPage(pageId);
            next.setNotionReadAt(reading);
            next.setNotionMark(body.mark());
            body = keepIds(local, body);
        }
        next.setProblemId(problemId(page));
        next.setMember(member(page));
        next.setBody(write(body));
        next.setSolved(body.solved());
        next.setResult(cut(String.join(", ", options(props.path("스스로 품"))), 200));
        next.setTimeSpent(cut(rich(props.path("걸린시간")), 200));
        next.setComplexity(cut(rich(props.path("시간복잡도")), 200));
        next.setEditedAt(Instant.parse(page.path("last_edited_time").asText()));
        next.setSyncedAt(reading);
        // 예전에 만든 페이지를 처음 옮길 때는 조용히 넣는다. 문제를 아직 연결하지 않은 풀이는 연결한 뒤에 알린다
        boolean quiet = old == null && Instant.parse(page.path("created_time").asText()).isBefore(reading.minus(QUIET_AGE));
        boolean linked = next.getProblemId() != null && problems.existsById(next.getProblemId());
        boolean told = old != null && old.isAnnounced()
                || linked && solutions.existsByProblemIdAndMemberAndAnnouncedTrue(next.getProblemId(), next.getMember());
        boolean fresh = next.isSolved() && linked && !told && !quiet;
        next.setAnnounced(told || fresh || next.isSolved() && quiet);
        boolean same = old != null && old.getBody().equals(next.getBody()) && Objects.equals(old.getProblemId(), next.getProblemId())
                && old.getMember().equals(next.getMember()) && Objects.equals(old.getResult(), next.getResult())
                && Objects.equals(old.getTimeSpent(), next.getTimeSpent()) && Objects.equals(old.getComplexity(), next.getComplexity());
        solutions.save(next);
        return new Saved(next.getId(), !same, fresh);
    }

    /** 매일 정해 둔 시각(기본 오전 9시)에 이번 주 기간, 문제, 푼 사람 수를 알린다. 이번 주는 노션의 가장 큰 주차다 */
    @Scheduled(cron = "${app.algorithm.reminder-cron:0 0 9 * * *}", zone = "Asia/Seoul")
    public void remind() {
        List<AlgorithmProblem> all = enabled() ? problems.findAll() : List.of();
        List<Row> written = enabled() ? solutions.rows() : List.of();
        int week = all.stream().mapToInt(p -> weekNumbers(p.getWeeks()).stream().mapToInt(w -> w).max().orElse(0)).max().orElse(0);
        List<String> members = members(all, written);
        notifier.daily(week + "주차", LocalDate.ofInstant(clock.instant(), ZoneId.of("Asia/Seoul")), week == 0 || members.isEmpty() ? List.of() : all.stream().filter(p -> weekNumbers(p.getWeeks()).contains(week))
                .sorted(Comparator.comparing(AlgorithmProblem::getCreatedAt))
                .map(p -> new StudyNotifier.Progress(p.getTitle(), p.getUrl(), done(p.getId(), members, written), members.size())).toList());
    }

    private static int done(String problemId, List<String> members, List<Row> solutions) {
        return (int) solutions.stream().filter(s -> s.solved() && problemId.equals(s.problemId()) && members.contains(s.member()))
                .map(Row::member).distinct().count();
    }

    private void announce(String id) {
        AlgorithmSolution solution = solutions.findById(id).orElse(null);
        AlgorithmProblem problem = solution == null || solution.getProblemId() == null ? null : problems.findById(solution.getProblemId()).orElse(null);
        if (problem == null) return;
        List<Row> written = solutions.rows();
        List<String> members = members(problems.findAll(), written);
        notifier.solved(solution.getMember(), problem.getTitle(), done(problem.getId(), members, written), members.size());
    }

    // 지금 하는 사람: 가장 최근 두 주차에 풀이 페이지가 있는 사람. 그만둔 사람은 두 주 뒤 저절로 빠진다
    // 풀이를 여기에만 저장할 때는 풀이가 한 번이라도 있는 사람 모두
    private List<String> members() { return members(problems.findAll(), solutions.rows()); }

    private List<String> members(List<AlgorithmProblem> problems, List<Row> solutions) {
        if (webOnly()) return solutions.stream().map(Row::member).filter(m -> !m.isBlank()).distinct().sorted().toList();
        Map<String, Set<Integer>> weeks = problems.stream().collect(Collectors.toMap(AlgorithmProblem::getId, p -> weekNumbers(p.getWeeks())));
        List<Integer> latest = solutions.stream().flatMap(s -> weeks.getOrDefault(Objects.toString(s.problemId(), ""), Set.of()).stream()).filter(w -> w > 0)
                .distinct().sorted(Comparator.reverseOrder()).limit(2).toList();
        return solutions.stream().filter(s -> weeks.getOrDefault(Objects.toString(s.problemId(), ""), Set.of()).stream().anyMatch(latest::contains))
                .map(Row::member).filter(m -> !m.isBlank()).distinct().sorted().toList();
    }

    // 주차가 여러 개인 문제는 한 줄에 하나씩 적혀 있다
    private static Set<Integer> weekNumbers(String weeks) {
        return weeks.lines().map(NUMBER::matcher).filter(Matcher::find)
                .map(n -> Integer.parseInt(n.group().substring(0, Math.min(4, n.group().length())))).collect(Collectors.toSet());
    }

    long version() { requireEnabled(); return version.get(); }

    /** 노션 밖의 내용이 바뀌었을 때도 열어 둔 화면이 새로 받게 한다 */
    void touch() { version.incrementAndGet(); }

    Overview overview() {
        requireEnabled();
        long at = version.get();
        Overview last = cached;
        if (last != null && last.version() == at) return last;
        List<AlgorithmProblem> all = problems.findAll();
        List<Row> written = solutions.rows();
        Map<String, List<Row>> byProblem = written.stream().filter(s -> s.problemId() != null).collect(Collectors.groupingBy(Row::problemId));
        Overview now = new Overview(at, editable(), members(all, written), all.stream().sorted(Comparator.comparing(AlgorithmProblem::getCreatedAt)).map(p -> {
            List<Row> mine = byProblem.getOrDefault(p.getId(), List.of());
            return new Problem(p.getId(), p.getTitle(), p.getUrl(), p.getLevel(), Arrays.stream(p.getWeeks().split("\n")).filter(w -> !w.isBlank()).toList(),
                    mine.stream().filter(Row::solved).map(Row::member).distinct().sorted().toList(),
                    mine.stream().map(Row::member).distinct().sorted().toList());
        }).toList(), starts);
        cached = now;
        return now;
    }

    Detail detail(String problemId) {
        requireEnabled();
        long at = version.get();
        AlgorithmProblem problem = problems.findById(problemId).orElseThrow(() -> new CookieException(CookieErrorCode.NOT_FOUND));
        return new Detail(at, problem.getId(), problem.getTitle(), problem.getUrl(), best(problemId).values().stream().map(this::view).toList());
    }

    // 버튼을 두 번 눌러 한 사람의 페이지가 여러 장이면 코드가 있는 것, 그중 나중에 고친 것을 쓴다
    private Map<String, AlgorithmSolution> best(String problemId) {
        Map<String, AlgorithmSolution> out = new TreeMap<>();
        Comparator<AlgorithmSolution> order = Comparator.comparing(AlgorithmStudy::localCopy).thenComparing(AlgorithmSolution::isSolved)
                .thenComparing(AlgorithmSolution::getEditedAt).thenComparing(AlgorithmSolution::getId);
        for (AlgorithmSolution s : solutions.findByProblemId(problemId)) out.merge(s.getMember(), s, (a, b) -> order.compare(a, b) >= 0 ? a : b);
        return out;
    }

    private Solution view(AlgorithmSolution s) {
        SolutionBody body = read(s.getBody());
        return new Solution(s.getMember(), s.isSolved(), body.version(), body.strategy(), body.codes(), body.retro(), body.retroEditable(),
                s.getResult(), s.getTimeSpent(), s.getComplexity());
    }

    /** from: 요청한 곳의 주소. 틀린 횟수를 따로 세서, 한곳에서 틀려도 다른 사람은 고칠 수 있다 */
    synchronized void requireEditor(String code, String from) {
        requireEnabled();
        if (!editable()) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE);
        Instant now = clock.instant();
        if (Duration.between(wrongSince, now).compareTo(WRONG_WINDOW) >= 0) { wrong = 0; wrongFrom.clear(); }
        String place = place(from);
        if (wrong >= WRONG_TOTAL || wrongFrom.getOrDefault(place, 0) >= WRONG_LIMIT) throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_LOCKED);
        if (code == null || code.isBlank()) throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CODE_WRONG);
        if (!MessageDigest.isEqual(code.strip().getBytes(StandardCharsets.UTF_8), editCode.getBytes(StandardCharsets.UTF_8))) {
            if (wrong++ == 0) wrongSince = now;
            wrongFrom.merge(place, 1, Integer::sum);
            if (wrong == WRONG_TOTAL) log.warn("코딩테스트 편집 코드를 {}번 틀려 화면에서 고치기를 막습니다", WRONG_TOTAL);
            throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CODE_WRONG);
        }
    }

    // IPv6는 한 집이 주소를 얼마든지 바꿀 수 있어 앞 네 칸(/64)으로 센다
    private static String place(String from) {
        String address = Objects.toString(from, "");
        return address.contains(":") ? Arrays.stream(address.split(":")).limit(4).collect(Collectors.joining(":")) : address;
    }

    /** 화면에서 고친 코드와 회고를 노션에 쓰고, 노션에 남은 결과를 돌려준다 */
    Detail save(String problemId, Edit edit) { return save(problemId, edit, false, true); }

    /** 풀이 저장소에서 가져온 코드. quiet: 예전 풀이를 한꺼번에 넣을 때는 풀었다고 알리지 않는다 */
    Detail saveFromGithub(String problemId, Edit edit, boolean quiet) { return save(problemId, edit, quiet, false); }

    // byHand: 사람이 화면에서 고쳤으면 그 뒤로 노션 내용으로 덮어쓰지 않는다
    private Detail save(String problemId, Edit edit, boolean quiet, boolean byHand) {
        requireEnabled();
        String code = Objects.toString(edit.code(), "").replace("\r\n", "\n"), member = Objects.toString(edit.member(), "").strip();
        String retro = edit.retro() == null ? null : edit.retro().replace("\r\n", "\n");
        if (code.length() > CODE_LIMIT || retro != null && retro.length() > RETRO_LIMIT) throw new CookieException(CookieErrorCode.PAYLOAD_TOO_LARGE);
        if (problems.findById(problemId).isEmpty()) throw new CookieException(CookieErrorCode.NOT_FOUND);
        boolean fresh;
        String page;
        lock();
        try {
            AlgorithmSolution mine = best(problemId).get(member);
            if (mine == null && !members().contains(member)) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
            if (webOnly()) {
                boolean untouched = mine == null || untouched(mine);
                AlgorithmSolution next = keep(problemId, member, mine, edit, code, retro);
                if (byHand) next.setNotionMark(BY_HAND);
                else if (untouched) next.setNotionMark(read(next.getBody()).mark());
                page = next.getId();
                fresh = next.isSolved() && !next.isAnnounced() && !solutions.existsByProblemIdAndMemberAndAnnouncedTrue(problemId, member);
                if (fresh) next.setAnnounced(true);
                solutions.save(next);
            } else {
                Saved saved = saveToNotion(problemId, member, mine, edit, code, retro);
                page = saved.id();
                fresh = saved.fresh();
            }
            version.incrementAndGet();
        } catch (NotionClient.NotionException e) {
            log.warn("코딩테스트 풀이를 노션에 쓰지 못했습니다: 노션 응답 {}", e.status);
            throw new CookieException(CookieErrorCode.BAD_GATEWAY);
        } finally {
            lock.unlock();
        }
        if (fresh && !quiet) announce(page);
        return detail(problemId);
    }

    private Saved saveToNotion(String problemId, String member, AlgorithmSolution mine, Edit edit, String code, String retro) {
        boolean local = localCopy(mine);
        String page = mine == null ? null : local ? mine.getNotionPage() : mine.getId();
        if (page == null) {
            // 담당자 속성이 없는 예전 페이지는 이름으로 비교한다.
            List<JsonNode> matches = notion.solutionPages(solutionDb, problemId).stream()
                    .filter(candidate -> member(candidate).equals(member)).toList();
            if (matches.size() > 1 || !matches.isEmpty() && mine == null) throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CONFLICT);
            if (!matches.isEmpty()) page = matches.get(0).path("id").asText();
        }
        if (page == null) {
            if (local) {
                SolutionBody current = read(mine.getBody());
                if (!current.version().equals(edit.base())) throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CONFLICT);
                SolutionBody draft = localEdit(current, edit, code, retro);
                page = create(problemId, member, draft);
            } else page = create(problemId, member, code, edit.language(), retro);
        } else {
            if (local && !sameOwner(notion.page(page), mine)) throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CONFLICT);
            write(page, edit, code, retro, local ? mine : null);
        }
        return saveSolution(notion.page(page), mine, false);
    }

    // 노션에 쓰지 않고 여기에만 저장할 내용
    private AlgorithmSolution keep(String problemId, String member, AlgorithmSolution mine, Edit edit, String code, String retro) {
        SolutionBody now = mine == null ? new SolutionBody("", List.of(), "", true) : read(mine.getBody());
        if (mine != null && !now.version().equals(edit.base())) throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CONFLICT);
        SolutionBody body = localEdit(now, edit, code, retro);
        AlgorithmSolution next = mine;
        if (next == null) {
            next = new AlgorithmSolution();
            next.setId(UUID.randomUUID().toString());
            next.setProblemId(problemId);
            next.setMember(member);
        }
        fill(next, body);
        return next;
    }

    private static SolutionBody localEdit(SolutionBody now, Edit edit, String code, String retro) {
        String language = SolutionBody.LANGUAGES.contains(edit.language()) ? edit.language() : null;
        List<SolutionBody.Code> codes = new ArrayList<>(now.codes());
        int at = -1;
        for (int i = 0; i < codes.size(); i++) if (codes.get(i).id().equals(edit.codeId())) at = i;
        if (at < 0 && !codes.isEmpty()) throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CONFLICT);
        if (at >= 0) {
            SolutionBody.Code old = codes.get(at);
            codes.set(at, new SolutionBody.Code(old.id(), language == null ? old.language() : language, code, old.label()));
        } else if (!code.isBlank()) codes.add(new SolutionBody.Code(UUID.randomUUID().toString(), language == null ? "plain text" : language, code, ""));
        return new SolutionBody(now.strategy(), List.copyOf(codes), retro == null ? now.retro() : retro.strip(), true);
    }

    private void fill(AlgorithmSolution into, SolutionBody body) {
        into.setBody(write(body));
        into.setSolved(body.solved());
        into.setEditedAt(clock.instant());
        into.setSyncedAt(clock.instant());
    }

    /** 노션에서 떠 둔 풀이를 옮겨 넣는다. 이미 풀이가 있는 칸은 그대로 두고, 알림은 보내지 않는다. 넣은 수를 돌려준다 */
    int importAll(List<Import> rows) {
        requireEnabled();
        if (!webOnly() || rows == null || rows.size() > IMPORT_LIMIT) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        int added = 0;
        lock();
        try {
            for (Import row : rows) {
                String member = Objects.toString(row.member(), "").strip();
                List<SolutionBody.Code> codes = Objects.requireNonNullElse(row.codes(), List.<SolutionBody.Code>of()).stream()
                        .map(c -> new SolutionBody.Code(UUID.randomUUID().toString(), SolutionBody.LANGUAGES.contains(c.language()) ? c.language() : "plain text",
                                Objects.toString(c.text(), ""), Objects.toString(c.label(), ""))).toList();
                String strategy = Objects.toString(row.strategy(), ""), retro = Objects.toString(row.retro(), "").strip();
                if (member.isEmpty() || member.length() > 100 || row.problemId() == null
                        || codes.stream().anyMatch(c -> c.text().length() > CODE_LIMIT) || strategy.length() > CODE_LIMIT || retro.length() > CODE_LIMIT) {
                    throw new CookieException(CookieErrorCode.INVALID_REQUEST);
                }
                if (!problems.existsById(row.problemId())) continue;
                SolutionBody body = new SolutionBody(strategy, codes, retro, true);
                AlgorithmSolution old = best(row.problemId()).get(member);
                if (old != null) {
                    // 옮긴 뒤 고치지 않은 풀이만 노션을 따라가게 표시한다
                    if (old.getNotionMark() == null && read(old.getBody()).mark().equals(body.mark())) {
                        old.setNotionMark(body.mark());
                        solutions.save(old);
                    }
                    continue;
                }
                AlgorithmSolution next = new AlgorithmSolution();
                next.setId(UUID.randomUUID().toString());
                next.setProblemId(row.problemId());
                next.setMember(member);
                next.setResult(cut(Objects.toString(row.result(), ""), 200));
                next.setTimeSpent(cut(Objects.toString(row.timeSpent(), ""), 200));
                next.setComplexity(cut(Objects.toString(row.complexity(), ""), 200));
                fill(next, body);
                next.setNotionMark(body.mark());
                next.setAnnounced(next.isSolved());
                solutions.save(next);
                added++;
            }
        } finally {
            if (added > 0) version.incrementAndGet();
            lock.unlock();
        }
        return added;
    }

    /**
     * 풀이를 여기에만 저장할 때, 노션 풀이 페이지 하나를 받아 온다. 지금 스터디원의 풀이만 받고,
     * 화면에서 고친 풀이는 덮어쓰지 않는다. 바뀌었으면 true
     */
    boolean take(JsonNode page) {
        JsonNode props = page.path("properties");
        List<String> people = options(props.path("담당자"));
        String member = cut(people.isEmpty() ? title(props) : people.get(0), 100), id = page.path("id").asText();
        String problemId = props.path("문제").path("relation").path(0).path("id").asText(null);
        Instant edited = Instant.parse(page.path("last_edited_time").asText()), reading = clock.instant();
        if (problemId == null || !problems.existsById(problemId) || !members().contains(member)) return false;
        AlgorithmSolution seen = best(problemId).get(member);
        if (seen != null && id.equals(seen.getNotionPage()) && edited.plus(SETTLE).isBefore(seen.getNotionReadAt())) return false;
        SolutionBody raw = SolutionBody.parse(notion.blocks(id)).body();
        SolutionBody body = new SolutionBody(raw.strategy(), raw.codes(), raw.retro(), true);
        if (body.empty() && seen == null) return false;

        boolean fresh;
        AlgorithmSolution next;
        lock();
        try {
            AlgorithmSolution mine = best(problemId).get(member);
            SolutionBody now = mine == null ? null : read(mine.getBody());
            boolean same = now != null && now.mark().equals(body.mark());
            boolean other = mine != null && mine.getNotionPage() != null && !mine.getNotionPage().equals(id);
            if (same && other) return false;
            if (mine != null && !same) {
                // 화면에서 고쳤거나, 다른 페이지에서 온 풀이거나, 푼 코드가 사라지는 경우에는 지금 내용을 둔다
                if (!untouched(mine) || now.solved() && (other || !body.solved())) return false;
            }
            next = mine == null ? new AlgorithmSolution() : mine;
            if (mine == null) {
                next.setId(UUID.randomUUID().toString());
                next.setProblemId(problemId);
                next.setMember(member);
            }
            if (!same) {
                fill(next, now == null ? body : keepIds(now, body));
                next.setResult(cut(String.join(", ", options(props.path("스스로 품"))), 200));
                next.setTimeSpent(cut(rich(props.path("걸린시간")), 200));
                next.setComplexity(cut(rich(props.path("시간복잡도")), 200));
            }
            next.setNotionPage(id);
            next.setNotionMark(body.mark());
            next.setNotionReadAt(reading);
            boolean first = next.isSolved() && !next.isAnnounced();
            // 연결하기 전에 써 둔 풀이는 조용히 넣는다
            fresh = first && !edited.isBefore(reading.minus(QUIET_AGE));
            if (first) next.setAnnounced(true);
            solutions.save(next);
            if (same) return false;
            version.incrementAndGet();
        } finally {
            lock.unlock();
        }
        if (fresh) announce(next.getId());
        return true;
    }

    // 노션이나 풀이 저장소에서 온 그대로인지
    private boolean untouched(AlgorithmSolution s) {
        if (BY_HAND.equals(s.getNotionMark())) return false;
        SolutionBody body = read(s.getBody());
        return body.empty() || body.mark().equals(s.getNotionMark());
    }

    // 리뷰는 코드 번호에 달려 있어, 같은 코드는 노션에서 새로 받아도 쓰던 번호를 지킨다.
    // 번호, 글, 비슷한 글 순서로 짝을 찾고, 남은 것은 코드 수가 그대로일 때만 같은 자리끼리 잇는다
    private static SolutionBody keepIds(SolutionBody now, SolutionBody next) {
        List<SolutionBody.Code> left = new ArrayList<>(now.codes());
        String[] ids = new String[next.codes().size()];
        for (int step = 0; step < 2; step++) {
            for (int i = 0; i < ids.length; i++) {
                if (ids[i] != null) continue;
                SolutionBody.Code code = next.codes().get(i);
                SolutionBody.Code old = null;
                for (SolutionBody.Code c : left) if (step == 0 ? c.id().equals(code.id()) : c.text().strip().equals(code.text().strip())) { old = c; break; }
                if (old == null) continue;
                ids[i] = old.id();
                left.remove(old);
            }
        }
        while (true) {
            int at = -1;
            double best = 0.5; // 절반은 같아야 고친 코드로 본다
            SolutionBody.Code old = null;
            for (int i = 0; i < ids.length; i++) if (ids[i] == null) for (SolutionBody.Code c : left) {
                double same = likeness(c.text(), next.codes().get(i).text());
                if (same > best || same == best && old == null) { at = i; best = same; old = c; }
            }
            if (old == null) break;
            ids[at] = old.id();
            left.remove(old);
        }
        if (ids.length == now.codes().size()) for (int i = 0; i < ids.length; i++) if (ids[i] == null && left.remove(now.codes().get(i))) ids[i] = now.codes().get(i).id();
        List<SolutionBody.Code> codes = new ArrayList<>();
        for (int i = 0; i < ids.length; i++) {
            SolutionBody.Code c = next.codes().get(i);
            codes.add(new SolutionBody.Code(ids[i] == null ? c.id() : ids[i], c.language(), c.text(), c.label()));
        }
        return new SolutionBody(next.strategy(), List.copyOf(codes), next.retro(), next.retroEditable());
    }

    // 두 코드에서 같은 줄의 비율(0~1)
    private static double likeness(String a, String b) {
        List<String> one = a.lines().map(String::strip).filter(l -> !l.isEmpty()).toList(), two = b.lines().map(String::strip).filter(l -> !l.isEmpty()).toList();
        if (one.isEmpty() || two.isEmpty()) return 0;
        Map<String, Integer> count = new HashMap<>();
        for (String line : one) count.merge(line, 1, Integer::sum);
        int same = 0;
        for (String line : two) if (count.merge(line, -1, Integer::sum) >= 0) same++;
        return 2.0 * same / (one.size() + two.size());
    }

    private void lock() {
        try {
            if (lock.tryLock(10, TimeUnit.SECONDS)) return;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE);
    }

    // base: 고치기 시작한 내용, mark: 코드만 바뀐 뒤의 내용
    private record Partial(String base, String mark) {}

    private void write(String page, Edit edit, String code, String retro, AlgorithmSolution saved) {
        SolutionBody.Layout now = SolutionBody.parse(notion.blocks(page));
        SolutionBody local = saved == null ? null : read(saved.getBody());
        if (saved != null && saved.getNotionPage() == null && local.version().equals(edit.base())
                && localEdit(local, edit, code, retro).mark().equals(now.body().mark())) return;
        boolean unaligned = saved != null && (saved.getNotionPage() == null || BY_HAND.equals(saved.getNotionMark()))
                && !local.mark().equals(now.body().mark());
        SolutionBody visible = local == null ? now.body() : keepIds(local, now.body());
        String codeId = edit.codeId();
        if (local != null && codeId != null) {
            for (int i = 0; i < visible.codes().size(); i++) {
                if (codeId.equals(visible.codes().get(i).id())) {
                    codeId = now.body().codes().get(i).id();
                    break;
                }
            }
        }
        String targetId = codeId;
        // 지난번에 코드만 들어가고 끊겼으면, 노션이 그때 그대로일 때만 남은 회고를 이어서 쓴다
        Partial half = partial.get(page);
        SolutionBody.Code written = half == null || !half.base().equals(edit.base()) || !half.mark().equals(now.body().mark()) ? null
                : now.body().codes().stream().filter(c -> targetId == null ? !c.text().isBlank() : c.id().equals(targetId)).filter(c -> c.text().equals(code)).findFirst().orElse(null);
        // 그사이 노션에서 바뀌었으면 덮어쓰지 않는다
        if (written == null && (unaligned || !visible.version().equals(edit.base()))) {
            if (local != null && local.version().equals(edit.base())) {
                throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CONFLICT, "노션과 사이트의 풀이가 달라요. 노션에서 코드와 회고를 확인해 주세요.");
            }
            throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CONFLICT);
        }
        SolutionBody.Change change = retro == null || retro.strip().equals(now.body().retro()) ? null : SolutionBody.diff(now.retroLines(), retro);
        if (change != null && !now.body().retroEditable()) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        if (change != null && change.add().size() >= BLOCK_LIMIT) throw new CookieException(CookieErrorCode.PAYLOAD_TOO_LARGE);

        SolutionBody.Code target = written != null ? written : now.body().codes().stream().filter(c -> c.id().equals(targetId)).findFirst().orElse(null);
        if (target == null && !now.body().codes().isEmpty()) throw new CookieException(CookieErrorCode.ALGORITHM_EDIT_CONFLICT);
        if (written == null && change != null) partial.put(page, new Partial(edit.base(), withCode(now.body(), target, code).mark()));
        if (target == null) {
            if (!code.isBlank()) {
                ArrayNode add = json.createArrayNode();
                if (now.codeHeading() == null) add.add(SolutionBody.block("heading_3", "코드"));
                notion.append(page, add.add(SolutionBody.code(code, edit.language())), now.codeHeading());
            }
        } else if (!target.text().equals(code) || SolutionBody.LANGUAGES.contains(edit.language()) && !target.language().equals(edit.language())) {
            ObjectNode body = json.createObjectNode();
            ObjectNode block = body.putObject("code");
            block.set("rich_text", SolutionBody.richText(code));
            if (SolutionBody.LANGUAGES.contains(edit.language())) block.put("language", edit.language());
            notion.update(target.id(), body);
        }
        if (change == null) { partial.remove(page); return; }
        // 새 글을 먼저 넣고 옛 글을 지워서, 중간에 끊겨도 내용이 사라지지 않게 한다
        if (!change.add().isEmpty()) {
            ArrayNode add = json.createArrayNode();
            if (now.retroHeading() == null) add.add(SolutionBody.block("heading_3", "회고"));
            notion.append(page, add.addAll(change.add()), change.after() == null ? now.retroHeading() : change.after());
        }
        change.remove().forEach(notion::delete);
        partial.remove(page);
    }

    private static SolutionBody withCode(SolutionBody body, SolutionBody.Code target, String code) {
        List<SolutionBody.Code> codes = new ArrayList<>(body.codes());
        SolutionBody.Code next = new SolutionBody.Code("", "", code, "");
        if (target == null) codes.add(next); else codes.set(codes.indexOf(target), next);
        return new SolutionBody(body.strategy(), codes, body.retro(), body.retroEditable());
    }

    private String create(String problemId, String member, String code, String language, String retro) {
        return create(problemId, member, new SolutionBody("", List.of(new SolutionBody.Code("", language, code, "")),
                Objects.toString(retro, ""), true));
    }

    private String create(String problemId, String member, SolutionBody draft) {
        ObjectNode page = json.createObjectNode();
        page.putObject("parent").put("database_id", solutionDb);
        ObjectNode props = page.putObject("properties");
        props.putObject("이름").set("title", SolutionBody.richText(member));
        props.putObject("담당자").putArray("multi_select").addObject().put("name", member);
        props.putObject("문제").putArray("relation").addObject().put("id", problemId);
        ArrayNode children = page.putArray("children");
        if (!draft.strategy().isBlank()) {
            children.add(SolutionBody.block("heading_3", "전략")).addAll(SolutionBody.diff(List.of(), draft.strategy()).add());
        }
        children.add(SolutionBody.block("heading_3", "코드"));
        for (SolutionBody.Code code : draft.codes()) {
            ObjectNode block = SolutionBody.code(code.text(), code.language());
            if (code.label().isBlank()) children.add(block);
            else {
                ObjectNode toggle = SolutionBody.block("toggle", code.label());
                ((ObjectNode) toggle.get("toggle")).putArray("children").add(block);
                children.add(toggle);
            }
        }
        children.add(SolutionBody.block("heading_3", "회고")).addAll(SolutionBody.diff(List.of(), draft.retro()).add());
        if (children.size() > BLOCK_LIMIT) throw new CookieException(CookieErrorCode.PAYLOAD_TOO_LARGE);
        return notion.create(page).path("id").asText();
    }

    private void requireEnabled() { if (!enabled()) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE); }

    private static String title(JsonNode props) {
        for (JsonNode prop : props) if (prop.path("type").asText().equals("title")) return join(prop.path("title"));
        return "";
    }
    private static String rich(JsonNode prop) { return join(prop.path("rich_text")); }
    private static String join(JsonNode parts) {
        StringBuilder out = new StringBuilder();
        for (JsonNode part : parts) out.append(part.path("plain_text").asText());
        return out.toString().strip();
    }
    private static List<String> options(JsonNode prop) {
        List<String> out = new ArrayList<>();
        for (JsonNode option : prop.path("multi_select")) out.add(option.path("name").asText());
        return out;
    }
    private static String cut(String text, int max) { return text.length() <= max ? text : text.substring(0, max); }

    private String write(SolutionBody body) {
        try { return json.writeValueAsString(body); } catch (JsonProcessingException e) { throw new IllegalStateException(e); }
    }
    private SolutionBody read(String body) {
        try { return json.readValue(body, SolutionBody.class); } catch (JsonProcessingException e) { throw new IllegalStateException(e); }
    }
}

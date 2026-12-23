package com.csstudy.backend.algorithm;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

/**
 * 노션에 새로 쓴 풀이를 계속 받아 온다. 노션 연결이 풀이 목록을 읽을 수 있게 되면 저절로 시작한다.
 * 노션에는 쓰지 않고, 화면에서 고친 풀이는 덮어쓰지 않는다.
 */
@Service
@Slf4j
class NotionSolutions {

    // 아직 연결되지 않았으면 자주 두드리지 않는다
    private static final Duration NOT_SHARED = Duration.ofMinutes(5), TROUBLE = Duration.ofMinutes(1), FULL_EVERY = Duration.ofHours(1);
    // 노션의 고친 시각은 분 단위라 조금 겹쳐 읽는다
    private static final Duration OVERLAP = Duration.ofMinutes(3);

    private final AlgorithmStudy study;
    private final NotionClient notion;
    private final BooleanSupplier filled;
    private final String database;
    private final Clock clock;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor(task -> {
        Thread thread = new Thread(task, "algorithm-solutions");
        thread.setDaemon(true);
        return thread;
    });
    private Instant since = Instant.EPOCH, lastFull = Instant.EPOCH, restUntil = Instant.EPOCH;
    private String lastProblem = "";

    @Autowired
    NotionSolutions(AlgorithmStudy study, NotionClient notion, FirstSolutions first) {
        this(study, notion, first::done, first.solutionDb(), Clock.systemUTC());
    }

    NotionSolutions(AlgorithmStudy study, NotionClient notion, BooleanSupplier filled, String database, Clock clock) {
        this.study = study;
        this.notion = notion;
        this.filled = filled;
        this.database = database;
        this.clock = clock;
    }

    @EventListener(ApplicationReadyEvent.class)
    void start() {
        if (!database.isEmpty() && notion.enabled() && study.webOnly()) worker.scheduleWithFixedDelay(this::tick, 20, 10, TimeUnit.SECONDS);
    }

    @PreDestroy
    void stop() { worker.shutdownNow(); }

    void tick() {
        Instant began = clock.instant();
        if (!study.ready() || !filled.getAsBoolean() || began.isBefore(restUntil)) return;
        String problem = "";
        try {
            // 문제나 사람이 나중에 생겨 지나친 페이지를 놓치지 않게 가끔 전체를 본다. 이미 읽은 페이지는 다시 읽지 않는다
            boolean full = Duration.between(lastFull, began).compareTo(FULL_EVERY) >= 0;
            List<JsonNode> pages = new ArrayList<>(notion.query(database, full ? null : since.minus(OVERLAP).truncatedTo(ChronoUnit.MINUTES).toString()));
            // 한 문제에 페이지가 여러 장이면 나중에 고친 것을 먼저 받는다
            pages.sort(Comparator.comparing((JsonNode p) -> p.path("last_edited_time").asText()).reversed());
            for (JsonNode page : pages) {
                try {
                    study.take(page);
                } catch (NotionClient.NotionException e) {
                    if (e.status == 0 || e.status == 401 || e.status == 403 || e.status == 429) throw e;
                    // 이 페이지만 읽을 수 없으면 나머지는 옮긴다
                    if (e.status != 400 && e.status != 404) problem = "풀이 한 장: 노션 응답 " + e.status;
                } catch (RuntimeException e) {
                    problem = "풀이 한 장: " + e.getClass().getSimpleName();
                }
            }
            if (problem.isEmpty()) {
                since = began;
                if (full) lastFull = began;
            } else restUntil = clock.instant().plus(TROUBLE);
        } catch (NotionClient.NotionException e) {
            problem = "풀이 목록: 노션 응답 " + e.status;
            restUntil = clock.instant().plus(e.status == 404 || e.status == 403 ? NOT_SHARED : TROUBLE);
        } catch (RuntimeException e) {
            problem = "풀이 목록: " + e.getClass().getSimpleName();
            restUntil = clock.instant().plus(TROUBLE);
        }
        if (!problem.isEmpty() && !problem.equals(lastProblem)) log.warn("노션 풀이를 읽지 못했습니다. {}", problem);
        lastProblem = problem;
        study.solutionProblem(problem);
    }
}

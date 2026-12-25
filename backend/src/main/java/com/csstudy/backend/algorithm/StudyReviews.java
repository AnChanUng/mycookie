package com.csstudy.backend.algorithm;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.gemini.GeminiHttp;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.stream.Collectors;

/** 코드에 다는 리뷰. 스터디원이 쓰거나 AI에게 부탁한다 */
@Service
@RequiredArgsConstructor
@Slf4j
class StudyReviews {

    record View(Long id, String member, String codeId, Integer line, String quote, String author, boolean ai, boolean stale, boolean removable,
                String body, Instant createdAt) {}
    record Draft(String member, String codeId, Integer line, String author, String body) {}

    private static final int BODY_LIMIT = 4_000, AI_CODE_LIMIT = 30_000, AI_DAILY = 100;
    private static final Duration DAY = Duration.ofDays(1);

    private final AlgorithmStudy study;
    private final StudyEditors editors;
    private final AlgorithmReviewRepository reviews;
    private final StudyReviewer reviewer;
    private final Semaphore slots = new Semaphore(2);
    // AI가 보고 있는 코드 번호
    private final Set<String> asking = ConcurrentHashMap.newKeySet();
    private final Deque<Instant> asked = new ArrayDeque<>();

    Map<String, Long> counts() {
        study.version();
        return reviews.counts().stream().collect(Collectors.toMap(AlgorithmReviewRepository.Count::getProblemId, AlgorithmReviewRepository.Count::getTotal));
    }

    List<View> list(Long userId, String problemId) {
        Map<String, String> marks = new HashMap<>();
        study.detail(problemId).solutions().forEach(s -> s.codes().forEach(c -> marks.put(c.id(), mark(c))));
        return reviews.findByProblemIdOrderByIdAsc(problemId).stream().map(r -> new View(r.getId(), r.getMember(), r.getCodeId(), r.getLine(), r.getQuote(),
            r.getAuthor(), r.getAuthor() == null, r.getAuthor() == null && !Objects.equals(r.getCodeMark(), marks.get(r.getCodeId())),
            removable(r, userId), r.getBody(), r.getCreatedAt())).toList();
    }

    List<View> add(Long userId, String pass, String from, String problemId, Draft draft) {
        editors.require(userId, pass, from);
        String body = Objects.toString(draft.body(), "").replace("\r\n", "\n").strip(), author = Objects.toString(draft.author(), "").strip();
        if (body.isEmpty() || !study.overview().members().contains(author)) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        if (body.length() > BODY_LIMIT) throw new CookieException(CookieErrorCode.PAYLOAD_TOO_LARGE);
        SolutionBody.Code code = code(study.detail(problemId), draft);
        AlgorithmReview review = review(problemId, draft, body);
        if (draft.line() != null) {
            String[] lines = code.text().split("\n", -1);
            if (draft.line() < 1 || draft.line() > lines.length) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
            review.setLine(draft.line());
            review.setQuote(lines[draft.line() - 1].strip());
        }
        review.setAuthor(author);
        review.setUserId(userId);
        reviews.save(review);
        study.touch();
        return list(userId, problemId);
    }

    List<View> ask(Long userId, String pass, String from, String problemId, Draft draft) {
        editors.require(userId, pass, from);
        if (!reviewer.configured()) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE, "AI 리뷰를 아직 쓸 수 없어요.");
        AlgorithmStudy.Detail detail = study.detail(problemId);
        SolutionBody.Code code = code(detail, draft);
        if (code.text().length() > AI_CODE_LIMIT) throw new CookieException(CookieErrorCode.PAYLOAD_TOO_LARGE);
        String mark = mark(code);
        // 두 사람이 같은 코드를 함께 눌러도 한 번만 묻는다
        if (!asking.add(code.id())) throw new CookieException(CookieErrorCode.TOO_MANY_REQUESTS, "AI가 이 코드를 보고 있어요. 잠시 뒤 다시 눌러 주세요.");
        if (!slots.tryAcquire()) {
            asking.remove(code.id());
            throw new CookieException(CookieErrorCode.TOO_MANY_REQUESTS, "AI가 다른 코드를 보고 있어요. 잠시 뒤 다시 눌러 주세요.");
        }
        try {
            List<AlgorithmReview> old = reviews.findByProblemIdOrderByIdAsc(problemId).stream()
                .filter(r -> r.getAuthor() == null && r.getCodeId().equals(code.id())).toList();
            if (old.stream().anyMatch(r -> mark.equals(r.getCodeMark()))) return list(userId, problemId);
            count();
            AlgorithmReview review = review(problemId, draft, reviewer.review(detail.title(), detail.url(), code));
            review.setCodeMark(mark);
            reviews.save(review);
            reviews.deleteAll(old);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new CookieException(CookieErrorCode.BAD_GATEWAY);
        } catch (IOException | GeminiHttp.StatusException e) {
            log.warn("코딩테스트 AI 리뷰를 받지 못했습니다: {}", e.getClass().getSimpleName());
            throw new CookieException(CookieErrorCode.BAD_GATEWAY, "AI 리뷰를 받지 못했어요. 잠시 뒤 다시 눌러 주세요.");
        } finally {
            slots.release();
            asking.remove(code.id());
        }
        study.touch();
        return list(userId, problemId);
    }

    List<View> remove(Long userId, String pass, String from, String problemId, Long id) {
        editors.require(userId, pass, from);
        AlgorithmReview review = reviews.findById(id).filter(r -> r.getProblemId().equals(problemId)).orElseThrow(() -> new CookieException(CookieErrorCode.NOT_FOUND));
        if (!removable(review, userId)) throw new CookieException(CookieErrorCode.FORBIDDEN);
        reviews.delete(review);
        study.touch();
        return list(userId, problemId);
    }

    // 로그인하고 쓴 리뷰는 쓴 계정만 지운다
    private static boolean removable(AlgorithmReview review, Long userId) { return review.getUserId() == null || review.getUserId().equals(userId); }

    private static AlgorithmReview review(String problemId, Draft draft, String body) {
        AlgorithmReview review = new AlgorithmReview();
        review.setProblemId(problemId);
        review.setMember(draft.member());
        review.setCodeId(draft.codeId());
        review.setBody(body);
        review.setCreatedAt(Instant.now());
        return review;
    }

    private static SolutionBody.Code code(AlgorithmStudy.Detail detail, Draft draft) {
        return detail.solutions().stream().filter(s -> s.member().equals(draft.member())).flatMap(s -> s.codes().stream())
            .filter(c -> c.id().equals(draft.codeId()) && !c.text().isBlank()).findFirst().orElseThrow(() -> new CookieException(CookieErrorCode.INVALID_REQUEST));
    }

    private void count() {
        synchronized (asked) {
            Instant now = Instant.now();
            while (!asked.isEmpty() && Duration.between(asked.peekFirst(), now).compareTo(DAY) >= 0) asked.removeFirst();
            if (asked.size() >= AI_DAILY) throw new CookieException(CookieErrorCode.TOO_MANY_REQUESTS, "오늘 AI 리뷰를 다 썼어요. 내일 다시 눌러 주세요.");
            asked.addLast(now);
        }
    }

    private static String mark(SolutionBody.Code code) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(code.text().getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}

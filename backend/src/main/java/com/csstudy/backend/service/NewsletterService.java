package com.csstudy.backend.service;

import com.csstudy.backend.entity.NewsletterSubscriber;
import com.csstudy.backend.news.NewsArticle;
import com.csstudy.backend.news.NewsArticleRepository;
import com.csstudy.backend.news.NewsHidden;
import com.csstudy.backend.news.NewsSources;
import com.csstudy.backend.entity.NewsletterSubscriber.Status;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.repository.NewsletterSubscriberRepository;
import com.csstudy.backend.repository.QuestionRepository;
import com.csstudy.backend.security.DailyIpLimit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

// 학습 메일 구독: 구독 신청 → 확인 메일 → 링크를 누르면 바로 첫 편지 → 이후 정해진 시간마다 한 통씩.
// 편지는 오늘의 학습 세트(오늘의 문제 + 오늘의 CS + 기술블로그)를 1번부터 차례로 보내고, 받을 세트가 아직 없으면 웹 필수지식 편지를 보낸다.
// 무료 SMTP 한도(예: Gmail 하루 약 500통)를 넘지 않게 하루 발송 수를 제한하고, 못 보낸 사람은 다음 날 먼저 보낸다
@Slf4j
@Service
public class NewsletterService {

    // 인증 번호(메일로 보낸 6자리)의 유효 시간과 한 번호로 틀릴 수 있는 횟수, 다시 받기까지 기다릴 시간
    static final Duration CONFIRM_TTL = Duration.ofMinutes(10);
    static final int MAX_CODE_ATTEMPTS = 5;
    static final Duration RESEND_WAIT = Duration.ofSeconds(60);
    // 기술블로그는 최근 30일 안에 올라온 글만 보낸다
    static final Duration BLOG_WINDOW = Duration.ofDays(30);
    static final Duration TREND_WINDOW = Duration.ofDays(14);
    // 인증 번호 메일은 학습 메일이 쓰고 남은 하루 몫만 쓴다. 비밀번호 재설정 몫을 남기되, 구독자가 많은 날에도 CODES_PER_DAY_MIN통은 보낸다
    static final int CODES_PER_DAY_MIN = 80;
    static final int CODES_PER_DAY_SPARE = 50;
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final NewsletterSubscriberRepository subscribers;
    private final NewsletterLetter letters;
    private final NewsletterDailySets dailySets;
    private final NewsletterBasicQuestions basicQuestions;
    private final QuestionRepository questions;
    private final NewsArticleRepository articles;
    private final NewsHidden hidden;
    private final MailService mail;
    private final TransactionTemplate tx;
    private final String baseUrl;
    private final int dailyLimit;
    private final int maxSubscribers;
    private final DailyIpLimit codesPerIp;
    private final DailyIpLimit codesPerSite = new DailyIpLimit(CODES_PER_DAY_MIN);
    // 이 시각보다 먼저 발송 줄에 선 메일은 지난번 서버가 세운 것이다
    private final LocalDateTime startedAt = LocalDateTime.now(SEOUL);

    public NewsletterService(NewsletterSubscriberRepository subscribers, NewsletterLetter letters, NewsletterDailySets dailySets,
                             NewsletterBasicQuestions basicQuestions, QuestionRepository questions, NewsArticleRepository articles, MailService mail,
                             TransactionTemplate tx, NewsHidden hidden,
                             @Value("${app.base-url:http://localhost:3000}") String baseUrl,
                             @Value("${app.newsletter.daily-limit:400}") int dailyLimit,
                             @Value("${app.newsletter.max-subscribers:400}") int maxSubscribers,
                             @Value("${app.newsletter.codes-per-ip-per-day:20}") int codesPerIp) {
        this.subscribers = subscribers;
        this.hidden = hidden;
        this.letters = letters;
        this.dailySets = dailySets;
        this.basicQuestions = basicQuestions;
        this.questions = questions;
        this.articles = articles;
        this.mail = mail;
        this.tx = tx;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.dailyLimit = dailyLimit;
        this.maxSubscribers = maxSubscribers;
        this.codesPerIp = new DailyIpLimit(codesPerIp);
    }

    public boolean enabled() {
        return mail.configured();
    }

    // 로그인 없이 부르는 발송이라, 주소를 바꿔 가며 신청해도 같은 곳(IP)과 사이트 전체에서 하루에 보내는 인증 번호 수를 넘지 못하게 한다
    private void acquireCodeMail(String ip) {
        LocalDate today = LocalDate.now(SEOUL);
        int letters = (int) Math.min(dailyLimit, subscribers.countByStatus(Status.ACTIVE));
        int siteLimit = Math.max(CODES_PER_DAY_MIN, dailyLimit + CODES_PER_DAY_SPARE - letters);
        if (!codesPerIp.tryAcquire(ip, today)) throw new CookieException(CookieErrorCode.NEWSLETTER_CODE_DAILY_LIMIT);
        if (!codesPerSite.tryAcquire("site", today, siteLimit)) {
            log.warn("인증 번호 메일의 하루 전체 한도({}통)를 넘어 보내지 않았습니다", siteLimit);
            throw new CookieException(CookieErrorCode.NEWSLETTER_CODE_DAILY_LIMIT);
        }
    }

    // 이메일을 받으면 6자리 인증 번호를 메일로 보낸다. 번호를 맞게 넣어야(verify) 구독이 시작된다.
    // 같은 주소에는 60초에 한 번만 보내고, 이미 구독 중인 주소는 "이미 등록된 메일입니다"로 거절한다
    @Transactional
    public void subscribe(String rawEmail, String ip) {
        if (!enabled()) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE, "지금은 메일 서버가 준비되지 않아 구독할 수 없어요.");
        String email = EmailAccountService.normalize(rawEmail);
        NewsletterSubscriber s = subscribers.findByEmailForUpdate(email).orElse(null);
        LocalDateTime now = LocalDateTime.now(SEOUL);
        // 이미 구독 중인 주소는 인증 번호를 보내지 않고 바로 알려 준다(주소가 등록돼 있는지 화면에서 알 수 있다)
        if (s != null && s.getStatus() == Status.ACTIVE) throw new CookieException(CookieErrorCode.NEWSLETTER_ALREADY);
        if (s != null && s.getConfirmSentAt() != null && s.getConfirmSentAt().isAfter(now.minus(RESEND_WAIT))) return;
        // 구독자는 최대 maxSubscribers명. 이미 자리를 잡은(인증 번호가 유효한) 신청이면 자리를 더 쓰지 않는다
        boolean holdsSeat = s != null && s.getStatus() == Status.PENDING && s.getConfirmSentAt() != null && s.getConfirmSentAt().isAfter(now.minus(CONFIRM_TTL));
        if (!holdsSeat && subscribers.countTaken(now.minus(CONFIRM_TTL)) >= maxSubscribers) throw new CookieException(CookieErrorCode.NEWSLETTER_FULL);
        acquireCodeMail(ip);
        if (s == null) {
            s = NewsletterSubscriber.builder().email(email).status(Status.PENDING).unsubscribeKey(random()).nextIndex(0).build();
        }
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        s.setStatus(Status.PENDING);
        s.setConfirmHash(codeHash(email, code));
        s.setConfirmAttempts(0);
        s.setConfirmSentAt(now);
        subscribers.saveAndFlush(s);
        mail.send(email, "[마이쿠키] 학습 메일 인증 번호 " + code,
                "마이쿠키 학습 메일 인증 번호\n\n인증 번호: " + code
                        + "\n\n구독 창에 이 6자리 번호를 입력하면 구독이 시작돼요. 10분 동안 유효합니다."
                        + "\n구독하면 평일(월~금) 아침 8시 30분에 오늘의 문제와 관련 기술블로그를 보내 드려요."
                        + "\n\n직접 신청하지 않았다면 이 메일을 무시하세요. 번호를 입력하지 않으면 메일이 가지 않습니다.");
    }

    // 인증 번호 확인: 맞으면 구독 시작(첫 메일은 다음 아침 8시 30분 발송에 함께 나간다)
    @Transactional(noRollbackFor = CookieException.class)
    public void verify(String rawEmail, String rawCode) {
        String email = EmailAccountService.normalize(rawEmail);
        String code = rawCode == null ? "" : rawCode.trim();
        NewsletterSubscriber s = subscribers.findByEmailForUpdate(email).orElse(null);
        LocalDateTime now = LocalDateTime.now(SEOUL);
        if (s == null || s.getStatus() != Status.PENDING || s.getConfirmHash() == null || s.getConfirmSentAt() == null
                || s.getConfirmSentAt().isBefore(now.minus(CONFIRM_TTL))) {
            throw new CookieException(CookieErrorCode.NEWSLETTER_CODE_EXPIRED);
        }
        int attempts = s.getConfirmAttempts() == null ? 0 : s.getConfirmAttempts();
        if (attempts >= MAX_CODE_ATTEMPTS) throw new CookieException(CookieErrorCode.NEWSLETTER_CODE_LOCKED);
        if (!code.matches("\\d{6}") ||!MessageDigest.isEqual(codeHash(email, code).getBytes(StandardCharsets.UTF_8), s.getConfirmHash().getBytes(StandardCharsets.UTF_8))) {
            s.setConfirmAttempts(attempts + 1);
            subscribers.saveAndFlush(s);
            throw new CookieException(CookieErrorCode.NEWSLETTER_CODE_WRONG);
        }
        // 번호를 맞힌 순간에도 정원을 넘지 않게 다시 본다
        if (subscribers.countByStatus(Status.ACTIVE) >= maxSubscribers) throw new CookieException(CookieErrorCode.NEWSLETTER_FULL);
        s.setStatus(Status.ACTIVE);
        s.setConfirmHash(null);
        s.setConfirmAttempts(null);
        s.setConfirmedAt(now);
    }

    // 번호는 6자리라 그대로 해시하면 맞혀 볼 수 있으니 이메일을 섞어 저장한다(틀릴 수 있는 횟수도 제한)
    private static String codeHash(String email, String code) {
        return EmailAccountService.hash(email + ":" + code);
    }

    @Transactional
    public void confirm(String token) {
        String message = "확인 링크가 만료되었거나 이미 사용되었습니다. 다시 구독해 주세요.";
        if (token == null || token.isBlank() || token.length() > 128) throw bad(message);
        NewsletterSubscriber s = subscribers.findByConfirmHashForUpdate(EmailAccountService.hash(token.trim())).orElseThrow(() -> bad(message));
        LocalDateTime now = LocalDateTime.now(SEOUL);
        if (s.getStatus() != Status.PENDING || s.getConfirmSentAt() == null || s.getConfirmSentAt().isBefore(now.minus(CONFIRM_TTL))) {
            throw bad(message);
        }
        // 확인하는 순간에도 정원을 넘지 않게 다시 본다(신청해 둔 사이 다른 사람이 먼저 확인했을 수 있다)
        if (subscribers.countByStatus(Status.ACTIVE) >= maxSubscribers) throw new CookieException(CookieErrorCode.NEWSLETTER_FULL);
        s.setStatus(Status.ACTIVE);
        s.setConfirmHash(null);
        s.setConfirmedAt(now);
    }

    // 구독 해지 1단계: 구독 중인 주소로 6자리 번호를 보낸다. 번호를 맞게 넣어야(cancel) 해지되므로 남의 구독을 끊을 수 없다.
    // 번호 칸은 구독 확인에 쓰던 칸을 같이 쓰되, 해지용은 다른 값을 섞어 해시해 구독 인증과 섞이지 않게 한다
    @Transactional
    public void requestCancel(String rawEmail, String ip) {
        if (!enabled()) throw new CookieException(CookieErrorCode.NEWSLETTER_UNAVAILABLE);
        String email = EmailAccountService.normalize(rawEmail);
        NewsletterSubscriber s = subscribers.findByEmailForUpdate(email).orElse(null);
        if (s == null || s.getStatus() != Status.ACTIVE) throw new CookieException(CookieErrorCode.NEWSLETTER_NOT_SUBSCRIBED);
        LocalDateTime now = LocalDateTime.now(SEOUL);
        if (s.getConfirmHash() != null && s.getConfirmSentAt() != null && s.getConfirmSentAt().isAfter(now.minus(RESEND_WAIT))) return;
        acquireCodeMail(ip);
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        s.setConfirmHash(cancelHash(email, code));
        s.setConfirmAttempts(0);
        s.setConfirmSentAt(now);
        subscribers.saveAndFlush(s);
        mail.send(email, "[마이쿠키] 학습 메일 구독 해지 인증 번호 " + code,
                "마이쿠키 학습 메일 구독 해지 인증 번호\n\n인증 번호: " + code
                        + "\n\n구독 해지 창에 이 6자리 번호를 입력하면 바로 해지되고, 이메일 주소도 지워져요. 10분 동안 유효합니다."
                        + "\n\n직접 요청하지 않았다면 이 메일을 무시하세요. 번호를 입력하지 않으면 구독은 그대로 이어집니다.");
    }

    // 구독 해지 2단계: 번호가 맞으면 이메일을 포함한 구독 기록을 바로 지운다
    @Transactional(noRollbackFor = CookieException.class)
    public void cancel(String rawEmail, String rawCode) {
        String email = EmailAccountService.normalize(rawEmail);
        String code = rawCode == null ? "" : rawCode.trim();
        NewsletterSubscriber s = subscribers.findByEmailForUpdate(email).orElse(null);
        LocalDateTime now = LocalDateTime.now(SEOUL);
        if (s == null || s.getStatus() != Status.ACTIVE || s.getConfirmHash() == null || s.getConfirmSentAt() == null
                || s.getConfirmSentAt().isBefore(now.minus(CONFIRM_TTL))) {
            throw new CookieException(CookieErrorCode.NEWSLETTER_CODE_EXPIRED);
        }
        int attempts = s.getConfirmAttempts() == null ? 0 : s.getConfirmAttempts();
        if (attempts >= MAX_CODE_ATTEMPTS) throw new CookieException(CookieErrorCode.NEWSLETTER_CODE_LOCKED);
        if (!code.matches("\\d{6}") || !MessageDigest.isEqual(cancelHash(email, code).getBytes(StandardCharsets.UTF_8), s.getConfirmHash().getBytes(StandardCharsets.UTF_8))) {
            s.setConfirmAttempts(attempts + 1);
            subscribers.saveAndFlush(s);
            throw new CookieException(CookieErrorCode.NEWSLETTER_CODE_WRONG);
        }
        subscribers.delete(s);
    }

    private static String cancelHash(String email, String code) {
        return EmailAccountService.hash("cancel:" + email + ":" + code);
    }

    @Transactional
    public void unsubscribe(String key) {
        if (key == null || key.isBlank()) throw bad("수신 거부 링크가 올바르지 않습니다.");
        NewsletterSubscriber s = subscribers.findByUnsubscribeKey(key.trim()).orElseThrow(() -> bad("수신 거부 링크가 올바르지 않습니다."));
        // 개인정보는 필요한 동안만: 수신 거부하면 이메일을 포함한 구독 기록을 바로 지운다
        subscribers.delete(s);
    }

    // 확인 링크를 누르지 않은 신청(이메일 주소)은 링크가 만료되면 지운다. 매일 새벽에 정리
    @Scheduled(cron = "0 40 4 * * *", zone = "Asia/Seoul")
    @Transactional
    public int purgeUnconfirmed() {
        int removed = subscribers.deleteUnconfirmedBefore(LocalDateTime.now(SEOUL).minus(CONFIRM_TTL));
        if (removed > 0) log.info("확인되지 않은 학습 메일 신청 {}건 삭제", removed);
        return removed;
    }

    // 평일(월~금) 아침 8시 30분(한국 시간). 야간(21시~8시) 발송은 별도 동의가 필요해 피한다
    @Scheduled(cron = "${app.newsletter.cron:0 30 8 * * MON-FRI}", zone = "Asia/Seoul")
    public void scheduled() {
        if (enabled()) sendDue(LocalDate.now(SEOUL));
    }

    // 아침 발송에서 실패해 되감긴 학습 메일을 한 번 더 시도한다(평일 10시)
    @Scheduled(cron = "${app.newsletter.retry-cron:0 0 10 * * MON-FRI}", zone = "Asia/Seoul")
    public void retryFailed() {
        if (enabled()) sendDue(LocalDate.now(SEOUL));
    }

    // 학습 메일 발송 결과를 받는다. 성공하면 연속 실패 횟수를 0으로, 실패하면 보낸 것으로 처리하지 않고 되감아 다시 보낼 수 있게 한다
    @EventListener
    public void onMailDelivery(MailDelivery delivery) {
        String subject = delivery.subject();
        boolean daily = subject.startsWith("[마이쿠키] 오늘의 학습 #");
        boolean fallback = subject.contains("웹 필수지식") && subject.startsWith("[마이쿠키]");
        if (!daily && !fallback) return;
        try {
            tx.executeWithoutResult(status -> subscribers.findByEmailForUpdate(delivery.to()).ifPresent(s -> {
                if (s.getStatus() != Status.ACTIVE) return;
                s.setLetterPendingAt(null);
                if (!delivery.failed()) { s.setDeliveryFailures(null); return; }
                int failures = (s.getDeliveryFailures() == null ? 0 : s.getDeliveryFailures()) + 1;
                s.setDeliveryFailures(failures);
                // 되감기: 못 받은 세트(또는 웹 필수지식 순번)를 그대로 두고, 3번 연속 실패하면 오늘은 더 시도하지 않는다
                if (daily) {
                    java.util.regex.Matcher m = java.util.regex.Pattern.compile("#(\\d+)").matcher(subject);
                    if (m.find()) s.setSetsSent(Integer.parseInt(m.group(1)) - 1);
                } else {
                    s.setNextIndex(Math.floorMod(s.getNextIndex() - 1, letters.size()));
                }
                if (failures < 3) s.setLastSentOn(null);
            }));
        } catch (RuntimeException e) {
            log.warn("학습 메일 발송 결과를 반영하지 못했습니다: {}", e.getClass().getSimpleName());
        }
    }

    /** 오늘 받을 차례인 구독자에게 보낸다. 보낸 수를 돌려준다. */
    public int sendDue(LocalDate today) {
        int sent = 0;
        java.util.Set<Long> handled = new java.util.HashSet<>();
        while (sent < dailyLimit) {
            int batch = Math.min(50, dailyLimit - sent);
            // 한 명씩 잠그고 처리해 서버가 여러 대여도 같은 사람에게 두 번 보내지 않는다
            List<Outgoing> letters = tx.execute(status -> {
                List<NewsletterSubscriber> due = subscribers.dueOn(today, PageRequest.of(0, batch));
                List<Outgoing> out = new ArrayList<>();
                for (NewsletterSubscriber candidate : due) {
                    NewsletterSubscriber s = subscribers.findByEmailForUpdate(candidate.getEmail()).orElse(null);
                    if (s == null || s.getStatus() != Status.ACTIVE || today.equals(s.getLastSentOn()) || !handled.add(s.getId())) continue;
                    out.add(prepare(s, today));
                }
                return out;
            });
            if (letters == null || letters.isEmpty()) break;
            // 보낸 기록이 저장된 뒤에 발송 줄에 세운다(저장이 취소됐는데 메일만 나가 두 번 가는 일이 없게)
            letters.forEach(this::dispatch);
            sent += letters.size();
        }
        if (sent > 0) log.info("학습 메일 {}통 발송", sent);
        return sent;
    }

    // 서버가 뜨면, 지난번에 꺼지면서 발송 줄에 남아 사라진 학습 메일을 이어서 보낸다
    @EventListener(ApplicationReadyEvent.class)
    public void resumeOnStart() {
        try {
            if (enabled() && dailyLimit > 0) resumeInterrupted(LocalDateTime.now(SEOUL));
        } catch (RuntimeException e) {
            log.warn("중단된 학습 메일을 이어서 보내지 못했습니다: {}", e.getClass().getSimpleName());
        }
    }

    /** 결과가 남지 않은 메일의 세트 번호를 되돌린다. 오늘 보내던 것이면 바로 다시 보내고(밤에는 보내지 않는다), 아니면 다음 발송 때 나간다. 다시 보낸 수를 돌려준다. */
    public int resumeInterrupted(LocalDateTime now) {
        boolean daytime = now.getHour() >= 8 && now.getHour() < 21;
        int sent = 0;
        for (String email : subscribers.letterPendingBefore(startedAt)) {
            Outgoing letter = tx.execute(status -> {
                NewsletterSubscriber s = subscribers.findByEmailForUpdate(email).orElse(null);
                if (s == null || s.getLetterPendingAt() == null || !s.getLetterPendingAt().isBefore(startedAt)) return null;
                boolean today = now.toLocalDate().equals(s.getLastSentOn());
                s.setLetterPendingAt(null);
                s.setLastSentOn(null);
                s.setSetsSent(Math.max(0, (s.getSetsSent() == null ? 0 : s.getSetsSent()) - 1));
                return today && daytime && s.getStatus() == Status.ACTIVE ? prepare(s, now.toLocalDate()) : null;
            });
            if (letter == null) continue;
            dispatch(letter);
            sent++;
        }
        if (sent > 0) log.info("재시작으로 중단된 학습 메일 {}통을 이어서 보냈습니다", sent);
        return sent;
    }

    private record Outgoing(String email, NewsletterLetter.Letter letter, String unsubscribeUrl) {}

    private void dispatch(Outgoing out) {
        boolean durable = mail.send(out.email(), out.letter().subject(), out.letter().text(), out.letter().html(), out.unsubscribeUrl());
        // Kafka에 맡긴 메일은 재시작해도 소비자가 이어서 보내므로, 여기서 다시 보내지 않게 표시를 지운다
        if (durable) tx.executeWithoutResult(status -> subscribers.findByEmailForUpdate(out.email()).ifPresent(s -> s.setLetterPendingAt(null)));
    }

    // 보낼 편지를 만들고 보낸 것으로 적는다. 실제 발송은 커밋한 뒤에 한다
    private Outgoing prepare(NewsletterSubscriber s, LocalDate today) {
        String unsubscribeUrl = baseUrl + "/newsletter/unsubscribe?key=" + s.getUnsubscribeKey();
        int day = (s.getSetsSent() == null ? 0 : s.getSetsSent()) + 1;
        NewsletterBasicQuestions.BasicQuestion question = basicQuestions.forDay(day);
        NewsletterDailySets.DailySet set = dailySets.find(day).orElse(null);
        NewsletterLetter.Letter letter = letters.buildDaily(day, question, questionUrl(question), practice(s, question, set),
                trend(day), set == null ? null : baseUrl + "/daily/" + day, baseUrl, unsubscribeUrl);
        s.setSetsSent(day);
        s.setLastSentOn(today);
        s.setLetterPendingAt(LocalDateTime.now(SEOUL));
        return new Outgoing(s.getEmail(), letter, unsubscribeUrl);
    }

    // 실무 사례: 1) 제목에 오늘 질문의 낱말이 들어간 기술블로그 글 2) 그날 세트에 정해 둔 글 3) 이 구독자가 받은 글 다음에 수집된 글.
    // 숨긴 글(NEWS_HIDDEN)은 건너뛴다
    private NewsletterLetter.Reading practice(NewsletterSubscriber s, NewsletterBasicQuestions.BasicQuestion question, NewsletterDailySets.DailySet set) {
        NewsArticle matched = null;
        List<String> techKeys = NewsSources.keys(NewsSources.Kind.TECH);
        for (String word : question.blogKeywords()) {
            for (NewsArticle a : articles.findBySourceKeyInAndTitleContaining(techKeys, word, PageRequest.of(0, 5))) {
                if (hidden.hides(a)) continue;
                if (matched == null || a.getPublishedAt().isAfter(matched.getPublishedAt())) matched = a;
                break;
            }
        }
        if (matched != null) return NewsletterLetter.Reading.of(matched);
        NewsletterDailySets.Blog fixed = set == null ? null : set.blog();
        if (fixed != null && !hidden.hides(null, fixed.company(), fixed.url())) return NewsletterLetter.Reading.of(fixed).unrelated();
        NewsArticle next = nextBlog(s);
        if (next == null) return null;
        s.setLastBlogArticleId(next.getId());
        return NewsletterLetter.Reading.of(next).unrelated();
    }

    // 기업이 주목하는 기술과 사업: 최근 2주 안의 뉴스룸 글 중 하나. 날마다 회사를 돌아가며 고르고, 그 회사 글이 없으면 가장 최근 글
    NewsletterLetter.Reading trend(int day) {
        List<NewsArticle> recent = articles.findTop40BySourceKeyInAndPublishedAtAfterOrderByPublishedAtDesc(
                NewsSources.keys(NewsSources.Kind.NEWSROOM), Instant.now().minus(TREND_WINDOW));
        recent = recent.stream().filter(a -> !hidden.hides(a)).toList();
        if (recent.isEmpty()) return null;
        List<String> companies = NewsSources.companies(NewsSources.Kind.NEWSROOM);
        String company = companies.get(Math.floorMod(day, companies.size()));
        NewsArticle pick = recent.stream().filter(a -> company.equals(a.getCompany())).findFirst().orElse(recent.get(0));
        return NewsletterLetter.Reading.of(pick);
    }

    // 오늘의 질문의 전체 답을 볼 사이트 주소. 문제를 못 찾으면 과목 목록으로 보낸다
    private String questionUrl(NewsletterBasicQuestions.BasicQuestion basic) {
        if (basicQuestions.isReplacement(basic)) return baseUrl + "/backend-interview";
        return questions.findFirstByTitleAndCategorySlug(basic.title(), basic.category())
                .map(q -> baseUrl + "/question/" + q.getId())
                .orElse(baseUrl + "/category/" + basic.category());
    }

    // 크롤링해 둔 기업 블로그 글 중 이 구독자가 받은 글 다음에 수집된 최근 글. 새 글이 없으면 보내지 않는다(같은 글 되풀이 금지)
    // 숨긴 글(NEWS_HIDDEN)은 건너뛰고 다음 글을 본다
    private NewsArticle nextBlog(NewsletterSubscriber s) {
        long after = s.getLastBlogArticleId() == null ? 0 : s.getLastBlogArticleId();
        Instant since = Instant.now().minus(BLOG_WINDOW);
        for (int i = 0; i < 50; i++) {
            NewsArticle a = articles.findFirstByIdGreaterThanAndPublishedAtAfterOrderByIdAsc(after, since).orElse(null);
            if (a == null || !hidden.hides(a)) return a;
            after = a.getId();
        }
        return null;
    }

    private static String random() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static CookieException bad(String message) {
        return new CookieException(CookieErrorCode.INVALID_REQUEST, message);
    }
}

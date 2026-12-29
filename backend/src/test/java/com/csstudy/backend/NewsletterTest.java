package com.csstudy.backend;

import com.csstudy.backend.entity.NewsletterDailySet;
import com.csstudy.backend.entity.NewsletterSubscriber;
import com.csstudy.backend.news.NewsArticle;
import com.csstudy.backend.news.NewsArticleRepository;
import com.csstudy.backend.repository.NewsletterDailySetRepository;
import com.csstudy.backend.repository.NewsletterSubscriberRepository;
import com.csstudy.backend.service.MailService;
import com.csstudy.backend.repository.NewsletterConceptRepository;
import com.csstudy.backend.service.NewsletterBasicQuestions;
import com.csstudy.backend.service.NewsletterConcepts;
import com.csstudy.backend.service.NewsletterDailySets;
import com.csstudy.backend.service.NewsletterLetter;
import com.csstudy.backend.service.NewsletterService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.AdditionalMatchers.and;
import static org.mockito.AdditionalMatchers.not;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NewsletterTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired NewsletterLetter letters;
    @Autowired NewsletterBasicQuestions basicQuestions;
    @Autowired NewsletterService newsletter;
    @Autowired NewsletterSubscriberRepository subscribers;
    @Autowired NewsletterDailySets dailySets;
    @Autowired NewsletterDailySetRepository dailySetRows;
    @Autowired NewsArticleRepository articles;
    @Autowired NewsletterConcepts concepts;
    @Autowired NewsletterConceptRepository conceptRows;
    @MockitoBean MailService mail;

    @BeforeEach
    void mailServerReady() {
        when(mail.configured()).thenReturn(true);
    }

    private ResultActions postJson(String path, Map<String, ?> body) throws Exception {
        return mvc.perform(post("/api/v1/newsletter/" + path).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    // 메일로 간 가장 최근 6자리 인증 번호
    private String codeFor(String email) {
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(mail, atLeastOnce()).send(eq(email), contains("인증 번호"), body.capture());
        Matcher m = Pattern.compile("인증 번호: (\\d{6})").matcher(body.getValue());
        assertThat(m.find()).isTrue();
        return m.group(1);
    }

    private void subscribed(String email) throws Exception {
        postJson("subscribe", Map.of("email", email)).andExpect(status().isOk());
        postJson("verify", Map.of("email", email, "code", codeFor(email))).andExpect(status().isOk());
    }

    @Test
    void everyLetterIsAtLeastFiftyLinesWithAStudyButton() {
        assertThat(letters.size()).isGreaterThanOrEqualTo(50);
        for (int i = 0; i < letters.size(); i++) {
            NewsletterLetter.Letter letter = letters.build(i, "https://mycookie.dev", "https://mycookie.dev/newsletter/unsubscribe?key=k");
            long lines = Arrays.stream(letter.text().split("\n")).filter(l -> !l.isBlank()).count();
            assertThat(lines).as("letter %d (%s)", i, letter.subject()).isGreaterThanOrEqualTo(50);
            assertThat(letter.text()).contains("문제 풀러 가기: https://mycookie.dev/web-essentials#web-").contains("수신 거부");
            assertThat(letter.html()).contains("문제 풀러 가기").contains("href=\"https://mycookie.dev/web-essentials#web-")
                    .doesNotContain("**").doesNotContain("<script");
        }
    }

    @Test
    void verifyingStartsTheSubscriptionButTheFirstLetterWaitsForMorning() throws Exception {
        subscribed("reader@example.com");
        // 인증하는 순간에는 학습 메일을 보내지 않는다(인증 번호 메일만 간다)
        verify(mail, never()).send(eq("reader@example.com"), startsWith("[마이쿠키] 오늘의 학습"), anyString(), anyString(), anyString());
        NewsletterSubscriber s = subscriber("reader@example.com");
        assertThat(s.getStatus()).isEqualTo(NewsletterSubscriber.Status.ACTIVE);
        assertThat(s.getSetsSent()).isNull();
        assertThat(s.getLastSentOn()).isNull();

        // 다음 아침 발송(8시 30분)에 1번 세트가 간다
        newsletter.sendDue(LocalDate.now().plusDays(1));
        verify(mail).send(eq("reader@example.com"), startsWith("[마이쿠키] 오늘의 학습 #1"), contains("/daily/1"), contains("<a href"), contains("/newsletter/unsubscribe?key="));
        assertThat(subscriber("reader@example.com").getSetsSent()).isEqualTo(1);
        // 예전에 보낸 확인 링크가 잘못되면 거절한다
        postJson("confirm", Map.of("token", "nope")).andExpect(status().isBadRequest());
    }

    @Test
    void wrongOrExpiredCodesAreRefusedAndTooManyWrongTriesLockTheCode() throws Exception {
        postJson("subscribe", Map.of("email", "code@example.com")).andExpect(status().isOk());
        String code = codeFor("code@example.com");
        String wrong = code.equals("000000") ? "111111" : "000000";
        // 번호가 아닌 값, 틀린 번호
        postJson("verify", Map.of("email", "code@example.com", "code", "12ab")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_CODE_WRONG"));
        postJson("verify", Map.of("email", "code@example.com", "code", wrong)).andExpect(status().isBadRequest());
        // 틀린 횟수가 쌓이면 맞는 번호도 막고 새 번호를 받게 한다
        for (int i = 0; i < 3; i++) postJson("verify", Map.of("email", "code@example.com", "code", wrong)).andExpect(status().isBadRequest());
        postJson("verify", Map.of("email", "code@example.com", "code", code)).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_CODE_LOCKED"));
        assertThat(subscriber("code@example.com").getStatus()).isEqualTo(NewsletterSubscriber.Status.PENDING);

        // 번호를 받은 적 없는 주소와 만료된 번호
        postJson("verify", Map.of("email", "nobody@example.com", "code", "123456")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_CODE_EXPIRED"));
        NewsletterSubscriber s = subscriber("code@example.com");
        s.setConfirmSentAt(java.time.LocalDateTime.now().minusMinutes(11));
        subscribers.save(s);
        postJson("verify", Map.of("email", "code@example.com", "code", code)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_CODE_EXPIRED"));
    }

    @Test
    void codeCanBeResentOnlyAfterAMinuteAndAnActiveAddressIsToldItIsAlreadyRegistered() throws Exception {
        postJson("subscribe", Map.of("email", "resend@example.com")).andExpect(status().isOk());
        postJson("subscribe", Map.of("email", "resend@example.com")).andExpect(status().isOk());
        verify(mail, times(1)).send(eq("resend@example.com"), contains("인증 번호"), anyString());

        NewsletterSubscriber s = subscriber("resend@example.com");
        s.setConfirmSentAt(java.time.LocalDateTime.now().minusMinutes(2));
        subscribers.save(s);
        postJson("subscribe", Map.of("email", "resend@example.com")).andExpect(status().isOk());
        verify(mail, times(2)).send(eq("resend@example.com"), contains("인증 번호"), anyString());
        postJson("verify", Map.of("email", "resend@example.com", "code", codeFor("resend@example.com"))).andExpect(status().isOk());

        // 이미 구독 중이면 번호를 보내지 않고 "이미 등록된 메일입니다"로 알려 준다
        clearInvocations(mail);
        postJson("subscribe", Map.of("email", "resend@example.com")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_ALREADY"))
                .andExpect(jsonPath("$.error").value("이미 등록된 메일입니다."));
        verify(mail, never()).send(eq("resend@example.com"), anyString(), anyString());
    }

    @Test
    void dailySetsGoInOrderAndNeverRepeat() throws Exception {
        subscribed("order@example.com");
        LocalDate day = LocalDate.now().plusDays(90);
        clearInvocations(mail);
        // 첫 발송은 1번, 다음 날에는 2번 세트
        newsletter.sendDue(day);
        verify(mail).send(eq("order@example.com"), startsWith("[마이쿠키] 오늘의 학습 #1 |"), anyString(), anyString(), anyString());
        newsletter.sendDue(day.plusDays(1));
        verify(mail).send(eq("order@example.com"), startsWith("[마이쿠키] 오늘의 학습 #2 |"), anyString(), anyString(), anyString());
        assertThat(subscriber("order@example.com").getSetsSent()).isEqualTo(2);

        // 기존 30세트를 마친 구독자는 31번부터 이어서 받는다
        NewsletterSubscriber s = subscriber("order@example.com");
        s.setSetsSent(30);
        subscribers.save(s);
        clearInvocations(mail);
        newsletter.sendDue(day.plusDays(2));
        newsletter.sendDue(day.plusDays(2));
        verify(mail, times(1)).send(eq("order@example.com"), startsWith("[마이쿠키] 오늘의 학습 #31 |"),
                contains("/daily/31"), contains("/daily/31"), anyString());
        assertThat(subscriber("order@example.com").getSetsSent()).isEqualTo(31);

        s = subscriber("order@example.com");
        s.setSetsSent(59);
        subscribers.save(s);
        newsletter.sendDue(day.plusDays(3));
        verify(mail).send(eq("order@example.com"), startsWith("[마이쿠키] 오늘의 학습 #60 |"),
                contains("/daily/60"), contains("/daily/60"), anyString());
        // 실무 문제 세트를 다 받은 뒤에도 면접 질문 메일은 이어진다(실무 문제 링크만 빠진다)
        clearInvocations(mail);
        newsletter.sendDue(day.plusDays(4));
        verify(mail).send(eq("order@example.com"), startsWith("[마이쿠키] 오늘의 학습 #61 |"), not(contains("4지선다")), anyString(), anyString());
        assertThat(subscriber("order@example.com").getSetsSent()).isEqualTo(61);
    }

    @Test
    void setWithoutItsOwnBlogUsesTheNextCollectedArticle() throws Exception {
        NewsArticle a = article("blog-a"), b = article("blog-b");
        NewsletterDailySets.DailySet first = dailySets.find(1).orElseThrow();
        dailySetRows.save(NewsletterDailySet.builder().dayNo(61).content(json.writeValueAsString(
                new NewsletterDailySets.DailySet(61, "글이 정해지지 않은 주제", first.question(), null, null, null, null))).build());
        dailySetRows.save(NewsletterDailySet.builder().dayNo(62).content(json.writeValueAsString(
                new NewsletterDailySets.DailySet(62, "글이 정해지지 않은 주제 2", first.question(), null, null, null, null))).build());
        subscribed("blog@example.com");
        NewsletterSubscriber s = subscriber("blog@example.com");
        assertThat(s.getLastBlogArticleId()).as("세트에 글이 정해져 있으면 수집 글을 쓰지 않는다").isNull();
        s.setSetsSent(60);
        subscribers.save(s);

        clearInvocations(mail);
        newsletter.sendDue(LocalDate.now().plusDays(120));
        Long firstId = subscriber("blog@example.com").getLastBlogArticleId();
        assertThat(firstId).isNotNull();
        String firstUrl = articles.findById(firstId).orElseThrow().getUrl();
        verify(mail).send(eq("blog@example.com"), startsWith("[마이쿠키] 오늘의 학습 #61"), contains(firstUrl), contains("href=\"" + firstUrl + "\""), anyString());

        // 다음 날에는 그다음에 수집된 글(같은 글 되풀이 금지)
        newsletter.sendDue(LocalDate.now().plusDays(121));
        assertThat(subscriber("blog@example.com").getLastBlogArticleId()).isGreaterThan(firstId);
        dailySetRows.delete(dailySetRows.findByDayNo(61).orElseThrow());
        dailySetRows.delete(dailySetRows.findByDayNo(62).orElseThrow());
        articles.deleteAll(java.util.List.of(a, b));
    }

    @Test
    void dailyLetterHasInterviewQuestionThenCompanyPracticeThenCompanyTrend() throws Exception {
        NewsletterBasicQuestions.BasicQuestion q = basicQuestions.forDay(1);
        NewsletterLetter.Reading practice = new NewsletterLetter.Reading("배민", "실무 글", "https://techblog.woowahan.com/1", "2026.12.01", "실무 글 요약", "우아한형제들 기술 블로그");
        NewsletterLetter.Reading trend = new NewsletterLetter.Reading("SK텔레콤", "새 사업 소식", "https://news.sktelecom.com/1", "2026.12.15", "사업 요약", "SK텔레콤 뉴스룸");
        NewsletterLetter.Letter letter = letters.buildDaily(1, q, "https://mycookie.dev/question/7", practice, trend,
                "https://mycookie.dev/daily/1", "https://mycookie.dev", "https://mycookie.dev/newsletter/unsubscribe?key=k");
        String text = letter.text();
        assertThat(letter.subject()).isEqualTo("[마이쿠키] 오늘의 학습 #1 | " + q.title());
        // 1. 면접 질문 → 30초 답변 → 설명 → 자주 하는 실수 → 꼬리질문 → 2. 실무 사례 → 3. 기업 소식 → 실무 문제 링크
        int question = text.indexOf("[1. 오늘의 면접 질문]\n" + q.question());
        int answer = text.indexOf("[30초 답변]");
        int detail = text.indexOf("[조금 더 자세히]");
        int pitfall = text.indexOf("[자주 하는 실수]");
        int follow = text.indexOf("[꼬리질문 연습]");
        int second = text.indexOf("==== 2. 실무에서는 이렇게: 배민 ====");
        int third = text.indexOf("==== 3. 기업이 주목하는 기술과 사업: SK텔레콤 ====");
        int quiz = text.indexOf("오늘의 실무 문제(4지선다) 풀고 5문제 더 풀기: https://mycookie.dev/daily/1");
        assertThat(question).isPositive();
        assertThat(java.util.List.of(question, answer, detail, pitfall, follow, second, third, quiz)).isSorted().doesNotContain(-1);
        assertThat(text).contains(q.shortAnswer(), q.pitfall(), q.followUps().get(0).q(), "https://mycookie.dev/question/7",
                "실무 글 (2026.12.01): https://techblog.woowahan.com/1", "새 사업 소식 (2026.12.15): https://news.sktelecom.com/1", "수신 거부");
        assertThat(letter.html()).contains("href=\"https://techblog.woowahan.com/1\"", "href=\"https://news.sktelecom.com/1\"")
                .doesNotContain("**").doesNotContain("<script");

        // 실무 사례와 기업 소식이 없으면 그 칸을 건너뛰고, 그날 실무 문제가 없으면 링크도 뺀다
        String bare = letters.buildDaily(70, basicQuestions.forDay(70), "https://mycookie.dev/category/java", null, null, null,
                "https://mycookie.dev", "https://mycookie.dev/newsletter/unsubscribe?key=k").text();
        assertThat(bare).contains("[1. 오늘의 면접 질문]").doesNotContain("====").doesNotContain("4지선다");
    }

    @Test
    void writtenQuestionsComeFirstAndEveryLetterTakesThreeToFiveMinutes() throws Exception {
        // 메일용 설명을 쓴 질문(백엔드 신입 면접에 자주 나오는 질문)이 1일부터 순서대로 나온다
        assertThat(basicQuestions.forDay(1).file()).isEqualTo("spring/15-dependency-injection.md");
        assertThat(basicQuestions.forDay(2).file()).isEqualTo("database/08-transaction.md");
        assertThat(basicQuestions.forDay(1).question()).contains("배포 직후");
        assertThat(basicQuestions.forDay(2).question()).contains("타임아웃");
        assertThat(basicQuestions.forDay(24).title()).isEqualTo("502와 504 장애 추적");
        assertThat(basicQuestions.forDay(25).title()).isEqualTo("요청 스레드 풀 고갈");
        assertThat(basicQuestions.forDay(26).title()).isEqualTo("커서 페이지네이션");
        assertThat(basicQuestions.forDay(27).title()).isEqualTo("기존 API 계약을 지키는 서비스 분리");
        assertThat(basicQuestions.forDay(35).title()).isEqualTo("정규화(Normalization)");
        assertThat(basicQuestions.forDay(86).title()).isEqualTo("교체 가능한 파일 저장소와 장애 복구");
        assertThat(basicQuestions.forDay(87)).isEqualTo(basicQuestions.forDay(1));
        assertThat(basicQuestions.size()).isGreaterThanOrEqualTo(80);
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (int day = 1; day <= basicQuestions.size(); day++) assertThat(seen.add(basicQuestions.forDay(day).file())).as("%d일 질문이 겹침", day).isTrue();

        NewsletterLetter.Reading practice = new NewsletterLetter.Reading("토스", "실무 글 제목", "https://toss.tech/a", "2026.11.20",
                "결제 서버에서 이 개념을 어떻게 썼는지 정리한 글로, 장애를 겪고 구조를 바꾼 과정이 나옵니다.", "토스 기술 블로그");
        NewsletterLetter.Reading trend = new NewsletterLetter.Reading("삼성전자", "새 기술 발표", "https://news.samsung.com/kr/a", "2026.12.15",
                "새로 발표한 기술과 사업 방향을 소개하는 글로, 어떤 시장을 노리는지 설명합니다.", "삼성전자 뉴스룸");
        for (int day = 1; day <= 20; day++) {
            NewsletterBasicQuestions.BasicQuestion q = basicQuestions.forDay(day);
            assertThat(q.pitfall()).as("%d일 자주 하는 실수", day).isNotBlank();
            assertThat(q.followUps()).as("%d일 꼬리질문", day).hasSizeGreaterThanOrEqualTo(2);
            assertThat(q.blogKeywords()).as("%d일 실무 사례 낱말", day).isNotEmpty();
            String text = letters.buildDaily(day, q, "https://mycookie.dev/question/1", practice, trend, null,
                    "https://mycookie.dev", "https://mycookie.dev/newsletter/unsubscribe?key=k").text();
            // 빠르게 정독해 3~5분: 주소와 공백을 뺀 글자 수로 1,200~2,600자(1분에 450~550자 기준)
            int chars = text.replaceAll("https?://\\S+", "").replaceAll("\\s", "").length();
            assertThat(chars).as("%d일 메일 글자 수", day).isBetween(1200, 2600);
            assertThat(text).as("%d일 가운데점", day).doesNotContain("·");
        }

        // 환경변수 NEWSLETTER_SAMPLE=폴더 로 실행하면 실제 메일 본문을 파일로 남겨 눈으로 확인할 수 있다
        String sample = System.getenv("NEWSLETTER_SAMPLE");
        if (sample != null) {
            java.nio.file.Path dir = java.nio.file.Path.of(sample);
            java.nio.file.Files.createDirectories(dir);
            for (int day : new int[]{1, 2, 5}) {
                NewsletterLetter.Letter l = letters.buildDaily(day, basicQuestions.forDay(day), "https://mycookie.dev/question/1", practice, trend,
                        "https://mycookie.dev/daily/" + day, "https://mycookie.dev", "https://mycookie.dev/newsletter/unsubscribe?key=k");
                java.nio.file.Files.writeString(dir.resolve("day" + day + ".html"), l.html());
                java.nio.file.Files.writeString(dir.resolve("day" + day + ".txt"), l.subject() + "\n\n" + l.text());
            }
        }
    }

    @Test
    void practiceIsATechBlogPostAboutTheQuestionAndTrendIsARecentNewsroomPost() throws Exception {
        NewsArticle old = articles.save(NewsArticle.builder().sourceKey("woowahan").company("배민").sourceName("우아한형제들 기술 블로그")
                .urlHash("tx-old" + System.nanoTime()).url("https://techblog.woowahan.com/tx-old").title("트랜잭션 격리 수준 정리")
                .publishedAt(Instant.now().minusSeconds(86400L * 400)).fetchedAt(Instant.now()).build());
        NewsArticle fresh = articles.save(NewsArticle.builder().sourceKey("toss").company("토스").sourceName("토스 기술 블로그")
                .urlHash("tx-new" + System.nanoTime()).url("https://toss.tech/tx-new").title("결제에서 @Transactional을 다시 보다")
                .publishedAt(Instant.now().minusSeconds(86400L * 3)).fetchedAt(Instant.now()).build());
        NewsArticle news = articles.save(NewsArticle.builder().sourceKey("sktelecom").company("SK텔레콤").sourceName("SK텔레콤 뉴스룸")
                .urlHash("trend" + System.nanoTime()).url("https://news.sktelecom.com/trend").title("새 사업 발표")
                .publishedAt(Instant.now().minusSeconds(86400L)).fetchedAt(Instant.now()).build());
        subscribed("practice@example.com");
        NewsletterSubscriber s = subscriber("practice@example.com");
        s.setSetsSent(1); // 다음은 2일: 트랜잭션 질문
        subscribers.save(s);
        clearInvocations(mail);
        newsletter.sendDue(LocalDate.now().plusDays(200));
        // 질문 낱말이 제목에 들어간 기술블로그 글 중 가장 최근 글, 그리고 최근 뉴스룸 글
        verify(mail).send(eq("practice@example.com"), startsWith("[마이쿠키] 오늘의 학습 #2 |"),
                and(contains("https://toss.tech/tx-new"), contains("https://news.sktelecom.com/trend")), anyString(), anyString());
        verify(mail, never()).send(eq("practice@example.com"), anyString(), contains("https://techblog.woowahan.com/tx-old"), anyString(), anyString());
        articles.deleteAll(java.util.List.of(old, fresh, news));
    }

    @Test
    void allSixtySetsHaveConceptsStoredInTheDatabase() throws Exception {
        java.util.Set<String> slugs = new java.util.HashSet<>();
        for (int day = 1; day <= 60; day++) {
            NewsletterDailySets.DailySet set = dailySets.find(day).orElseThrow();
            assertThat(set.concepts()).as("%d번 세트의 개념", day).isNotNull().hasSizeBetween(2, 5);
            java.util.List<NewsletterConcepts.Concept> found = concepts.findAll(set.concepts());
            assertThat(found).as("%d번 세트의 개념이 DB에 모두 있다", day).hasSameSizeAs(set.concepts());
            for (NewsletterConcepts.Concept c : found) {
                assertThat(c.summary()).isNotBlank().hasSizeLessThanOrEqualTo(120);
                assertThat(c.body()).isNotEmpty();
                assertThat(c.deeper()).isNotEmpty();
                assertThat(c.sources()).isNotEmpty().allSatisfy(s -> assertThat(s.url()).startsWith("https://"));
                slugs.add(c.slug());
            }
        }
        assertThat(conceptRows.count()).isEqualTo(slugs.size());
        // 다시 넣어도 개념마다 한 줄
        concepts.seed();
        concepts.seed();
        assertThat(conceptRows.count()).isEqualTo(slugs.size());
    }

    @Test
    void conceptPageApiReturnsDetailsAndWhereItAppeared() throws Exception {
        mvc.perform(get("/api/v1/concepts/mysql-user-lock"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.term").value("MySQL 사용자 락(GET_LOCK)"))
                .andExpect(jsonPath("$.summary").isNotEmpty())
                .andExpect(jsonPath("$.body[0]").isNotEmpty())
                .andExpect(jsonPath("$.deeper[0]").isNotEmpty())
                .andExpect(jsonPath("$.sources[0].url").value(org.hamcrest.Matchers.startsWith("https://")))
                .andExpect(jsonPath("$.sets[0].day").value(1))
                .andExpect(jsonPath("$.related[*].slug").value(org.hamcrest.Matchers.hasItem("connection-pool")));
        // 여러 세트에 나온 개념은 모두 알려 준다
        mvc.perform(get("/api/v1/concepts/connection-pool"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sets[*].day").value(org.hamcrest.Matchers.contains(1, 2)));
        mvc.perform(get("/api/v1/concepts/no-such-concept"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_CONCEPT_NOT_FOUND"));
        mvc.perform(get("/api/v1/concepts/Bad_Slug"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_CONCEPT_NOT_FOUND"));
    }

    @Test
    void sixtySetsAreCompleteAndAnswersAreNotGuessableByLength() {
        int[] positions = new int[4];
        int longest = 0;
        for (int day = 1; day <= 60; day++) {
            NewsletterDailySets.DailySet set = dailySets.find(day).orElseThrow(() -> new AssertionError("세트 없음"));
            assertThat(set.day()).isEqualTo(day);
            assertThat(set.blog()).as("%d번 세트의 관련 기술블로그", day).isNotNull();
            assertThat(set.blog().url()).startsWith("https://");
            assertThat(set.question().explanation()).as("%d번 해설", day).hasSizeGreaterThanOrEqualTo(2);
            NewsletterDailySets.Question q = set.question();
            positions[q.answer()]++;
            int max = q.options().stream().mapToInt(String::length).max().orElseThrow();
            if (q.options().get(q.answer()).length() == max) longest++;
        }
        for (int count : positions) assertThat(count).isBetween(10, 20);
        assertThat(longest).as("정답이 가장 긴 보기인 세트 수").isLessThanOrEqualTo(18);
    }

    private NewsArticle article(String key) {
        return articles.save(NewsArticle.builder().sourceKey("test").company("테스트").sourceName("테스트 블로그")
                .urlHash(key + System.nanoTime()).url("https://example.com/" + key).title("글 " + key)
                .publishedAt(Instant.now().minusSeconds(3600)).fetchedAt(Instant.now()).build());
    }

    @Test
    void unsubscribingDeletesTheEmailAndUnconfirmedSignupsAreCleanedUp() throws Exception {
        subscribed("bye@example.com");
        String key = subscriber("bye@example.com").getUnsubscribeKey();
        postJson("unsubscribe", Map.of("key", key)).andExpect(status().isOk());
        assertThat(subscribers.findAll()).noneMatch(x -> x.getEmail().equals("bye@example.com"));
        // 지운 뒤에도 다시 구독할 수 있다
        subscribed("bye@example.com");
        assertThat(subscriber("bye@example.com").getStatus()).isEqualTo(NewsletterSubscriber.Status.ACTIVE);

        // 확인하지 않은 신청은 링크가 만료되면 지운다. 막 신청한 것과 구독 중인 사람은 남긴다
        postJson("subscribe", Map.of("email", "fresh@example.com")).andExpect(status().isOk());
        postJson("subscribe", Map.of("email", "stale@example.com")).andExpect(status().isOk());
        NewsletterSubscriber stale = subscriber("stale@example.com");
        stale.setConfirmSentAt(java.time.LocalDateTime.now().minusDays(3));
        subscribers.save(stale);
        newsletter.purgeUnconfirmed();
        assertThat(subscribers.findAll()).noneMatch(x -> x.getEmail().equals("stale@example.com"));
        assertThat(subscriber("fresh@example.com").getStatus()).isEqualTo(NewsletterSubscriber.Status.PENDING);
        assertThat(subscriber("bye@example.com").getStatus()).isEqualTo(NewsletterSubscriber.Status.ACTIVE);
    }

    @Test
    void seedingTwiceKeepsOneRowPerDay() throws Exception {
        long before = dailySetRows.count();
        dailySets.seed();
        dailySets.seed();
        assertThat(dailySetRows.count()).isEqualTo(before);
        assertThat(dailySetRows.findByDayNo(1)).isPresent();
    }

    private NewsletterSubscriber subscriber(String email) {
        return subscribers.findAll().stream().filter(x -> x.getEmail().equals(email)).findFirst().orElseThrow();
    }

    @Test
    void notConfirmedOrUnsubscribedAddressesGetNoLetters() throws Exception {
        postJson("subscribe", Map.of("email", "pending@example.com")).andExpect(status().isOk());
        subscribed("leaving@example.com");
        String key = subscribers.findAll().stream().filter(x -> x.getEmail().equals("leaving@example.com")).findFirst().orElseThrow().getUnsubscribeKey();
        postJson("unsubscribe", Map.of("key", key)).andExpect(status().isOk());
        postJson("unsubscribe", Map.of("key", "wrong")).andExpect(status().isBadRequest());
        postJson("subscribe", Map.of("email", "bad")).andExpect(status().isBadRequest());

        clearInvocations(mail);
        newsletter.sendDue(LocalDate.now().plusDays(30));
        verify(mail, never()).send(eq("pending@example.com"), anyString(), anyString(), anyString(), anyString());
        verify(mail, never()).send(eq("leaving@example.com"), anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void dailySendGoesOncePerDayToEachActiveSubscriber() throws Exception {
        subscribed("daily@example.com");
        LocalDate day = LocalDate.now().plusDays(60);
        clearInvocations(mail);
        newsletter.sendDue(day);
        newsletter.sendDue(day);
        verify(mail, times(1)).send(eq("daily@example.com"), anyString(), anyString(), anyString(), anyString());
        newsletter.sendDue(day.plusDays(1));
        verify(mail, times(2)).send(eq("daily@example.com"), anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void subscribingIsClosedWithoutAMailServer() throws Exception {
        when(mail.configured()).thenReturn(false);
        postJson("subscribe", Map.of("email", "early@example.com")).andExpect(status().isServiceUnavailable());
    }

    @Test
    void cancellingFromTheSubscribePanelNeedsTheMailedCodeAndDeletesTheAddress() throws Exception {
        subscribed("leave@example.com");
        postJson("unsubscribe/request", Map.of("email", "leave@example.com")).andExpect(status().isOk());
        String code = codeFor("leave@example.com");
        verify(mail).send(eq("leave@example.com"), contains("구독 해지 인증 번호"), anyString());
        String wrong = code.equals("000000") ? "111111" : "000000";
        postJson("unsubscribe/verify", Map.of("email", "leave@example.com", "code", wrong)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_CODE_WRONG"));
        // 틀린 번호로는 해지되지 않고 계속 받는다
        assertThat(subscribers.findAll()).anyMatch(s -> s.getEmail().equals("leave@example.com") && s.getStatus() == NewsletterSubscriber.Status.ACTIVE);
        postJson("unsubscribe/verify", Map.of("email", "leave@example.com", "code", code)).andExpect(status().isOk());
        assertThat(subscribers.findAll()).noneMatch(s -> s.getEmail().equals("leave@example.com"));
        // 해지한 뒤에는 다시 구독할 수 있다
        postJson("subscribe", Map.of("email", "leave@example.com")).andExpect(status().isOk());
    }

    @Test
    void cancellingAnAddressThatIsNotSubscribedIsRefusedAndACancelCodeCannotStartASubscription() throws Exception {
        postJson("unsubscribe/request", Map.of("email", "stranger@example.com")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_NOT_SUBSCRIBED"));
        postJson("unsubscribe/verify", Map.of("email", "stranger@example.com", "code", "123456")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("NEWSLETTER_CODE_EXPIRED"));
        // 신청만 하고 확인하지 않은 주소도 해지 대상이 아니다
        postJson("subscribe", Map.of("email", "half@example.com")).andExpect(status().isOk());
        postJson("unsubscribe/request", Map.of("email", "half@example.com")).andExpect(status().isNotFound());
        // 해지 번호로 구독 확인은 되지 않는다(이미 구독 중인 주소)
        subscribed("both@example.com");
        postJson("unsubscribe/request", Map.of("email", "both@example.com")).andExpect(status().isOk());
        postJson("verify", Map.of("email", "both@example.com", "code", codeFor("both@example.com"))).andExpect(status().isBadRequest());
    }
}

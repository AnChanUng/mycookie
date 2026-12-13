package com.csstudy.backend.news;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 이번 주 읽을거리: LLM이 고른 글을 검사해 저장하고(없는 글, 중복, 한 회사 3개째는 버림), 실패하면 아무것도 저장하지 않는다
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class WeeklyReadsTest {

    @Autowired MockMvc mvc;
    @Autowired WeeklyReads weekly;
    @Autowired NewsArticleRepository articles;
    @Autowired WeeklyPickRepository picks;
    @MockitoBean ReadsCurator curator;

    private final List<NewsArticle> saved = new ArrayList<>();

    @BeforeEach
    void setUp() {
        picks.deleteAll();
        articles.deleteAll();
        saved.clear();
        Instant now = Instant.now();
        String[][] rows = {
                {"kakao", "카카오", "카카오 기술 블로그"}, {"kakao", "카카오", "카카오 기술 블로그"}, {"kakao", "카카오", "카카오 기술 블로그"},
                {"kakaopay", "카카오페이", "카카오페이 기술 블로그"}, {"kakaobank", "카카오뱅크", "카카오뱅크 기술 블로그"}, {"line", "LINE", "LY Corporation 기술 블로그"},
        };
        for (int i = 0; i < rows.length; i++) {
            saved.add(articles.save(NewsArticle.builder().sourceKey(rows[i][0]).company(rows[i][1]).sourceName(rows[i][2])
                    .url("https://example.com/post/" + i).urlHash("hash-" + i).title("글 " + i).summary("요약 " + i)
                    .publishedAt(now.minus(Duration.ofDays(i % 5))).fetchedAt(now).build()));
        }
        when(curator.available()).thenReturn(true);
    }

    private long id(int i) { return saved.get(i).getId(); }

    @Test
    void chosenArticlesAreCheckedStoredAndServedWithTheirReason() throws Exception {
        when(curator.choose(anyList())).thenReturn(List.of(
                new ReadsCurator.Pick(id(3), "결제 장애를 줄인 설계를 배울 수 있어요·실무", List.of("결제", "장애 대응", "결제", "멱등성", "넷째")),
                new ReadsCurator.Pick(999L, "목록에 없는 글", List.of()),
                new ReadsCurator.Pick(id(3), "같은 글 두 번", List.of()),
                new ReadsCurator.Pick(id(0), "카카오 첫 글", List.of("CI, CD", "캐시", "장애 대응")),
                new ReadsCurator.Pick(id(1), "카카오 둘째 글", List.of()),
                new ReadsCurator.Pick(id(2), "카카오 셋째 글은 빠져요", List.of()),
                new ReadsCurator.Pick(id(4), " ", List.of()),
                new ReadsCurator.Pick(id(5), "LINE 글", List.of("쿠버네티스"))));

        assertThat(weekly.refreshIfMissing(Instant.now())).isTrue();
        List<WeeklyPick> rows = picks.findByWeekStartOrderByRankAsc(WeeklyReads.weekOf(Instant.now()));
        assertThat(rows).extracting(WeeklyPick::getArticleId).containsExactly(id(3), id(0), id(1), id(5));
        assertThat(rows.get(0).getReason()).doesNotContain("·");
        assertThat(rows.get(0).getTopics()).isEqualTo("결제, 장애 대응, 멱등성");
        assertThat(rows.get(1).getTopics()).isEqualTo("CI, CD, 캐시");

        mvc.perform(get("/api/v1/news/picks")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(4))
                .andExpect(jsonPath("$.items[0].title").value("글 3"))
                .andExpect(jsonPath("$.items[0].reason", not(containsString("·"))))
                .andExpect(jsonPath("$.items[0].topics[1]").value("장애 대응"))
                .andExpect(jsonPath("$.weekStart").value(WeeklyReads.weekOf(Instant.now()).toString()));

        // 이번 주 것이 있으면 다시 부르지 않는다
        assertThat(weekly.refreshIfMissing(Instant.now())).isFalse();
        verify(curator, times(1)).choose(anyList());
    }

    @Test
    void aFailingOrThinAnswerStoresNothingAndThePageFallsBackToLatestPosts() throws Exception {
        when(curator.choose(anyList())).thenThrow(new IllegalStateException("Gemini HTTP 429"));
        assertThat(weekly.refreshIfMissing(Instant.now())).isFalse();

        doReturn(List.of(new ReadsCurator.Pick(id(0), "하나", List.of()), new ReadsCurator.Pick(id(5), "둘", List.of()))).when(curator).choose(anyList());
        assertThat(weekly.refreshIfMissing(Instant.now())).isFalse();
        assertThat(picks.count()).isZero();

        mvc.perform(get("/api/v1/news/picks")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0))
                .andExpect(jsonPath("$.weekStart").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    void withoutAKeyTheModelIsNeverCalled() throws Exception {
        when(curator.available()).thenReturn(false);
        assertThat(weekly.refreshIfMissing(Instant.now())).isFalse();
        verify(curator, never()).choose(anyList());
    }

    @Test
    void lastWeeksPicksStayUntilThisWeeksAreChosen() throws Exception {
        java.time.LocalDate lastWeek = WeeklyReads.weekOf(Instant.now()).minusWeeks(1);
        picks.save(WeeklyPick.builder().weekStart(lastWeek).rank(1).articleId(id(5)).reason("지난주 추천").topics("").build());
        mvc.perform(get("/api/v1/news/picks")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].reason").value("지난주 추천"))
                .andExpect(jsonPath("$.weekStart").value(lastWeek.toString()));
    }

    @Test
    void fromThursdayStalePicksAreReplacedOnceWithThisWeeksPosts() throws Exception {
        picks.deleteAll();
        articles.deleteAll();
        java.time.LocalDate week = java.time.LocalDate.of(2026, 12, 7);
        Instant monday = week.atStartOfDay(WeeklyReads.SEOUL).toInstant();
        String[][] sources = {{"kakao", "카카오"}, {"kakaopay", "카카오페이"}, {"kakaobank", "카카오뱅크"}, {"line", "LINE"}};
        List<NewsArticle> old = new ArrayList<>();
        List<NewsArticle> fresh = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            old.add(articles.save(NewsArticle.builder().sourceKey(sources[i][0]).company(sources[i][1]).sourceName("기술 블로그")
                    .url("https://example.com/old/" + i).urlHash("old-" + i).title("지난주 글 " + i).summary("요약")
                    .publishedAt(monday.minus(Duration.ofDays(2 + i))).fetchedAt(monday).build()));
            fresh.add(articles.save(NewsArticle.builder().sourceKey(sources[i][0]).company(sources[i][1]).sourceName("기술 블로그")
                    .url("https://example.com/new/" + i).urlHash("new-" + i).title("이번 주 글 " + i).summary("요약")
                    .publishedAt(monday.plus(Duration.ofHours(20 + i * 12))).fetchedAt(monday).build()));
        }
        for (int i = 0; i < 3; i++) picks.save(WeeklyPick.builder().weekStart(week).rank(i + 1).articleId(old.get(i).getId()).reason("지난주 글").topics("").build());

        // 수요일까지는 월요일에 고른 추천을 그대로 둔다
        assertThat(weekly.refreshIfMissing(monday.plus(Duration.ofDays(2).plusHours(8)))).isFalse();
        verify(curator, never()).choose(anyList());

        // 목요일부터는 이번 주에 나온 글만 후보로 한 번 다시 고른다
        when(curator.choose(anyList())).thenAnswer(call -> {
            List<ReadsCurator.Candidate> candidates = call.getArgument(0);
            assertThat(candidates).extracting(ReadsCurator.Candidate::title).allMatch(title -> title.startsWith("이번 주 글"));
            return candidates.stream().limit(3).map(c -> new ReadsCurator.Pick(c.id(), "이번 주 글이에요", List.of())).toList();
        });
        Instant thursday = monday.plus(Duration.ofDays(3).plusHours(8));
        assertThat(weekly.refreshIfMissing(thursday)).isTrue();
        List<Long> freshIds = fresh.stream().map(NewsArticle::getId).toList();
        assertThat(picks.findByWeekStartOrderByRankAsc(week)).hasSize(3).extracting(WeeklyPick::getArticleId).allMatch(freshIds::contains);

        // 이번 주 글이 들어간 뒤에는 다시 부르지 않는다
        assertThat(weekly.refreshIfMissing(thursday.plus(Duration.ofDays(1)))).isFalse();
        verify(curator, times(1)).choose(anyList());
    }
}

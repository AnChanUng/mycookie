package com.csstudy.backend.news;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 원문 회사가 내려 달라고 한 기술블로그(NEWS_HIDDEN): 회사 전체(소스 키나 회사 이름) 또는 글 하나를 목록에서 뺀다
@SpringBootTest(properties = "app.news.hidden=kakao, https://news.example/toss-hidden/")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NewsHiddenTest {

    @Autowired MockMvc mvc;
    @Autowired NewsArticleRepository articles;
    @Autowired NewsHidden hidden;

    @BeforeEach
    void clean() { articles.deleteAll(); }

    private void save(String key, String company, String slug, String publishedAt) {
        String url = "https://news.example/" + slug;
        articles.save(NewsArticle.builder().sourceKey(key).company(company).sourceName(company + " 블로그")
                .urlHash(NewsFeedParser.hash(url)).url(url).title(slug).summary("요약")
                .publishedAt(Instant.parse(publishedAt)).fetchedAt(Instant.parse("2026-11-22T00:00:00Z")).build());
    }

    @Test
    void hidesWholeCompanyAndSingleArticle() throws Exception {
        save("kakao", "카카오", "kakao-post", "2026-11-20T00:00:00Z");
        save("toss", "토스", "toss-hidden", "2026-11-21T00:00:00Z");
        save("toss", "토스", "toss-shown", "2026-11-22T00:00:00Z");

        mvc.perform(get("/api/v1/news").param("kind", "tech"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[*].title", contains("toss-shown")))
                .andExpect(jsonPath("$.companies", hasItem("토스")))
                .andExpect(jsonPath("$.companies", not(hasItem("카카오"))));
        // 숨긴 회사는 고를 수도 없다
        mvc.perform(get("/api/v1/news").param("kind", "tech").param("company", "카카오")).andExpect(status().isBadRequest());
    }

    @Test
    void matchesByKeyCompanyOrUrlIgnoringTrailingSlash() {
        NewsHidden byName = new NewsHidden("인프랩");
        assertThat(byName.hides("inflab", "인프랩", "https://tech.inflab.com/a/")).isTrue();
        assertThat(byName.hides("toss", "토스", "https://toss.tech/a/")).isFalse();
        assertThat(hidden.hides(null, null, "https://news.example/toss-hidden")).isTrue();
        assertThat(hidden.hides("kakao", null, null)).isTrue();
        assertThat(new NewsHidden("").hides("kakao", "카카오", "https://x")).isFalse();
        assertThat(hidden.hidesSource(NewsSources.ALL.stream().filter(s -> s.key().equals("kakao")).findFirst().orElseThrow())).isTrue();
    }
}

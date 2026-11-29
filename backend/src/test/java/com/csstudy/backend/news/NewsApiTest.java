package com.csstudy.backend.news;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 기업 소식: 피드를 읽어 저장하고(중복 제외, 한 곳이 실패해도 계속), 20개씩 최신순으로 보여 준다
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NewsApiTest {

    @Autowired MockMvc mvc;
    @Autowired NewsArticleRepository articles;

    @BeforeEach
    void clean() { articles.deleteAll(); }

    private static String rss(String title, String url, String date) {
        return "<rss version=\"2.0\"><channel><item><title>" + title + "</title><link>" + url + "</link>"
                + "<description>요약 " + title + "</description><pubDate>" + date + "</pubDate></item></channel></rss>";
    }

    @Test
    void collectsNewArticlesOnceAndSurvivesAFailingSource() throws Exception {
        RestTemplate http = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
        Clock clock = Clock.fixed(Instant.parse("2026-11-22T00:00:00Z"), ZoneOffset.UTC);
        NewsCollector collector = new NewsCollector(articles, http, clock);

        for (NewsSources.Source s : NewsSources.ALL) {
            if (s.key().equals("kakao")) {
                server.expect(requestTo(s.feedUrl())).andExpect(method(HttpMethod.GET))
                        .andRespond(withSuccess(rss("카카오 글", "https://tech.kakao.com/p/1?utm_source=x", "Fri, 20 Nov 2026 01:00:00 GMT"), MediaType.APPLICATION_XML));
                // 피드에 그림이 없으면 같은 호스트의 글 페이지에서 대표 이미지를 한 번 읽는다
                server.expect(requestTo("https://tech.kakao.com/p/1")).andRespond(withSuccess(
                        "<html><head><meta content=\"https://img1.kakaocdn.net/thumb/a.png\" property=\"og:image\"></head></html>", MediaType.TEXT_HTML));
            } else if (s.key().equals("toss")) {
                server.expect(requestTo(s.feedUrl())).andRespond(withServerError());
            } else {
                server.expect(requestTo(s.feedUrl())).andRespond(withSuccess("<rss><channel></channel></rss>", MediaType.APPLICATION_XML));
            }
        }
        assertThat(collector.collectAll()).isEqualTo(1);
        assertThat(articles.count()).isEqualTo(1);
        NewsArticle first = articles.findAll().get(0);
        assertThat(first.getImageUrl()).isEqualTo("https://img1.kakaocdn.net/thumb/a.png");
        assertThat(first.getImageChecked()).isTrue();
        server.verify();

        // 같은 글은 다시 저장하지 않고, 대표 이미지도 다시 찾지 않는다(글 페이지 요청이 없다)
        MockRestServiceServer again = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
        for (NewsSources.Source s : NewsSources.ALL) {
            again.expect(requestTo(s.feedUrl())).andRespond(withSuccess(
                    s.key().equals("kakao") ? rss("카카오 글", "https://tech.kakao.com/p/1", "Fri, 20 Nov 2026 01:00:00 GMT") : "<rss><channel></channel></rss>",
                    MediaType.APPLICATION_XML));
        }
        assertThat(collector.collectAll()).isZero();
        assertThat(articles.count()).isEqualTo(1);
        again.verify();
    }

    @Test
    void readsLargeFeedsAndFillsImagesOfOlderArticles() throws Exception {
        // 대표 이미지 칸을 만들기 전에 모은 글(image_checked가 비어 있음)
        articles.save(NewsArticle.builder().sourceKey("inflab").company("인프랩").sourceName("인프랩 기술 블로그")
                .urlHash(NewsFeedParser.hash("https://tech.inflab.com/old/")).url("https://tech.inflab.com/old/").title("예전 글")
                .publishedAt(Instant.parse("2026-11-01T00:00:00Z")).fetchedAt(Instant.parse("2026-11-01T00:00:00Z")).build());

        RestTemplate http = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
        NewsCollector collector = new NewsCollector(articles, http, Clock.fixed(Instant.parse("2026-11-29T00:00:00Z"), ZoneOffset.UTC));
        // 본문 전체를 담아 4MB가 넘는 피드(예전 3MB 제한에 걸려 한 번도 수집되지 않았다)
        String big = "<rss version=\"2.0\"><channel><item><title>큰 피드 글</title><link>https://tech.inflab.com/new/</link>"
                + "<content:encoded><![CDATA[<p>" + "가".repeat(1_400_000) + "</p><img src=\"/static/cover.png\">]]></content:encoded>"
                + "<pubDate>Mon, 23 Nov 2026 13:00:00 GMT</pubDate></item></channel></rss>";
        NewsSources.Source inflab = NewsSources.ALL.stream().filter(s -> s.key().equals("inflab")).findFirst().orElseThrow();
        server.expect(requestTo(inflab.feedUrl())).andRespond(withSuccess(big, MediaType.APPLICATION_XML));
        server.expect(requestTo("https://tech.inflab.com/old/")).andRespond(withSuccess(
                "<meta property=\"og:image\" content=\"/og/old.png\">", MediaType.TEXT_HTML));

        assertThat(collector.collect(java.util.List.of(inflab))).isEqualTo(1);
        server.verify();
        assertThat(articles.findByUrlHash(NewsFeedParser.hash("https://tech.inflab.com/new/")).orElseThrow().getImageUrl())
                .isEqualTo("https://tech.inflab.com/static/cover.png");
        NewsArticle old = articles.findByUrlHash(NewsFeedParser.hash("https://tech.inflab.com/old/")).orElseThrow();
        assertThat(old.getImageUrl()).isEqualTo("https://tech.inflab.com/og/old.png");
        assertThat(old.getImageChecked()).isTrue();
        assertThat(collector.needsImages()).isFalse();
    }

    private void save(String key, String company, String title, String publishedAt) {
        String url = "https://news.example/" + title;
        articles.save(NewsArticle.builder().sourceKey(key).company(company).sourceName(company + " 블로그")
                .urlHash(NewsFeedParser.hash(url)).url(url).title(title).summary("요약")
                .publishedAt(Instant.parse(publishedAt)).fetchedAt(Instant.parse("2026-11-22T00:00:00Z")).build());
    }

    @Test
    void listsNewestFirstTwentyAtATimeAndFiltersByCompany() throws Exception {
        for (int i = 1; i <= 25; i++) save("kakao", "카카오", "글" + String.format("%02d", i), "2026-11-" + String.format("%02d", i) + "T00:00:00Z");
        save("toss", "토스", "토스 글", "2026-11-26T00:00:00Z");

        mvc.perform(get("/api/v1/news"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(20))
                .andExpect(jsonPath("$.items[0].title").value("토스 글"))
                .andExpect(jsonPath("$.items[1].title").value("글25"))
                .andExpect(jsonPath("$.total").value(26))
                .andExpect(jsonPath("$.hasMore").value(true))
                .andExpect(jsonPath("$.companies", hasItem("카카오")));
        // 더 보기: 다음 쪽에는 남은 6개가 오래된 순서대로 이어진다
        mvc.perform(get("/api/v1/news").param("page", "1"))
                .andExpect(jsonPath("$.items.length()").value(6))
                .andExpect(jsonPath("$.items[5].title").value("글01"))
                .andExpect(jsonPath("$.hasMore").value(false));
        mvc.perform(get("/api/v1/news").param("company", "토스"))
                .andExpect(jsonPath("$.items[*].title", contains("토스 글")))
                .andExpect(jsonPath("$.total").value(1));
        // 한 번에 가져올 수 있는 수는 50개까지
        mvc.perform(get("/api/v1/news").param("size", "1000")).andExpect(jsonPath("$.size").value(50));
        // 목록에 없는 회사 이름은 받지 않는다
        mvc.perform(get("/api/v1/news").param("company", "없는회사")).andExpect(status().isBadRequest());
    }

    @Test
    void techKindShowsOnlyTechBlogsAndSearchesTitles() throws Exception {
        save("kakao", "카카오", "Kafka 파티션 늘리기", "2026-11-20T00:00:00Z");
        save("toss", "토스", "100% 무중단 배포_후기", "2026-11-21T00:00:00Z");
        save("samsung", "삼성전자", "Kafka 뉴스룸 소식", "2026-11-22T00:00:00Z");

        // 기술 블로그만: 뉴스룸 글과 뉴스룸 회사는 빠진다
        mvc.perform(get("/api/v1/news").param("kind", "tech"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items[*].title", contains("100% 무중단 배포_후기", "Kafka 파티션 늘리기")))
                .andExpect(jsonPath("$.companies", hasItem("토스")))
                .andExpect(jsonPath("$.companies", org.hamcrest.Matchers.not(hasItem("삼성전자"))));
        // 제목 검색은 대소문자를 가리지 않고, 기술 블로그 안에서만 찾는다
        mvc.perform(get("/api/v1/news").param("kind", "tech").param("q", " kafka "))
                .andExpect(jsonPath("$.items[*].title", contains("Kafka 파티션 늘리기")));
        // %와 _는 글자 그대로 찾는다
        mvc.perform(get("/api/v1/news").param("kind", "tech").param("q", "100%"))
                .andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/v1/news").param("kind", "tech").param("q", "배포_"))
                .andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/v1/news").param("kind", "tech").param("q", "_"))
                .andExpect(jsonPath("$.items[*].title", contains("100% 무중단 배포_후기")));
        // 기술 블로그 화면에서 뉴스룸 회사를 고르거나, 모르는 종류 · 너무 긴 검색어는 받지 않는다
        mvc.perform(get("/api/v1/news").param("kind", "tech").param("company", "삼성전자")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/news").param("kind", "blog")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/news").param("q", "가".repeat(51))).andExpect(status().isBadRequest());
        // 종류를 주지 않으면 예전처럼 모두 보여 준다
        mvc.perform(get("/api/v1/news")).andExpect(jsonPath("$.total").value(3));
    }
}

package com.csstudy.backend.news;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

// 기술블로그 대표 이미지: 피드의 그림 칸과 본문 첫 그림, 글 페이지의 og:image에서 고르고, 연 곳의 https 주소만 받는다
class NewsImagesTest {

    @Test
    void acceptsOnlyHttpsImagesFromKnownHosts() {
        assertThat(NewsImages.accept("https://static.toss.im/a.png", null)).isEqualTo("https://static.toss.im/a.png");
        assertThat(NewsImages.accept("/img/a.png", "https://tech.inflab.com/post/1/")).isEqualTo("https://tech.inflab.com/img/a.png");
        assertThat(NewsImages.accept("http://static.toss.im/a.png", null)).isNull();
        assertThat(NewsImages.accept("https://evil.example/a.png", null)).isNull();
        assertThat(NewsImages.accept("javascript:alert(1)", null)).isNull();
        // 미디엄 본문 끝의 방문 집계 그림은 거른다
        assertThat(NewsImages.accept("https://cdn-images-1.medium.com/_/stat?event=post", null)).isNull();
    }

    @Test
    void readsOgImageInEitherAttributeOrderAndFallsBackToTwitter() {
        String og = "<head><meta property=\"og:title\" content=\"제목\"><meta content='https://img1.kakaocdn.net/a.jpg' property='og:image'></head>";
        assertThat(NewsImages.fromPage(og, "https://tech.kakao.com/p/1")).isEqualTo("https://img1.kakaocdn.net/a.jpg");
        String twitter = "<meta name=\"twitter:image\" content=\"https://image.toast.com/b.png\">";
        assertThat(NewsImages.fromPage(twitter, "https://meetup.nhncloud.com/posts/1")).isEqualTo("https://image.toast.com/b.png");
        assertThat(NewsImages.fromPage("<meta property=\"og:image\" content=\"https://evil.example/x.png\">", "https://tech.kakao.com/")).isNull();
        assertThat(NewsImages.fromPage("", "https://tech.kakao.com/")).isNull();
    }

    @Test
    void parserPicksMediaEnclosureOrFirstContentImage() throws Exception {
        String rss = """
            <rss version="2.0"><channel>
              <item><title>미디어</title><link>https://oliveyoung.tech/a/</link>
                <media:thumbnail url="https://oliveyoung.tech/thumb.png"/></item>
              <item><title>첨부</title><link>https://toss.tech/b</link>
                <enclosure url="https://static.toss.im/c.jpg" type="image/jpeg"/></item>
              <item><title>본문</title><link>https://medium.com/daangn/x</link>
                <content:encoded><![CDATA[<img src="https://medium.com/_/stat?x=1"><p>글</p><img src="https://cdn-images-1.medium.com/max/1024/a.png">]]></content:encoded></item>
              <item><title>없음</title><link>https://tech.kakaobank.com/posts/1/</link><description>그림 없는 글</description></item>
            </channel></rss>""";
        var items = NewsFeedParser.parse(rss.getBytes(StandardCharsets.UTF_8));
        assertThat(items).extracting(NewsFeedParser.Item::imageUrl).containsExactly(
                "https://oliveyoung.tech/thumb.png", "https://static.toss.im/c.jpg", "https://cdn-images-1.medium.com/max/1024/a.png", null);
    }

    @Test
    void readsArticlePagesOnlyOnTheFeedHost() {
        assertThat(NewsCollector.sameHost("https://tech.kakao.com/posts/1", "https://tech.kakao.com/feed")).isTrue();
        assertThat(NewsCollector.sameHost("https://www.toss.tech/a", "https://toss.tech/rss.xml")).isTrue();
        assertThat(NewsCollector.sameHost("https://127.0.0.1/a", "https://tech.kakao.com/feed")).isFalse();
        assertThat(NewsCollector.sameHost("http://tech.kakao.com/a", "https://tech.kakao.com/feed")).isFalse();
    }
}

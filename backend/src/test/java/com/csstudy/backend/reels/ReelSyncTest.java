package com.csstudy.backend.reels;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.client.ExpectedCount.never;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Shorts 자동 등록: 시스템 사용자 토큰으로 할당된 인스타그램 계정을 찾아 최근 게시물 중 릴스만 한 번씩 저장하고,
// 편마다 조회수를 한 시간에 한 번 받아 목록에 함께 준다. 토큰은 머리글로만 보낸다
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ReelSyncTest {

    private static final String GRAPH = "https://graph.facebook.com/v23.0";
    private static final String ACCOUNTS = GRAPH + "/me/assigned_instagram_accounts";
    private static final String MEDIA = GRAPH + "/1784100/media";

    @Autowired MockMvc mvc;
    @Autowired InstagramReelRepository reels;

    @BeforeEach
    void clean() {
        reels.deleteAll();
    }

    private static String media() {
        return """
            {"data":[
              {"id":"101","media_product_type":"REELS","permalink":"https://www.instagram.com/reel/AAAAA1/?igsh=x","timestamp":"2026-12-03T09:00:00+0000"},
              {"id":"102","media_product_type":"FEED","permalink":"https://www.instagram.com/p/BBBBB2/","timestamp":"2026-12-04T09:00:00+0000"},
              {"id":"103","media_product_type":"REELS","permalink":"https://www.instagram.com/reel/CCCCC3/","timestamp":"2026-12-06T12:05:00+0000"},
              {"id":"104","media_product_type":"REELS","permalink":"https://evil.example/reel/x/","timestamp":"2026-12-06T12:05:00+0000"}
            ]}""";
    }

    private static String views(long n) {
        return "{\"data\":[{\"name\":\"views\",\"period\":\"lifetime\",\"values\":[{\"value\":" + n + "}]}]}";
    }

    private static RestTemplate http() {
        return new RestTemplate();
    }

    @Test
    void findsAccountSavesOnlyReelsOnceAndListsViewsNewestFirst() throws Exception {
        RestTemplate http = http();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        Instant now = Instant.parse("2026-12-06T13:00:00Z");
        ReelSync sync = new ReelSync(reels, http, Clock.fixed(now, ZoneOffset.UTC), "system-token", "", "v23.0");

        // 처음: 계정을 찾고, 릴스 두 편을 저장하고, 두 편의 조회수를 받는다. 토큰은 주소에 넣지 않는다
        server.expect(requestTo(startsWith(ACCOUNTS))).andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer system-token"))
                .andExpect(requestTo(not(containsString("system-token"))))
                .andRespond(withSuccess("{\"data\":[{\"id\":\"1784100\"}]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(MEDIA))).andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer system-token"))
                .andRespond(withSuccess(media(), MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(GRAPH + "/101/insights"))).andExpect(queryParam("metric", "views"))
                .andRespond(withSuccess(views(812), MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(GRAPH + "/103/insights")))
                .andRespond(withSuccess(views(12345), MediaType.APPLICATION_JSON));
        assertThat(sync.sync()).isEqualTo(2);
        server.verify();

        // 10분 뒤: 계정은 기억해 두고, 새 편이 없으며, 한 시간이 안 지나 조회수도 다시 묻지 않는다
        server.reset();
        ReelSync soon = new ReelSync(reels, http, Clock.fixed(now.plusSeconds(600), ZoneOffset.UTC), "system-token", "1784100", "v23.0");
        server.expect(requestTo(startsWith(MEDIA))).andRespond(withSuccess(media(), MediaType.APPLICATION_JSON));
        server.expect(never(), requestTo(containsString("/insights")));
        assertThat(soon.sync()).isZero();
        server.verify();

        mvc.perform(get("/api/v1/reels")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].url").value("https://www.instagram.com/reel/CCCCC3/"))
                .andExpect(jsonPath("$.items[0].views").value(12345))
                .andExpect(jsonPath("$.items[1].url").value("https://www.instagram.com/reel/AAAAA1/"))
                .andExpect(jsonPath("$.items[1].views").value(812));
    }

    @Test
    void refreshesViewsAfterAnHourAndKeepsOldNumberWhenOneFails() {
        RestTemplate http = http();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        Instant now = Instant.parse("2026-12-06T13:00:00Z");
        server.expect(requestTo(startsWith(MEDIA))).andRespond(withSuccess(media(), MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(GRAPH + "/101/insights"))).andRespond(withSuccess(views(10), MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(GRAPH + "/103/insights"))).andRespond(withSuccess(views(20), MediaType.APPLICATION_JSON));
        new ReelSync(reels, http, Clock.fixed(now, ZoneOffset.UTC), "system-token", "1784100", "v23.0").sync();
        server.verify();

        // 한 시간 뒤: 한 편은 실패해 예전 숫자를 두고, 다른 편은 새 숫자로 바꾼다
        server.reset();
        server.expect(requestTo(startsWith(MEDIA))).andRespond(withSuccess(media(), MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(GRAPH + "/101/insights"))).andRespond(withServerError());
        server.expect(requestTo(startsWith(GRAPH + "/103/insights"))).andRespond(withSuccess(views(99), MediaType.APPLICATION_JSON));
        new ReelSync(reels, http, Clock.fixed(now.plusSeconds(3601), ZoneOffset.UTC), "system-token", "1784100", "v23.0").sync();
        server.verify();

        assertThat(reels.findByMediaId("101")).get().extracting(InstagramReel::getViews).isEqualTo(10L);
        assertThat(reels.findByMediaId("103")).get().extracting(InstagramReel::getViews).isEqualTo(99L);
    }

    @Test
    void removesReelsDeletedOnInstagramButKeepsThemWhenNoReelIsRead() {
        RestTemplate http = http();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        Instant now = Instant.parse("2026-12-06T13:00:00Z");
        server.expect(requestTo(startsWith(MEDIA))).andRespond(withSuccess(media(), MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(GRAPH + "/101/insights"))).andRespond(withSuccess(views(10), MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(GRAPH + "/103/insights"))).andRespond(withSuccess(views(20), MediaType.APPLICATION_JSON));
        new ReelSync(reels, http, Clock.fixed(now, ZoneOffset.UTC), "system-token", "1784100", "v23.0").sync();
        server.verify();

        // 103을 인스타그램에서 지웠다: 다음 차례에 목록에서 빠지고 101은 남는다
        server.reset();
        server.expect(requestTo(startsWith(MEDIA))).andRespond(withSuccess("""
            {"data":[
              {"id":"101","media_product_type":"REELS","permalink":"https://www.instagram.com/reel/AAAAA1/","timestamp":"2026-12-03T09:00:00+0000"}
            ]}""", MediaType.APPLICATION_JSON));
        new ReelSync(reels, http, Clock.fixed(now.plusSeconds(600), ZoneOffset.UTC), "system-token", "1784100", "v23.0").sync();
        server.verify();
        assertThat(reels.findByMediaId("103")).isEmpty();
        assertThat(reels.findByMediaId("101")).isPresent();

        // 릴스를 한 편도 못 읽은 응답이면 잘못 받은 것일 수 있어 지우지 않는다
        server.reset();
        server.expect(requestTo(startsWith(MEDIA))).andRespond(withSuccess("{\"data\":[]}", MediaType.APPLICATION_JSON));
        new ReelSync(reels, http, Clock.fixed(now.plusSeconds(1200), ZoneOffset.UTC), "system-token", "1784100", "v23.0").sync();
        server.verify();
        assertThat(reels.findByMediaId("101")).isPresent();
    }

    @Test
    void stopsQuietlyWhenNoAccountIsAssigned() {
        RestTemplate http = http();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        server.expect(requestTo(startsWith(ACCOUNTS))).andRespond(withSuccess("{\"data\":[]}", MediaType.APPLICATION_JSON));
        server.expect(never(), requestTo(containsString("/media")));
        assertThat(new ReelSync(reels, http, Clock.systemUTC(), "system-token", "", "v23.0").sync()).isZero();
        server.verify();
    }

    @Test
    void doesNothingWhenTokenIsBlank() {
        RestTemplate http = http();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        server.expect(never(), requestTo(startsWith(GRAPH)));
        assertThat(new ReelSync(reels, http, Clock.systemUTC(), "", "1784100", "v23.0").sync()).isZero();
        server.verify();
    }

    @Test
    void normalizesPermalinkAndTimestamp() {
        assertThat(ReelSync.permalink("https://www.instagram.com/reel/AbC_1-x/?utm=1")).isEqualTo("https://www.instagram.com/reel/AbC_1-x/");
        assertThat(ReelSync.permalink("https://instagram.com.evil/reel/x/")).isNull();
        assertThat(ReelSync.timestamp("2026-12-03T09:00:00+0000")).isEqualTo(Instant.parse("2026-12-03T09:00:00Z"));
        assertThat(ReelSync.timestamp("oops")).isNull();
    }
}

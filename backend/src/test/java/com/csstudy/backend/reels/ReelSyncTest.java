package com.csstudy.backend.reels;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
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
import static org.springframework.test.web.client.ExpectedCount.never;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.hamcrest.Matchers.startsWith;

// Shorts 자동 등록: 인스타그램 최근 게시물 중 릴스만 한 번씩 저장하고, 토큰은 일주일마다 새로 받으며, 목록은 최신순으로 준다
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ReelSyncTest {

    private static final String MEDIA = "https://graph.instagram.com/v23.0/me/media";
    private static final String REFRESH = "https://graph.instagram.com/refresh_access_token";

    @Autowired MockMvc mvc;
    @Autowired InstagramReelRepository reels;
    @Autowired InstagramTokenRepository tokens;

    @BeforeEach
    void clean() {
        reels.deleteAll();
        tokens.deleteAll();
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

    @Test
    void savesOnlyReelsOnceAndListsNewestFirst() throws Exception {
        RestTemplate http = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        Clock clock = Clock.fixed(Instant.parse("2026-12-06T13:00:00Z"), ZoneOffset.UTC);
        ReelSync sync = new ReelSync(reels, tokens, http, clock, "seed-token", "v23.0");

        server.expect(requestTo(startsWith(MEDIA))).andExpect(queryParam("access_token", "seed-token"))
                .andRespond(withSuccess(media(), MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(MEDIA))).andRespond(withSuccess(media(), MediaType.APPLICATION_JSON));

        assertThat(sync.sync()).isEqualTo(2);
        assertThat(sync.sync()).isZero();
        server.verify();

        mvc.perform(get("/api/v1/reels")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].url").value("https://www.instagram.com/reel/CCCCC3/"))
                .andExpect(jsonPath("$.items[1].url").value("https://www.instagram.com/reel/AAAAA1/"));
    }

    @Test
    void refreshesTokenAfterAWeekAndKeepsOldTokenWhenRefreshFails() {
        RestTemplate http = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        Instant start = Instant.parse("2026-12-01T00:00:00Z");
        // 처음: .env 토큰을 DB에 넣고 바로 쓴다(새로 받지 않음)
        new ReelSync(reels, tokens, http, Clock.fixed(start, ZoneOffset.UTC), "seed-token", "v23.0").currentToken();
        assertThat(tokens.findById(InstagramToken.SINGLE_ROW)).get().extracting(InstagramToken::getAccessToken).isEqualTo("seed-token");

        // 8일 뒤: 새 토큰을 받아 저장하고 그 토큰으로 읽는다
        ReelSync later = new ReelSync(reels, tokens, http, Clock.fixed(start.plusSeconds(8 * 86400), ZoneOffset.UTC), "seed-token", "v23.0");
        server.expect(requestTo(startsWith(REFRESH))).andExpect(queryParam("grant_type", "ig_refresh_token"))
                .andRespond(withSuccess("{\"access_token\":\"fresh-token\",\"expires_in\":5184000}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith(MEDIA))).andExpect(queryParam("access_token", "fresh-token"))
                .andRespond(withSuccess("{\"data\":[]}", MediaType.APPLICATION_JSON));
        later.sync();
        server.verify();
        assertThat(tokens.findById(InstagramToken.SINGLE_ROW)).get().extracting(InstagramToken::getAccessToken).isEqualTo("fresh-token");

        // 다시 8일 뒤 새로 받기에 실패하면 지금 토큰을 계속 쓴다
        server.reset();
        ReelSync failing = new ReelSync(reels, tokens, http, Clock.fixed(start.plusSeconds(16 * 86400), ZoneOffset.UTC), "seed-token", "v23.0");
        server.expect(requestTo(startsWith(REFRESH))).andRespond(withServerError());
        server.expect(requestTo(startsWith(MEDIA))).andExpect(queryParam("access_token", "fresh-token"))
                .andRespond(withSuccess("{\"data\":[]}", MediaType.APPLICATION_JSON));
        failing.sync();
        server.verify();
    }

    @Test
    void doesNothingWhenEnvTokenIsBlankEvenWithStoredToken() {
        // 예전에 저장한 토큰이 DB에 남아 있어도 .env 토큰을 비우면 요청하지 않는다
        tokens.save(InstagramToken.builder().id(InstagramToken.SINGLE_ROW).accessToken("old-token").seedHash("x").refreshedAt(Instant.parse("2026-12-01T00:00:00Z")).build());
        RestTemplate http = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        server.expect(never(), requestTo(startsWith(MEDIA)));
        assertThat(new ReelSync(reels, tokens, http, Clock.systemUTC(), "", "v23.0").sync()).isZero();
        server.verify();
    }

    @Test
    void firstRefreshOfNewEnvTokenHappensAfterOneDay() {
        // .env 토큰은 발급 시각을 몰라 하루 뒤 첫 갱신을 한다(일주일을 기다리다 만료되지 않게)
        RestTemplate http = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(http).build();
        Instant start = Instant.parse("2026-12-01T00:00:00Z");
        new ReelSync(reels, tokens, http, Clock.fixed(start, ZoneOffset.UTC), "seed-token", "v23.0").currentToken();

        server.expect(never(), requestTo(startsWith(REFRESH)));
        assertThat(new ReelSync(reels, tokens, http, Clock.fixed(start.plusSeconds(12 * 3600), ZoneOffset.UTC), "seed-token", "v23.0")
                .refreshIfDue("seed-token")).isEqualTo("seed-token");
        server.verify();

        server.reset();
        server.expect(requestTo(startsWith(REFRESH)))
                .andRespond(withSuccess("{\"access_token\":\"day-two-token\"}", MediaType.APPLICATION_JSON));
        assertThat(new ReelSync(reels, tokens, http, Clock.fixed(start.plusSeconds(25 * 3600), ZoneOffset.UTC), "seed-token", "v23.0")
                .refreshIfDue("seed-token")).isEqualTo("day-two-token");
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

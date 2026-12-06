package com.csstudy.backend.reels;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 인스타그램 API(Instagram Login 방식)로 내 계정의 최근 게시물을 읽어 릴스만 저장한다.
// 토큰은 홈서버 .env의 INSTAGRAM_ACCESS_TOKEN으로 시작하고, 일주일마다 새 장기 토큰으로 바꿔 DB에 둔다(60일 만료를 넘기지 않게).
// 요청 주소에 토큰이 들어가므로 실패해도 정해 둔 문구만 남기고 주소, 메시지, 예외 이름은 로그에 남기지 않는다
@Slf4j
@Service
public class ReelSync {

    static final String API = "https://graph.instagram.com";
    static final Duration REFRESH_EVERY = Duration.ofDays(7);
    // .env로 새로 넣은 토큰의 첫 갱신까지 기다리는 시간
    static final Duration FIRST_REFRESH_AFTER = Duration.ofDays(1);
    // 한 번에 읽는 최근 게시물 수. 10분마다 읽으므로 첫 쪽이면 충분하다
    static final int PAGE = 50;
    private static final Pattern PERMALINK = Pattern.compile("^https://www\\.instagram\\.com/(reel|p)/([A-Za-z0-9_-]{5,40})/?");
    private static final DateTimeFormatter TIMESTAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssZ");

    private final InstagramReelRepository reels;
    private final InstagramTokenRepository tokens;
    private final RestTemplate http;
    private final Clock clock;
    private final ObjectMapper json = new ObjectMapper();
    private final String seedToken;
    private final String apiVersion;

    @Autowired
    public ReelSync(InstagramReelRepository reels, InstagramTokenRepository tokens,
                    @Value("${app.instagram.access-token:}") String seedToken,
                    @Value("${app.instagram.api-version:v23.0}") String apiVersion) {
        this(reels, tokens, defaultHttp(), Clock.systemUTC(), seedToken, apiVersion);
    }

    ReelSync(InstagramReelRepository reels, InstagramTokenRepository tokens, RestTemplate http, Clock clock,
             String seedToken, String apiVersion) {
        this.reels = reels;
        this.tokens = tokens;
        this.http = http;
        this.clock = clock;
        this.seedToken = seedToken == null ? "" : seedToken.strip();
        this.apiVersion = apiVersion;
    }

    private static RestTemplate defaultHttp() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(5).toMillis());
        factory.setReadTimeout((int) Duration.ofSeconds(15).toMillis());
        return new RestTemplate(factory);
    }

    /** 토큰을 (때가 되면) 새로 받고 최근 릴스를 저장한다. 새로 저장한 편 수를 돌려준다. 토큰이 없으면 아무것도 하지 않는다 */
    public int sync() {
        Optional<String> token = currentToken();
        if (token.isEmpty()) return 0;
        String access = refreshIfDue(token.get());
        try {
            int saved = fetchAndSave(access);
            if (saved > 0) log.info("인스타그램 릴스 {}편을 새로 저장했습니다", saved);
            return saved;
        } catch (Exception e) {
            log.warn("인스타그램 릴스를 읽지 못했습니다. 다음 차례에 다시 시도합니다");
            return 0;
        }
    }

    // DB의 토큰을 쓰되, .env 값이 바뀌었으면(토큰을 새로 발급해 넣었으면) 그 값으로 다시 시작한다.
    // .env 토큰을 비우면 DB에 남은 토큰이 있어도 요청하지 않는다(끄는 방법을 하나로 둔다).
    // .env 토큰은 언제 발급했는지 알 수 없어, 하루 뒤(발급 직후 24시간은 갱신이 안 된다) 첫 갱신을 하도록 기준 시각을 앞당겨 둔다
    Optional<String> currentToken() {
        if (seedToken.isEmpty()) return Optional.empty();
        Optional<InstagramToken> stored = tokens.findById(InstagramToken.SINGLE_ROW);
        String hash = sha256(seedToken);
        if (stored.isPresent() && stored.get().getSeedHash().equals(hash)) return Optional.of(stored.get().getAccessToken());
        Instant firstRefreshBase = clock.instant().minus(REFRESH_EVERY).plus(FIRST_REFRESH_AFTER);
        tokens.save(InstagramToken.builder().id(InstagramToken.SINGLE_ROW).accessToken(seedToken).seedHash(hash).refreshedAt(firstRefreshBase).build());
        return Optional.of(seedToken);
    }

    // 마지막으로 받은 지 일주일이 지났으면 새 장기 토큰으로 바꾼다. 실패하면 지금 토큰을 계속 쓴다
    String refreshIfDue(String access) {
        InstagramToken row = tokens.findById(InstagramToken.SINGLE_ROW).orElse(null);
        if (row == null || row.getRefreshedAt().plus(REFRESH_EVERY).isAfter(clock.instant())) return access;
        try {
            URI uri = UriComponentsBuilder.fromUriString(API + "/refresh_access_token")
                    .queryParam("grant_type", "ig_refresh_token").queryParam("access_token", access)
                    .build().encode(StandardCharsets.UTF_8).toUri();
            JsonNode body = json.readTree(http.getForObject(uri, String.class));
            String fresh = body == null ? "" : body.path("access_token").asText("");
            if (fresh.isBlank()) return access;
            row.setAccessToken(fresh);
            row.setRefreshedAt(clock.instant());
            tokens.save(row);
            log.info("인스타그램 토큰을 새로 받았습니다");
            return fresh;
        } catch (Exception e) {
            log.warn("인스타그램 토큰을 새로 받지 못했습니다. 지금 토큰을 계속 씁니다");
            return access;
        }
    }

    int fetchAndSave(String access) throws Exception {
        URI uri = UriComponentsBuilder.fromUriString(API + "/" + apiVersion + "/me/media")
                .queryParam("fields", "id,media_product_type,permalink,timestamp")
                .queryParam("limit", PAGE).queryParam("access_token", access)
                .build().encode(StandardCharsets.UTF_8).toUri();
        JsonNode body = json.readTree(http.getForObject(uri, String.class));
        if (body == null) return 0;
        Instant now = clock.instant();
        int saved = 0;
        for (JsonNode item : body.path("data")) {
            if (!"REELS".equals(item.path("media_product_type").asText())) continue;
            String mediaId = item.path("id").asText("");
            String permalink = permalink(item.path("permalink").asText(""));
            Instant published = timestamp(item.path("timestamp").asText(""));
            if (mediaId.isBlank() || mediaId.length() > 40 || permalink == null || published == null) continue;
            if (reels.findByMediaId(mediaId).isPresent()) continue;
            try {
                reels.save(InstagramReel.builder().mediaId(mediaId).permalink(permalink)
                        .publishedAt(published.isAfter(now) ? now : published).fetchedAt(now).build());
                saved++;
            } catch (DataIntegrityViolationException duplicate) {
                // 동시에 두 번 돌아 같은 편이 먼저 저장된 경우
            }
        }
        return saved;
    }

    /** 인스타그램 게시물 주소만 받아 https://www.instagram.com/reel/코드/ 모양으로 맞춘다. 아니면 null */
    static String permalink(String raw) {
        Matcher m = PERMALINK.matcher(raw == null ? "" : raw);
        return m.find() ? "https://www.instagram.com/" + m.group(1) + "/" + m.group(2) + "/" : null;
    }

    static Instant timestamp(String raw) {
        try {
            return OffsetDateTime.parse(raw, TIMESTAMP).toInstant();
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}

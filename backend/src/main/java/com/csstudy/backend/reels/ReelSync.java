package com.csstudy.backend.reels;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 인스타그램 그래프 API(비즈니스 포트폴리오의 시스템 사용자 토큰)로 내 계정의 최근 게시물을 읽어 릴스만 저장하고, 편마다 조회수를 함께 둔다.
// 토큰은 홈서버 .env의 INSTAGRAM_ACCESS_TOKEN에만 두고(만료 없는 시스템 사용자 토큰이라 갱신하지 않는다) 요청 머리글로 보낸다.
// 계정 번호는 INSTAGRAM_USER_ID가 있으면 쓰고, 없으면 토큰에 할당된 인스타그램 계정을 한 번 찾아 기억한다.
// 실패해도 정해 둔 문구만 로그에 남기고 응답 내용, 예외 이름은 남기지 않는다
@Slf4j
@Service
public class ReelSync {

    static final String API = "https://graph.facebook.com";
    // 한 번에 읽는 최근 게시물 수. 10분마다 읽으므로 첫 쪽이면 충분하다
    static final int PAGE = 50;
    // 조회수는 자주 바뀌지 않아 한 편당 이 간격보다 자주 묻지 않는다(요청 수를 줄인다)
    static final Duration VIEWS_EVERY = Duration.ofHours(1);
    private static final Pattern PERMALINK = Pattern.compile("^https://www\\.instagram\\.com/(reel|p)/([A-Za-z0-9_-]{5,40})/?");
    private static final Pattern NUMERIC_ID = Pattern.compile("^[0-9]{1,40}$");
    private static final DateTimeFormatter TIMESTAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssZ");

    private final InstagramReelRepository reels;
    private final RestTemplate http;
    private final Clock clock;
    private final ObjectMapper json = new ObjectMapper();
    private final String token;
    private final String apiVersion;
    private volatile String userId;

    @Autowired
    public ReelSync(InstagramReelRepository reels,
                    @Value("${app.instagram.access-token:}") String token,
                    @Value("${app.instagram.user-id:}") String userId,
                    @Value("${app.instagram.api-version:v23.0}") String apiVersion) {
        this(reels, defaultHttp(), Clock.systemUTC(), token, userId, apiVersion);
    }

    ReelSync(InstagramReelRepository reels, RestTemplate http, Clock clock, String token, String userId, String apiVersion) {
        this.reels = reels;
        this.http = http;
        this.clock = clock;
        this.token = token == null ? "" : token.strip();
        String id = userId == null ? "" : userId.strip();
        this.userId = NUMERIC_ID.matcher(id).matches() ? id : null;
        this.apiVersion = apiVersion;
    }

    private static RestTemplate defaultHttp() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(5).toMillis());
        factory.setReadTimeout((int) Duration.ofSeconds(15).toMillis());
        return new RestTemplate(factory);
    }

    /** 최근 릴스를 저장하고 조회수를 새로 받는다. 새로 저장한 편 수를 돌려준다. 토큰이 없으면 아무것도 하지 않는다 */
    public int sync() {
        if (token.isEmpty()) return 0;
        try {
            String account = account();
            if (account == null) {
                log.warn("인스타그램 계정을 찾지 못했습니다. 시스템 사용자에 인스타그램 계정이 할당됐는지 확인합니다");
                return 0;
            }
            int saved = fetchAndSave(account);
            if (saved > 0) log.info("인스타그램 릴스 {}편을 새로 저장했습니다", saved);
            return saved;
        } catch (Exception e) {
            log.warn("인스타그램 릴스를 읽지 못했습니다. 다음 차례에 다시 시도합니다");
            return 0;
        }
    }

    // 토큰에 할당된 인스타그램 계정 중 첫 번째. 한 번 찾으면 서버가 켜져 있는 동안 기억한다
    String account() throws Exception {
        if (userId != null) return userId;
        JsonNode body = get(UriComponentsBuilder.fromUriString(API + "/" + apiVersion + "/me/assigned_instagram_accounts")
                .queryParam("fields", "id").queryParam("limit", 5));
        String id = body == null ? "" : body.path("data").path(0).path("id").asText("");
        if (!NUMERIC_ID.matcher(id).matches()) return null;
        userId = id;
        return id;
    }

    int fetchAndSave(String account) throws Exception {
        JsonNode body = get(UriComponentsBuilder.fromUriString(API + "/" + apiVersion + "/" + account + "/media")
                .queryParam("fields", "id,media_product_type,permalink,timestamp").queryParam("limit", PAGE));
        JsonNode data = body == null ? null : body.path("data");
        if (data == null || !data.isArray()) return 0;
        Instant now = clock.instant();
        int saved = 0;
        Set<String> seen = new HashSet<>();
        Instant oldest = null;
        for (JsonNode item : data) {
            Instant at = timestamp(item.path("timestamp").asText(""));
            if (at != null && (oldest == null || at.isBefore(oldest))) oldest = at;
            if (!"REELS".equals(item.path("media_product_type").asText())) continue;
            String mediaId = item.path("id").asText("");
            String permalink = permalink(item.path("permalink").asText(""));
            Instant published = at;
            if (!NUMERIC_ID.matcher(mediaId).matches() || permalink == null || published == null) continue;
            seen.add(mediaId);
            InstagramReel reel = reels.findByMediaId(mediaId).orElse(null);
            if (reel == null) {
                try {
                    reel = reels.save(InstagramReel.builder().mediaId(mediaId).permalink(permalink)
                            .publishedAt(published.isAfter(now) ? now : published).fetchedAt(now).build());
                    saved++;
                } catch (DataIntegrityViolationException duplicate) {
                    // 동시에 두 번 돌아 같은 편이 먼저 저장된 경우
                    continue;
                }
            }
            refreshViews(reel, now);
        }
        // 한 쪽을 다 채워 받지 못했으면 계정의 게시물을 모두 읽은 것이라 범위 제한 없이 본다
        removeDeleted(seen, data.size() < PAGE ? null : oldest);
        return saved;
    }

    // 인스타그램에서 지운 릴스를 목록에서 뺀다. 이번에 읽은 범위(모두 읽었으면 전체, 아니면 가장 오래된 게시물 이후) 안에서
    // 저장해 둔 편이 더는 보이지 않으면 지워진 것으로 본다. 릴스를 한 편도 못 읽었으면 잘못 받았을 수 있어 아무것도 지우지 않는다
    void removeDeleted(Set<String> seen, Instant since) {
        if (seen.isEmpty()) return;
        List<InstagramReel> gone = reels.findAll().stream()
                .filter(r -> !seen.contains(r.getMediaId()))
                .filter(r -> since == null || !r.getPublishedAt().isBefore(since))
                .toList();
        if (gone.isEmpty()) return;
        reels.deleteAll(gone);
        log.info("인스타그램에서 지운 릴스 {}편을 목록에서 뺐습니다", gone.size());
    }

    // 한 시간이 지난 편만 조회수를 다시 묻는다. 한 편이 실패해도 다른 편은 계속 읽는다
    void refreshViews(InstagramReel reel, Instant now) {
        if (reel.getViewsAt() != null && reel.getViewsAt().plus(VIEWS_EVERY).isAfter(now)) return;
        try {
            JsonNode body = get(UriComponentsBuilder.fromUriString(API + "/" + apiVersion + "/" + reel.getMediaId() + "/insights")
                    .queryParam("metric", "views"));
            JsonNode value = body == null ? null : body.path("data").path(0).path("values").path(0).path("value");
            if (value == null || !value.canConvertToLong() || value.asLong() < 0) return;
            reel.setViews(value.asLong());
            reel.setViewsAt(now);
            reels.save(reel);
        } catch (Exception e) {
            log.warn("인스타그램 릴스 조회수를 읽지 못했습니다. 다음 차례에 다시 시도합니다");
        }
    }

    private JsonNode get(UriComponentsBuilder uri) throws Exception {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        URI target = uri.build().encode(StandardCharsets.UTF_8).toUri();
        String body = http.exchange(target, HttpMethod.GET, new HttpEntity<>(headers), String.class).getBody();
        return body == null ? null : json.readTree(body);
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
}

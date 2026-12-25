package com.csstudy.backend.controller;

import com.csstudy.backend.entity.LoungeMessage;
import com.csstudy.backend.repository.LoungeMessageRepository;
import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.service.AdminAudit;
import com.csstudy.backend.service.AdminAuth;
import com.csstudy.backend.service.RoleService;
import com.csstudy.backend.service.PresenceService;
import com.csstudy.backend.service.VisitorProfileService;
import com.csstudy.backend.service.LoungeStreamService;
import com.csstudy.backend.service.LoungeStreamService.Missed;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.ChatReactionService;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 접속해 있는 사람들이 함께 쓰는 채팅방. 로그인이 없어 닉네임만으로 쓰고, 화면은 새 글을 몇 초마다 물어 간다.
// 그 조회가 DB를 깨우지 않도록 최근 글은 메모리에 들고 있다
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class LoungeController {

    private static final int RECENT = 100;
    private static final int TEXT_MAX = 200;
    private static final int ADMIN_LIST = 200;
    private static final ZoneId CHAT_ZONE = ZoneId.of("Asia/Seoul");
    // 대화 기록은 2026년 11월 22일(한국 시간) 0시부터 계속 보여 준다. 날이 바뀌어도 비우지 않고, 그 이전 글은 목록에 올리지 않는다
    private static final Instant HISTORY_START = LocalDate.of(2026, 11, 22).atStartOfDay(CHAT_ZONE).toInstant();
    // 한 사람이 연달아 보낼 수 있는 간격과, 한 곳(IP)에서 1분에 보낼 수 있는 수
    private static final Duration MIN_GAP = Duration.ofMillis(1500);
    private static final int PER_IP_PER_MINUTE = 30;
    private static final int LIMITER_MAX = 5000;

    private final LoungeMessageRepository messageRepository;
    private final VisitorProfileService profileService;
    private final PresenceService presenceService;
    private final AdminAuth adminAuth;
    private final LoungeStreamService streamService;
    private final AuthService authService;
    private final ChatReactionService reactionService;
    private final com.csstudy.backend.security.ClientAddress addresses;
    private final RoleService roleService;
    private final AdminAudit audit;

    // 최근 글에 달린 반응. 글 ID → (이모지 → 방문자 ID). 조회가 DB를 깨우지 않도록 메모리에 둔다
    private final Map<Long, Map<String, LinkedHashSet<String>>> reactions = new HashMap<>();
    private final Map<String, long[]> reactionsPerVisitor = new ConcurrentHashMap<>();
    private static final int REACTIONS_PER_MINUTE = 40;
    // 방문자 ID는 요청마다 바꿔 보낼 수 있어서 같은 곳(IP)에서 1분에 누를 수 있는 수도 막는다. 여럿이 한 주소를 쓰는 곳을 생각해 넉넉하게 둔다
    private static final int REACTIONS_PER_IP_PER_MINUTE = 120;
    private final Map<String, long[]> reactionsPerIp = new ConcurrentHashMap<>();

    private final Deque<LoungeMessage> recent = new ArrayDeque<>();
    private boolean loaded;
    // 글이 지워지면 바뀐다. 화면은 이 값이 달라지면 목록을 처음부터 다시 받는다
    private long epoch = System.currentTimeMillis();
    // 이모지 반응이 바뀌면 올린다. 반응은 예전 글에 달리므로 새 글만 이어 보내서는 알 수 없어, 달라졌으면 목록 전체를 보낸다
    private long revision;
    // 스트림 이벤트 번호: epoch-revision-마지막 글 ID. 브라우저가 다시 붙을 때 Last-Event-ID로 돌려준다
    private static final Pattern CURSOR = Pattern.compile("(\\d{1,18})-(\\d{1,18})-(\\d{1,18})");

    private final Map<String, Instant> lastSentAt = new ConcurrentHashMap<>();
    private final Map<String, long[]> sentPerIp = new ConcurrentHashMap<>();

    // 처음이면 최근 글을 모두, 끊겼다 다시 붙은 것이면(Last-Event-ID) 놓친 글만 보낸다
    @GetMapping(value = "/lounge/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@RequestHeader(value = "Last-Event-ID", required = false) String lastEventId,
                             jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-cache");
        response.setHeader("X-Accel-Buffering", "no");
        // 접속자 조회는 잠금 밖에서 한다. 글 읽기와 연결 등록은 함께 잠가, 그 사이에 올라온 글이 빠지지 않게 한다
        Object online = presenceService.count();
        Object participants = presenceService.chatMembers();
        SseEmitter emitter;
        synchronized (this) {
            load();
            List<Missed> missed = missedSince(lastEventId);
            emitter = missed != null
                    ? streamService.resume(missed, epoch, online, participants)
                    : streamService.subscribe(snapshot(recent.stream().map(this::row).toList(), epoch, online, participants), cursor(newestId()));
        }
        // 상한을 넘으면 오류 대신 "가득 참"을 알려 화면이 몇 초마다 조회로 바꾸게 한다(ERROR 로그와 긴급 알림을 만들지 않음)
        return emitter != null ? emitter : streamService.full();
    }

    // 다시 붙은 화면이 놓친 글. 이어 보낼 수 없으면(처음 연결, 글 삭제, 반응 변경, 서버 재시작, 목록에서 밀려남) null. 잠금 안에서 부른다
    private List<Missed> missedSince(String lastEventId) {
        Matcher seen = CURSOR.matcher(lastEventId == null ? "" : lastEventId);
        if (!seen.matches() || Long.parseLong(seen.group(1)) != epoch || Long.parseLong(seen.group(2)) != revision) return null;
        long last = Long.parseLong(seen.group(3));
        if (!recent.isEmpty() && last < recent.peekFirst().getId()) return null;
        return recent.stream().filter(m -> m.getId() > last).map(m -> new Missed(cursor(m.getId()), row(m))).toList();
    }

    private String cursor(long messageId) { return epoch + "-" + revision + "-" + messageId; }

    private long newestId() { return recent.isEmpty() ? 0 : recent.peekLast().getId(); }

    // after를 주면 그 뒤에 올라온 글만, 안 주면 최근 글을 모두 돌려준다
    @GetMapping("/lounge/messages")
    public Map<String, Object> messages(@RequestParam(required = false) Long after) {
        List<Map<String, Object>> rows;
        long currentEpoch;
        synchronized (this) {
            load();
            rows = recent.stream().filter(m -> after == null || m.getId() > after)
                    .map(this::row).toList();
            currentEpoch = epoch;
        }
        return snapshot(rows, currentEpoch, presenceService.count(), presenceService.chatMembers());
    }

    private static Map<String, Object> snapshot(List<Map<String, Object>> rows, long epoch, Object online, Object participants) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("messages", rows);
        out.put("epoch", epoch);
        out.put("online", online);
        out.put("participants", participants);
        return out;
    }

    @PostMapping("/lounge/presence")
    public ResponseEntity<?> joinChat(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        String id = str(body.get("visitorId"), 40);
        if (id == null) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        String name = authService.currentUser(request).map(com.csstudy.backend.entity.User::getNickname)
                .orElseGet(() -> VisitorProfileService.nickname(body.get("nickname")));
        if (name == null) name = VisitorProfileService.anonymous(id);
        profileService.remember(id,name,authService.currentUser(request).map(com.csstudy.backend.entity.User::getId).orElse(null));
        String self = presenceService.joinChat(id, name);
        if (self == null) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE);
        // 입장은 참여자 목록만 알린다(전체 글 목록을 모두에게 다시 보내지 않는다)
        streamService.publishPresence(presenceService.count(), presenceService.chatMembers());
        return ResponseEntity.ok(Map.of("self", self, "participants", presenceService.chatMembers()));
    }

    @DeleteMapping("/lounge/presence")
    public Map<String, Object> leaveChat(@RequestBody Map<String, Object> body) {
        presenceService.leaveChat(str(body.get("visitorId"), 40));
        streamService.publishPresence(presenceService.count(), presenceService.chatMembers());
        return Map.of("ok", true);
    }

    @PostMapping("/lounge/messages")
    public synchronized ResponseEntity<?> send(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        String visitorId = str(body.get("visitorId"), 40);
        var user = authService.currentUser(request);
        String nickname = user.map(com.csstudy.backend.entity.User::getNickname)
                .orElseGet(() -> VisitorProfileService.nickname(body.get("nickname")));
        String text = text(body.get("text"));
        String clientId = str(body.get("clientId"), 36);
        if (visitorId == null || nickname == null || text == null) {
            throw new CookieException(CookieErrorCode.INVALID_REQUEST, "닉네임과 내용을 확인해 주세요.");
        }
        if (text.length() > TEXT_MAX) {
            throw new CookieException(CookieErrorCode.INVALID_REQUEST, TEXT_MAX + "자까지 보낼 수 있습니다.");
        }

        if (clientId != null) {
            var existing = messageRepository.findByVisitorIdAndClientId(visitorId, clientId);
            if (existing.isPresent()) return ResponseEntity.ok(liveRow(existing.get()));
        }

        Instant now = Instant.now();
        String ipHash = hash(clientIp(request));
        if (tooFast(visitorId, ipHash, now)) {
            throw new CookieException(CookieErrorCode.TOO_MANY_REQUESTS, "조금 천천히 보내 주세요.");
        }

        profileService.remember(visitorId, nickname,user.map(com.csstudy.backend.entity.User::getId).orElse(null));
        LoungeMessage saved;
        synchronized (this) {
            load();
            LoungeMessage last = recent.peekLast();
            if (last != null && last.getVisitorId().equals(visitorId) && last.getText().equals(text)) {
                throw new CookieException(CookieErrorCode.INVALID_REQUEST, "같은 내용을 연달아 보낼 수 없습니다.");
            }
            saved = messageRepository.save(LoungeMessage.builder()
                    .visitorId(visitorId).clientId(clientId).nickname(nickname).text(text).ipHash(ipHash).createdAt(now).build());
            recent.addLast(saved);
            while (recent.size() > RECENT) reactions.remove(recent.removeFirst().getId());
            // 새 글은 그 글 하나만 보낸다(예전에는 최근 100개 전체를 접속자마다 다시 보냈다)
            streamService.publishMessage(row(saved), epoch, cursor(saved.getId()));
        }
        return ResponseEntity.ok(liveRow(saved));
    }

    // 최근 글에 이모지 반응을 달거나 뗀다. 열려 있는 화면에는 스트림으로 바로 퍼진다
    @PostMapping("/lounge/messages/{id}/reactions")
    public synchronized ResponseEntity<?> react(@PathVariable Long id, @RequestBody Map<String, Object> body, HttpServletRequest request) {
        String visitorId = str(body.get("visitorId"), 40);
        String emoji = str(body.get("emoji"), 16);
        if (visitorId == null || !ChatReactionService.allowed(emoji)) {
            throw new CookieException(CookieErrorCode.INVALID_REQUEST, "보낼 수 없는 반응입니다.");
        }
        load();
        LoungeMessage target = recent.stream().filter(m -> m.getId().equals(id)).findFirst().orElse(null);
        if (target == null) throw new CookieException(CookieErrorCode.NOT_FOUND, "최근 대화에만 반응할 수 있습니다.");
        if (target.getDeletedAt() != null) throw new CookieException(CookieErrorCode.LOUNGE_MESSAGE_NOT_FOUND);
        if (reactionTooFast(reactionsPerVisitor, visitorId, REACTIONS_PER_MINUTE)
                || reactionTooFast(reactionsPerIp, String.valueOf(clientIp(request)), REACTIONS_PER_IP_PER_MINUTE)) throw new CookieException(CookieErrorCode.TOO_MANY_REQUESTS, "조금 천천히 눌러 주세요.");
        boolean on = reactionService.toggle("lounge", id, visitorId, emoji);
        var byEmoji = reactions.computeIfAbsent(id, k -> ChatReactionService.emptyFor());
        if (on) byEmoji.computeIfAbsent(emoji, k -> new LinkedHashSet<>()).add(visitorId);
        else if (byEmoji.containsKey(emoji)) {
            byEmoji.get(emoji).remove(visitorId);
            if (byEmoji.get(emoji).isEmpty()) byEmoji.remove(emoji);
        }
        revision++;
        streamService.publish(messages(null), cursor(newestId()));
        return ResponseEntity.ok(row(target));
    }

    private static boolean reactionTooFast(Map<String, long[]> counts, String key, int limit) {
        if (counts.size() > LIMITER_MAX) counts.clear();
        long minute = Instant.now().getEpochSecond() / 60;
        long[] window = counts.compute(key, (k, v) -> v == null || v[0] != minute ? new long[]{minute, 0} : v);
        synchronized (window) {
            if (window[1] >= limit) return true;
            window[1]++;
        }
        return false;
    }

    @GetMapping("/admin/lounge/messages")
    public List<Map<String, Object>> adminList(@RequestHeader(value = "X-Admin-Key", required = false) String key) {
        adminAuth.require(key);
        return messageRepository.findByOrderByIdDesc(PageRequest.of(0, ADMIN_LIST)).stream().map(this::liveRow).toList();
    }

    // 부적절한 글을 지운다. 열려 있는 화면에서도 다음 조회 때 사라진다
    @DeleteMapping("/admin/lounge/messages/{id}")
    public Map<String, Object> adminDelete(@RequestHeader(value = "X-Admin-Key", required = false) String key,
                                           @PathVariable Long id) {
        adminAuth.require(key);
        if (!messageRepository.existsById(id)) throw new CookieException(CookieErrorCode.NOT_FOUND, "글을 찾을 수 없습니다.");
        messageRepository.deleteById(id);
        reactionService.deleteFor("lounge", id);
        synchronized (this) {
            recent.removeIf(m -> m.getId().equals(id));
            reactions.remove(id);
            epoch++;
            streamService.publish(messages(null), cursor(newestId()));
        }
        return Map.of("ok", true);
    }

    // 관리 권한(ADMIN) 계정이 채팅 화면에서 글을 가린다. 로그인하지 않았으면 401, 권한이 없으면 403.
    // 줄은 남기고 내용만 지워서 대화 흐름이 끊기지 않게 하고, 열려 있는 화면에는 목록을 다시 보내 바로 바뀌게 한다
    @DeleteMapping("/lounge/messages/{id}")
    public Map<String, Object> moderate(@PathVariable Long id, HttpServletRequest request) {
        var admin = roleService.require(request, Role.ADMIN);
        Map<String, Object> hidden;
        boolean changed;
        synchronized (this) {
            load();
            LoungeMessage message = messageRepository.findById(id)
                    .orElseThrow(() -> new CookieException(CookieErrorCode.LOUNGE_MESSAGE_NOT_FOUND));
            changed = message.getDeletedAt() == null;
            if (changed) {
                message.setText("");
                message.setDeletedAt(Instant.now());
                message = messageRepository.save(message);
            }
            // 글은 가렸는데 반응 지우기에서 실패했던 요청을 다시 보내도 마저 끝나게, 이미 가려진 글도 반응과 기억해 둔 목록을 다시 맞춘다
            reactionService.deleteFor("lounge", id);
            boolean stale = reactions.remove(id) != null;
            for (LoungeMessage m : recent) {
                if (m.getId().equals(id) && m.getDeletedAt() == null) { m.setText(""); m.setDeletedAt(message.getDeletedAt()); stale = true; }
            }
            if (changed || stale) {
                epoch++;
                streamService.publish(messages(null), cursor(newestId()));
            }
            hidden = row(message);
        }
        if (changed) audit.record(admin.getNickname(), "채팅 메시지 삭제", "전체 채팅 글 #" + id);
        return hidden;
    }

    // 서버가 뜬 뒤 첫 조회 때 한 번만 DB에서 최근 글을 가져온다. synchronized 안에서 부른다
    private void load() {
        if (loaded) return;
        List<LoungeMessage> rows = messageRepository.findByOrderByIdDesc(PageRequest.of(0, RECENT));
        for (int i = rows.size() - 1; i >= 0; i--) {
            if (!rows.get(i).getCreatedAt().isBefore(HISTORY_START)) recent.addLast(rows.get(i));
        }
        reactions.putAll(reactionService.load("lounge", recent.stream().map(LoungeMessage::getId).toList()));
        loaded = true;
    }

    private boolean tooFast(String visitorId, String ipHash, Instant now) {
        if (lastSentAt.size() > LIMITER_MAX) lastSentAt.clear();
        if (sentPerIp.size() > LIMITER_MAX) sentPerIp.clear();

        Instant last = lastSentAt.get(visitorId);
        if (last != null && Duration.between(last, now).compareTo(MIN_GAP) < 0) return true;

        long minute = now.getEpochSecond() / 60;
        long[] window = sentPerIp.compute(String.valueOf(ipHash), (k, v) -> v == null || v[0] != minute ? new long[]{minute, 0} : v);
        synchronized (window) {
            if (window[1] >= PER_IP_PER_MINUTE) return true;
            window[1]++;
        }
        lastSentAt.put(visitorId, now);
        return false;
    }

    private synchronized Map<String, Object> liveRow(LoungeMessage m) { return row(m); }

    // 방문자 ID는 본인 글을 알아보는 데만 쓰도록 앞 8자만 내보낸다. 반응을 단 사람도 앞 8자만 보낸다
    private Map<String, Object> row(LoungeMessage m) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", m.getId());
        if (m.getClientId() != null) row.put("clientId", m.getClientId());
        row.put("nickname", m.getNickname());
        // 가린 글은 내용 없이 자리만 내보낸다(예전 화면이 깨지지 않게 text는 빈 글로 둔다)
        boolean deleted = m.getDeletedAt() != null;
        row.put("text", deleted ? "" : m.getText());
        row.put("at", m.getCreatedAt().toString());
        row.put("visitor", shortId(m.getVisitorId()));
        if (deleted) {
            row.put("deleted", true);
            row.put("reactions", Map.of());
            return row;
        }
        Map<String, List<String>> reacted = new LinkedHashMap<>();
        reactions.getOrDefault(m.getId(), Map.of()).forEach((emoji, who) -> {
            if (!who.isEmpty()) reacted.put(emoji, who.stream().map(LoungeController::shortId).toList());
        });
        row.put("reactions", reacted);
        return row;
    }

    private static String shortId(String visitorId) { return visitorId.substring(0, Math.min(8, visitorId.length())); }

    // 한 줄짜리 글로 다듬는다. 길이는 자르지 않고 호출한 쪽에서 거절한다
    private static String text(Object value) {
        if (!(value instanceof String s)) return null;
        String t = s.replaceAll("\\p{Cntrl}", " ").replaceAll("\\s+", " ").trim();
        return t.isEmpty() ? null : t;
    }

    // 요청한 곳의 주소. X-Forwarded-For의 첫 값은 누구나 지어 넣을 수 있어서, 믿을 수 있는 프록시가 붙인 값만 쓰는 ClientAddress로 고른다
    private String clientIp(HttpServletRequest request) {
        return addresses.resolve(request);
    }

    private static String hash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            return null;
        }
    }

    private static String str(Object value, int max) {
        if (!(value instanceof String s)) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }
}

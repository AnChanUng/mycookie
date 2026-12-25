package com.csstudy.backend.service;

import com.csstudy.backend.entity.Notification;
import com.csstudy.backend.entity.Notification.Category;
import com.csstudy.backend.entity.Notification.Kind;
import com.csstudy.backend.entity.NotificationSetting;
import com.csstudy.backend.entity.User;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.repository.NotificationRepository;
import com.csstudy.backend.repository.NotificationSettingRepository;
import com.csstudy.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

// 알림. 알림을 일으킨 일(메시지, 친구 요청, 승급, 퀘스트)과 같은 트랜잭션에서 저장하므로 일은 됐는데 알림만 빠지거나,
// 취소된 일의 알림이 남지 않는다. 열려 있는 화면에는 커밋된 뒤에 NotificationStreamService가 알려 준다.
@Service
@RequiredArgsConstructor
public class NotificationService {

    static final int PAGE = 20;
    static final Duration KEEP = Duration.ofDays(90);

    // nickname: 알림을 일으킨 사람의 지금 닉네임. link: 눌렀을 때 갈 사이트 안 주소(대화는 화면이 채팅 창으로 연다)
    public record View(Long id, Kind kind, Category category, String title, String body, String nickname, Long threadId,
                       String link, int count, Instant at, boolean read) {}
    // next: 이어서 볼 때 before로 보낼 번호. 더 없으면 null
    public record Page(List<View> items, Long next, long unread) {}
    public record Settings(boolean social, boolean reward, boolean popup) {}
    /** 읽지 않은 수가 바뀌었다. item은 새로 온 알림이고, 읽거나 지웠을 때는 null이다 */
    public record Changed(Long userId, Long itemId) {}

    private final NotificationRepository notifications;
    private final NotificationSettingRepository settings;
    private final UserRepository users;
    private final ApplicationEventPublisher events;

    // ===== 보내기 =====

    /** 같은 묶음의 읽지 않은 알림이 있으면 하나로 합쳐 맨 위로 올린다. */
    @Transactional
    public void send(Long userId, Kind kind, String groupKey, Long actorId, String detail) {
        if (!settingOf(userId).accepts(kind.getCategory())) return;
        List<Notification> waiting = notifications.findByUserIdAndGroupKeyAndReadAtIsNull(userId, groupKey);
        int count = 1 + waiting.stream().mapToInt(Notification::getCount).sum();
        // 번호가 곧 최근 순서라, 합칠 때는 예전 줄을 지우고 새 번호로 만든다
        notifications.deleteAllInBatch(waiting);
        Notification saved = notifications.save(Notification.builder().userId(userId).kind(kind).groupKey(cut(groupKey))
                .actorId(actorId).detail(cut(detail)).count(count).createdAt(Instant.now()).build());
        events.publishEvent(new Changed(userId, saved.getId()));
    }

    /** 한 번만 알리면 되는 일(승급, 목표 달성). 이미 알렸으면 보내지 않는다. */
    @Transactional
    public void sendOnce(Long userId, Kind kind, String groupKey, String detail) {
        if (!notifications.existsByUserIdAndGroupKey(userId, groupKey)) send(userId, kind, groupKey, null, detail);
    }

    /** 알림을 누르지 않고 그 일을 직접 처리했을 때(대화를 읽음, 친구 요청에 답함) 읽음으로 바꾼다. */
    @Transactional
    public void settle(Long userId, String groupKey) {
        if (notifications.readGroup(userId, groupKey, Instant.now()) > 0) events.publishEvent(new Changed(userId, null));
    }

    /** 알린 일이 취소됐을 때(친구 요청을 거둠) 아직 읽지 않은 알림을 지운다. */
    @Transactional
    public void withdraw(Long userId, String groupKey, Kind kind) {
        if (notifications.deleteUnread(userId, groupKey, kind) > 0) events.publishEvent(new Changed(userId, null));
    }

    public static String messageGroup(Long threadId) { return "message:" + threadId; }

    public static String friendGroup(Long threadId) { return "friend:" + threadId; }

    // 승급 소식은 계정과 방문자 모두에게 나온다. 계정의 승급만 알림으로 남긴다
    @EventListener
    @Transactional
    public void promoted(PromotionNoticeService.Promoted event) {
        if (!event.subjectKey().matches("user:\\d{1,18}")) return;
        sendOnce(Long.valueOf(event.subjectKey().substring("user:".length())), Kind.TIER_UP, "tier:" + event.level(), event.notice().tierName());
    }

    // ===== 보기 =====

    @Transactional(readOnly = true)
    public Page page(User user, Long before, String category) {
        List<Kind> kinds = Arrays.stream(Kind.values()).filter(k -> matches(k, category)).toList();
        if (kinds.isEmpty()) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        List<Notification> rows = notifications.page(user.getId(), before == null ? Long.MAX_VALUE : before, kinds, PageRequest.of(0, PAGE + 1));
        boolean more = rows.size() > PAGE;
        List<View> items = views(rows.stream().limit(PAGE).toList());
        return new Page(items, more ? items.get(items.size() - 1).id() : null, unread(user.getId()));
    }

    private static boolean matches(Kind kind, String category) {
        return category == null || category.equals("all") || kind.getCategory().name().toLowerCase(Locale.ROOT).equals(category);
    }

    @Transactional(readOnly = true)
    public long unread(Long userId) { return notifications.countByUserIdAndReadAtIsNull(userId); }

    /** 실시간 연결로 보낼 내용. 알림이 그사이 지워졌으면 item이 없다. */
    @Transactional(readOnly = true)
    public Map<String, Object> update(Changed change) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("unread", unread(change.userId()));
        if (change.itemId() != null) {
            notifications.findById(change.itemId()).ifPresent(n -> out.put("item", views(List.of(n)).get(0)));
            out.put("popup", settingOf(change.userId()).isPopup());
        }
        return out;
    }

    // ===== 읽음, 삭제, 설정 =====

    @Transactional
    public long read(User user, Long id) {
        if (notifications.read(user.getId(), id, Instant.now()) > 0) events.publishEvent(new Changed(user.getId(), null));
        return unread(user.getId());
    }

    @Transactional
    public long readUpTo(User user, Long upTo) {
        if (notifications.readUpTo(user.getId(), upTo, Instant.now()) > 0) events.publishEvent(new Changed(user.getId(), null));
        return unread(user.getId());
    }

    @Transactional
    public long delete(User user, Long id) {
        if (notifications.deleteOwn(user.getId(), id) == 0) throw new CookieException(CookieErrorCode.NOT_FOUND);
        events.publishEvent(new Changed(user.getId(), null));
        return unread(user.getId());
    }

    @Transactional(readOnly = true)
    public Settings settings(User user) {
        NotificationSetting s = settingOf(user.getId());
        return new Settings(s.isSocial(), s.isReward(), s.isPopup());
    }

    @Transactional
    public Settings save(User user, Settings next) {
        settings.save(new NotificationSetting(user.getId(), next.social(), next.reward(), next.popup()));
        return next;
    }

    @Scheduled(cron = "0 27 4 * * *", zone = "Asia/Seoul")
    @Transactional
    public void purge() { notifications.deleteOlderThan(Instant.now().minus(KEEP)); }

    private NotificationSetting settingOf(Long userId) {
        return settings.findById(userId).orElseGet(() -> NotificationSetting.defaults(userId));
    }

    // ===== 문구 =====

    private List<View> views(List<Notification> rows) {
        Set<Long> actors = rows.stream().map(Notification::getActorId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, User> byId = actors.isEmpty() ? Map.of()
                : users.findAllById(actors).stream().collect(Collectors.toMap(User::getId, Function.identity()));
        return rows.stream().map(n -> view(n, n.getActorId() == null ? null
                : Optional.ofNullable(byId.get(n.getActorId())).map(User::getNickname).orElse(null))).toList();
    }

    private static View view(Notification n, String nickname) {
        String who = nickname == null ? "알 수 없는 사용자" : nickname;
        String detail = n.getDetail() == null ? "" : n.getDetail();
        String title, body, link = null;
        switch (n.getKind()) {
            case MESSAGE -> {
                title = who + "님의 새 메시지";
                body = n.getCount() > 1 ? "읽지 않은 메시지 " + n.getCount() + "개" : "1:1 대화를 확인해 보세요";
            }
            case FRIEND_REQUEST -> { title = who + "님이 친구 요청을 보냈어요"; body = "수락하면 친구 목록에 추가돼요"; }
            case FRIEND_ACCEPTED -> { title = who + "님과 친구가 됐어요"; body = "1:1 대화로 인사해 보세요"; }
            case TIER_UP -> { title = detail + "에 올랐어요"; body = "승급 포인트도 함께 받았어요"; link = "/points"; }
            case QUEST -> {
                String[] parts = detail.split(":");
                title = "오늘의 퀘스트를 끝냈어요";
                body = parts.length == 2 ? parts[0] + "문제 풀기 완료, " + parts[1] + "P를 받았어요" : "포인트를 받았어요";
                link = "/points";
            }
            case GOAL_READY -> { title = "목표 아이템을 살 수 있어요"; body = "필요한 포인트를 다 모았어요"; link = "/shop"; }
            default -> throw new IllegalStateException();
        }
        Long thread = n.getKind().getCategory() == Category.SOCIAL && detail.matches("\\d{1,18}") ? Long.valueOf(detail) : null;
        return new View(n.getId(), n.getKind(), n.getKind().getCategory(), title, body, nickname, thread, link,
                n.getCount(), n.getCreatedAt(), n.getReadAt() != null);
    }

    private static String cut(String s) { return s == null || s.length() <= 80 ? s : s.substring(0, 80); }
}

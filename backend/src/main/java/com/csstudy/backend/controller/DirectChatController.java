package com.csstudy.backend.controller;


import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.entity.*;
import com.csstudy.backend.repository.*;
import com.csstudy.backend.security.DailyIpLimit;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.DirectChatService;
import com.csstudy.backend.service.NotificationService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/direct")
@RequiredArgsConstructor
@Transactional
public class DirectChatController {
    private final AuthService auth;
    private final UserRepository users;
    private final DirectThreadRepository threads;
    private final DirectMessageRepository messages;
    private final DirectChatService chat;
    private final NotificationService notifications;
    private static final int SEARCH_LIMIT = 8;
    private static final int MEMBERS_MAX = 50;
    // 요청과 취소를 되풀이해 상대에게 알림을 쌓지 못하게, 한 사람이 같은 상대에게 하루에 보낼 수 있는 요청 수를 막는다
    private static final int REQUESTS_PER_PEER_PER_DAY = 5;
    private final DailyIpLimit requestsPerPeer = new DailyIpLimit(REQUESTS_PER_PEER_PER_DAY);

    private Map<String,Object> row(DirectThread t, Long me) { return rows(List.of(t), me).get(0); }
    private static Long peerOf(DirectThread t, Long me) { return me.equals(t.getLowUser()) ? t.getHighUser() : t.getLowUser(); }
    // 닉네임, 안 읽은 수, 마지막 메시지를 대화방마다 따로 묻지 않고 한 번씩 묶어서 읽는다
    private List<Map<String,Object>> rows(List<DirectThread> list, Long me) {
        if (list.isEmpty()) return List.of();
        List<Long> ids = list.stream().map(DirectThread::getId).toList();
        Map<Long,User> peers = users.findAllById(list.stream().map(t -> peerOf(t,me)).toList()).stream().collect(Collectors.toMap(User::getId, u -> u));
        Map<Long,Long> unread = messages.countUnreadOf(ids,me).stream().collect(Collectors.toMap(DirectMessageRepository.Unread::getThreadId, DirectMessageRepository.Unread::getTotal));
        Map<Long,DirectMessage> last = messages.findLastOf(ids).stream().collect(Collectors.toMap(DirectMessage::getThreadId, m -> m));
        return list.stream().map(t -> {
            String state = t.isFriends() ? "friends" : t.getRequestedBy() == null ? "none" : me.equals(t.getRequestedBy()) ? "sent" : "received";
            User peer = peers.get(peerOf(t,me));
            Map<String,Object> out = new LinkedHashMap<>();
            out.put("id",t.getId());
            out.put("nickname",peer == null || peer.getNickname() == null ? "탈퇴한 사용자" : peer.getNickname());
            out.put("friendship",state);
            out.put("unread",unread.getOrDefault(t.getId(),0L));
            // 목록에서 마지막 메시지를 미리 보여 준다
            DirectMessage m = last.get(t.getId());
            if (m != null) {
                out.put("lastText",m.getText().length() > 60 ? m.getText().substring(0,60) + "…" : m.getText());
                out.put("lastAt",m.getCreatedAt());
                out.put("lastMine",m.getSenderId().equals(me));
            }
            return out;
        }).toList();
    }
    // 최근에 대화가 오간 순서로 보여 준다. 메시지가 없는 대화는 만든 순서대로 뒤에 둔다
    @GetMapping
    public List<Map<String,Object>> inbox(HttpServletRequest request) {
        Long me = auth.requireUser(request).getId();
        return rows(threads.findByLowUserOrHighUserOrderByIdDesc(me,me),me).stream()
                .sorted(Comparator.comparing((Map<String,Object> r) -> (Instant) r.get("lastAt"), Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }
    // 계정 사람을 찾는 한 줄. 친구 관계와 대화방 번호를 함께 돌려준다
    private Map<String,Object> person(User u, Long me) {
        Long low = Math.min(me,u.getId()), high = Math.max(me,u.getId());
        Map<String,Object> out = new LinkedHashMap<>();
        out.put("nickname",u.getNickname());
        var thread = threads.findByLowUserAndHighUser(low,high);
        out.put("friendship",thread.map(t -> t.isFriends() ? "friends" : t.getRequestedBy() == null ? "none" : me.equals(t.getRequestedBy()) ? "sent" : "received").orElse("none"));
        thread.ifPresent(t -> out.put("threadId",t.getId()));
        return out;
    }
    // 닉네임 일부로 계정을 찾는다
    @GetMapping("/search")
    public List<Map<String,Object>> search(@RequestParam(defaultValue = "") String q, HttpServletRequest request) {
        Long me = auth.requireUser(request).getId();
        String query = q.trim();
        if (query.isEmpty()) return List.of();
        if (query.length() > 20) query = query.substring(0,20);
        return users.findTop9ByNicknameContainingIgnoreCaseOrderByNicknameAsc(query).stream()
                .filter(u -> !u.getId().equals(me) && u.getNickname() != null).limit(SEARCH_LIMIT).map(u -> person(u,me)).toList();
    }
    // 접속 중인 사람들 가운데 계정이 있는 사람만 골라 친구 추천에 쓴다
    @PostMapping("/members")
    public List<Map<String,Object>> members(@RequestBody Map<String,List<String>> body, HttpServletRequest request) {
        Long me = auth.requireUser(request).getId();
        List<String> names = Optional.ofNullable(body.get("nicknames")).orElse(List.of()).stream()
                .filter(Objects::nonNull).map(String::trim).filter(n -> !n.isEmpty() && n.length() <= 40).distinct().limit(MEMBERS_MAX).toList();
        if (names.isEmpty()) return List.of();
        return users.findByNicknameIn(names).stream().filter(u -> !u.getId().equals(me)).map(u -> person(u,me)).toList();
    }
    @PostMapping
    public Map<String,Object> start(@RequestBody Map<String,String> body, HttpServletRequest request) {
        Long me = auth.requireUser(request).getId();
        String name = body.getOrDefault("nickname","").trim();
        User peer = users.findByNickname(name).orElseThrow(() -> new CookieException(CookieErrorCode.NOT_FOUND,"로그인 계정으로 등록된 닉네임을 찾을 수 없습니다."));
        if (peer.getId().equals(me)) throw new CookieException(CookieErrorCode.INVALID_REQUEST,"본인에게 요청할 수 없습니다.");
        Long low = Math.min(me,peer.getId()), high = Math.max(me,peer.getId());
        // Lock the stable pair endpoint before creating a unique thread.
        users.findForUpdate(low).orElseThrow();
        DirectThread t = threads.findByLowUserAndHighUser(low,high).orElseGet(() -> {
            DirectThread created = new DirectThread(); created.setLowUser(low); created.setHighUser(high);
            DirectThread saved = threads.saveAndFlush(created);
            chat.threadsChanged(saved);
            return saved;
        });
        return row(t,me);
    }
    @PostMapping("/{id}/friend")
    public Map<String,Object> friendship(@PathVariable Long id, @RequestBody Map<String,String> body, HttpServletRequest request) {
        Long me = auth.requireUser(request).getId();
        DirectThread initial = chat.owned(id,me);
        users.findForUpdate(initial.getLowUser()).orElseThrow();
        // Refresh after locking to observe a concurrently committed request.
        entityManager.refresh(initial);
        String action = body.getOrDefault("action",""), group = NotificationService.friendGroup(id);
        Long peer = me.equals(initial.getLowUser()) ? initial.getHighUser() : initial.getLowUser();
        switch (action) {
            case "request" -> {
                if (!initial.isFriends() && initial.getRequestedBy()==null) {
                    if (!requestsPerPeer.tryAcquire(me + ":" + id, LocalDate.now(ZoneId.of("Asia/Seoul"))))
                        throw new CookieException(CookieErrorCode.TOO_MANY_REQUESTS, "오늘은 이 사람에게 친구 요청을 더 보낼 수 없어요. 내일 다시 시도해 주세요.");
                    initial.setRequestedBy(me);
                    notifications.send(peer, Notification.Kind.FRIEND_REQUEST, group, me, String.valueOf(id));
                }
            }
            case "accept" -> {
                if (initial.getRequestedBy()==null || me.equals(initial.getRequestedBy())) throw new CookieException(CookieErrorCode.CONFLICT);
                initial.setFriends(true); initial.setRequestedBy(null);
                notifications.settle(me, group);
                notifications.send(peer, Notification.Kind.FRIEND_ACCEPTED, group, me, String.valueOf(id));
            }
            case "remove" -> {
                initial.setFriends(false); initial.setRequestedBy(null);
                // 읽지 않은 요청 알림은 지워서, 다시 요청해도 상대 목록에 쌓이지 않게 한다
                notifications.withdraw(peer, group, Notification.Kind.FRIEND_REQUEST);
                // 요청을 거두거나 거절했으면 양쪽에 남은 요청 알림도 정리한다
                notifications.settle(me, group); notifications.settle(peer, group);
            }
            default -> throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        }
        chat.threadsChanged(initial);
        return row(initial,me);
    }
    private final jakarta.persistence.EntityManager entityManager;

    @GetMapping("/{id}/messages")
    public List<Map<String,Object>> history(@PathVariable Long id, HttpServletRequest request) {
        return chat.history(auth.requireUser(request).getId(), id);
    }
    // 1:1 메시지에 이모지 반응을 달거나 뗀다
    @PostMapping("/{id}/messages/{messageId}/reactions")
    public List<Map<String,Object>> react(@PathVariable Long id, @PathVariable Long messageId, @RequestBody Map<String,String> body, HttpServletRequest request) {
        return chat.react(auth.requireUser(request).getId(), id, messageId, body.get("emoji"));
    }
    @PostMapping("/{id}/read")
    public Map<String,Boolean> read(@PathVariable Long id,@RequestBody Map<String,Long> body,HttpServletRequest request) {
        chat.read(auth.requireUser(request).getId(), id, body.getOrDefault("last",0L));
        return Map.of("ok",true);
    }
    @PostMapping("/{id}/messages")
    public Map<String,Object> send(@PathVariable Long id,@RequestBody Map<String,String> body,HttpServletRequest request) {
        return chat.send(auth.requireUser(request).getId(), id, body.get("text"), body.get("clientId"));
    }
}

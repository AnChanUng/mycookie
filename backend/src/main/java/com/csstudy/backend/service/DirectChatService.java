package com.csstudy.backend.service;

import com.csstudy.backend.entity.DirectMessage;
import com.csstudy.backend.entity.DirectThread;
import com.csstudy.backend.entity.Notification;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.repository.DirectMessageRepository;
import com.csstudy.backend.repository.DirectThreadRepository;
import com.csstudy.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

// 1:1 대화의 메시지, 반응, 읽음. HTTP 요청과 웹소켓이 함께 쓴다.
// 바뀐 내용은 이벤트로 남기고, 커밋된 뒤에 DirectSocketHandler가 두 사람의 열린 화면에 보낸다.
@Service
@RequiredArgsConstructor
@Transactional
public class DirectChatService {

    private static final int BURST = 5;
    private static final Duration BURST_WINDOW = Duration.ofSeconds(5);

    /** 한 사람의 열린 화면에 보낼 소식. */
    public record Pushed(Long userId, Map<String, Object> body) {}

    private final UserRepository users;
    private final DirectThreadRepository threads;
    private final DirectMessageRepository messages;
    private final ChatReactionService reactions;
    private final NotificationService notifications;
    private final ApplicationEventPublisher events;

    /** 내가 들어 있는 대화만 돌려준다. 남의 대화는 없는 것과 똑같이 답한다. */
    public DirectThread owned(Long id, Long me) {
        return threads.findById(id).filter(t -> me.equals(t.getLowUser()) || me.equals(t.getHighUser()))
                .orElseThrow(() -> new CookieException(CookieErrorCode.NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> history(Long me, Long threadId) {
        owned(threadId, me);
        List<DirectMessage> rows = new ArrayList<>(messages.findTop100ByThreadIdOrderByIdDesc(threadId));
        Collections.reverse(rows);
        var reacted = reactions.load("direct", rows.stream().map(DirectMessage::getId).toList());
        return rows.stream().map(m -> view(m, me, summary(reacted.getOrDefault(m.getId(), Map.of()), me))).toList();
    }

    public Map<String, Object> send(Long me, Long threadId, String rawText, String clientId) {
        DirectThread thread = owned(threadId, me);
        String text = rawText == null ? "" : rawText.trim(), client = clientId == null ? "" : clientId;
        if (text.isBlank() || text.length() > 1000 || !client.matches("[a-zA-Z0-9-]{1,36}")) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        users.findForUpdate(me).orElseThrow();
        // 답을 못 받아 다시 보낸 메시지는 새로 저장하지 않고 처음 것을 돌려준다
        var previous = messages.findBySenderIdAndClientId(me, client);
        if (previous.isPresent()) {
            if (!previous.get().getThreadId().equals(threadId)) throw new CookieException(CookieErrorCode.CONFLICT);
            return view(previous.get(), me, List.of());
        }
        Instant now = Instant.now();
        // 짧은 말을 연달아 보낼 수 있게 1초 간격 대신 5초에 5개로 막는다
        if (messages.countBySenderIdAndCreatedAtAfter(me, now.minus(BURST_WINDOW)) >= BURST) throw new CookieException(CookieErrorCode.TOO_MANY_REQUESTS);
        DirectMessage m = new DirectMessage();
        m.setThreadId(threadId); m.setSenderId(me); m.setClientId(client); m.setText(text); m.setCreatedAt(now);
        DirectMessage saved = messages.save(m);
        Long peer = me.equals(thread.getLowUser()) ? thread.getHighUser() : thread.getLowUser();
        notifications.send(peer, Notification.Kind.MESSAGE, NotificationService.messageGroup(threadId), me, String.valueOf(threadId));
        push(me, Map.of("type", "message", "threadId", threadId, "message", view(saved, me, List.of())));
        push(peer, Map.of("type", "message", "threadId", threadId, "message", view(saved, peer, List.of()),
                "unread", messages.countByThreadIdAndSenderIdNotAndReadAtIsNull(threadId, peer)));
        return view(saved, me, List.of());
    }

    public void read(Long me, Long threadId, long last) {
        owned(threadId, me);
        int changed = messages.markRead(threadId, me, last, Instant.now());
        long unread = messages.countByThreadIdAndSenderIdNotAndReadAtIsNull(threadId, me);
        if (changed > 0) push(me, Map.of("type", "read", "threadId", threadId, "unread", unread));
        if (unread == 0) notifications.settle(me, NotificationService.messageGroup(threadId));
    }

    public List<Map<String, Object>> react(Long me, Long threadId, Long messageId, String emoji) {
        DirectThread thread = owned(threadId, me);
        DirectMessage m = messages.findById(messageId).filter(x -> x.getThreadId().equals(threadId)).orElseThrow(() -> new CookieException(CookieErrorCode.NOT_FOUND));
        if (!ChatReactionService.allowed(emoji)) throw new CookieException(CookieErrorCode.INVALID_REQUEST, "보낼 수 없는 반응입니다.");
        reactions.toggle("direct", m.getId(), "u:" + me, emoji);
        var reacted = reactions.load("direct", List.of(m.getId())).getOrDefault(m.getId(), Map.of());
        for (Long user : List.of(thread.getLowUser(), thread.getHighUser()))
            push(user, Map.of("type", "reactions", "threadId", threadId));   // 둘이 동시에 달면 여기서 읽은 값이 어긋날 수 있어 화면이 다시 읽는다
        return summary(reacted, me);
    }

    /** 대화방이 생기거나 친구 상태가 바뀌면 두 사람의 목록을 다시 읽게 한다. */
    public void threadsChanged(DirectThread thread) {
        for (Long user : List.of(thread.getLowUser(), thread.getHighUser())) push(user, Map.of("type", "threads"));
    }

    private void push(Long userId, Map<String, Object> body) { events.publishEvent(new Pushed(userId, body)); }

    private static Map<String, Object> view(DirectMessage m, Long me, List<Map<String, Object>> reactions) {
        return Map.of("id", m.getId(), "mine", m.getSenderId().equals(me), "text", m.getText(), "at", m.getCreatedAt(), "reactions", reactions);
    }

    private static List<Map<String, Object>> summary(Map<String, ? extends Collection<String>> byEmoji, Long me) {
        return byEmoji.entrySet().stream().filter(e -> !e.getValue().isEmpty())
                .map(e -> Map.<String, Object>of("emoji", e.getKey(), "count", e.getValue().size(), "mine", e.getValue().contains("u:" + me))).toList();
    }
}

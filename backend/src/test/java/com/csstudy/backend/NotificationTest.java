package com.csstudy.backend;

import com.csstudy.backend.entity.Notification;
import com.csstudy.backend.entity.PointAccount;
import com.csstudy.backend.entity.User;
import com.csstudy.backend.repository.NotificationRepository;
import com.csstudy.backend.repository.PointAccountRepository;
import com.csstudy.backend.repository.UserRepository;
import com.csstudy.backend.service.NotificationService;
import com.csstudy.backend.service.NotificationStreamService;
import com.csstudy.backend.service.PointService;
import com.csstudy.backend.service.PromotionNoticeService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)   // 실시간 응답을 쓰는 동안 응답을 출력하면 서로 부딪친다
@ActiveProfiles("test")
class NotificationTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired NotificationRepository rows;
    @Autowired NotificationService notifications;
    @Autowired NotificationStreamService stream;
    @Autowired PointService points;
    @Autowired PointAccountRepository accounts;
    @Autowired ApplicationEventPublisher events;
    @Autowired TransactionTemplate tx;

    private String register(String name) throws Exception {
        return "Bearer " + call(post("/api/v1/auth/register"), null, Map.of("nickname", name, "password", "test-password")).get("token").asText();
    }

    private JsonNode call(MockHttpServletRequestBuilder request, String token, Object body) throws Exception {
        if (token != null) request.header("Authorization", token);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        return json.readTree(mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private JsonNode list(String token) throws Exception { return call(get("/api/v1/notifications"), token, null); }

    private long thread(String token, String peer) throws Exception {
        return call(post("/api/v1/direct"), token, Map.of("nickname", peer)).get("id").asLong();
    }

    private void message(String token, long thread, String text, String clientId) throws Exception {
        call(post("/api/v1/direct/" + thread + "/messages"), token, Map.of("text", text, "clientId", clientId));
    }

    private User user(String name) { return users.findByNickname(name).orElseThrow(); }

    @Test
    void messagesFromOnePersonAreGroupedAndClearedByReading() throws Exception {
        String a = register("noti-msg-a"), b = register("noti-msg-b");
        long thread = thread(a, "noti-msg-b");
        message(a, thread, "첫 비밀 이야기", "c1");
        message(a, thread, "둘째 비밀 이야기", "c2");

        JsonNode page = list(b);
        assertEquals(1, page.get("items").size());
        assertEquals(1, page.get("unread").asInt());
        JsonNode item = page.get("items").get(0);
        assertEquals("noti-msg-a님의 새 메시지", item.get("title").asText());
        assertEquals("읽지 않은 메시지 2개", item.get("body").asText());
        assertEquals(thread, item.get("threadId").asLong());
        assertFalse(page.toString().contains("비밀 이야기"), "대화 내용은 알림에 옮기지 않는다");
        assertEquals(0, list(a).get("items").size());

        long last = call(get("/api/v1/direct/" + thread + "/messages"), b, null).get(1).get("id").asLong();
        call(post("/api/v1/direct/" + thread + "/read"), b, Map.of("last", last));
        assertEquals(0, list(b).get("unread").asInt());
        assertTrue(list(b).get("items").get(0).get("read").asBoolean());
    }

    @Test
    void friendRequestIsAnsweredWithdrawnAndAccepted() throws Exception {
        String a = register("noti-fr-a"), b = register("noti-fr-b");
        long thread = thread(a, "noti-fr-b");
        call(post("/api/v1/direct/" + thread + "/friend"), a, Map.of("action", "request"));
        call(post("/api/v1/direct/" + thread + "/friend"), a, Map.of("action", "request"));
        assertEquals("FRIEND_REQUEST", list(b).get("items").get(0).get("kind").asText());
        assertEquals(1, list(b).get("items").get(0).get("count").asInt());

        call(post("/api/v1/direct/" + thread + "/friend"), a, Map.of("action", "remove"));
        assertEquals(0, list(b).get("unread").asInt());

        call(post("/api/v1/direct/" + thread + "/friend"), a, Map.of("action", "request"));
        call(post("/api/v1/direct/" + thread + "/friend"), b, Map.of("action", "accept"));
        assertEquals(0, list(b).get("unread").asInt());
        assertEquals("noti-fr-b님과 친구가 됐어요", list(a).get("items").get(0).get("title").asText());
    }

    @Test
    void onlyTheOwnerCanSeeReadOrDelete() throws Exception {
        String a = register("noti-own-a"), b = register("noti-own-b");
        notifications.send(user("noti-own-a").getId(), Notification.Kind.QUEST, "quest:own", null, "5:20");
        long id = list(a).get("items").get(0).get("id").asLong();

        for (var request : new MockHttpServletRequestBuilder[]{get("/api/v1/notifications"), get("/api/v1/notifications/unread"),
                get("/api/v1/notifications/settings"), get("/api/v1/notifications/stream"), delete("/api/v1/notifications/" + id)})
            mvc.perform(request).andExpect(status().isUnauthorized());

        call(post("/api/v1/notifications/read"), b, Map.of("id", id));
        call(post("/api/v1/notifications/read"), b, Map.of("upTo", Long.MAX_VALUE));
        mvc.perform(delete("/api/v1/notifications/" + id).header("Authorization", b)).andExpect(status().isNotFound());
        assertEquals(1, list(a).get("unread").asInt());

        assertEquals(0, call(post("/api/v1/notifications/read"), a, Map.of("id", id)).get("unread").asInt());
        call(delete("/api/v1/notifications/" + id), a, null);
        assertEquals(0, list(a).get("items").size());
        mvc.perform(post("/api/v1/notifications/read").header("Authorization", a).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void readingUpToWhatWasShownKeepsNewerOnes() throws Exception {
        String a = register("noti-upto");
        Long me = user("noti-upto").getId();
        for (int i = 0; i < 25; i++) notifications.send(me, Notification.Kind.QUEST, "quest:p" + i, null, "5:20");
        JsonNode first = list(a);
        assertEquals(20, first.get("items").size());
        JsonNode second = call(get("/api/v1/notifications").param("before", first.get("next").asText()), a, null);
        assertEquals(5, second.get("items").size());
        assertTrue(second.get("next").isNull());

        long shown = first.get("items").get(0).get("id").asLong();
        notifications.send(me, Notification.Kind.QUEST, "quest:new", null, "15:40");
        assertEquals(1, call(post("/api/v1/notifications/read"), a, Map.of("upTo", shown)).get("unread").asInt());
        assertEquals(0, call(get("/api/v1/notifications").param("category", "social"), a, null).get("items").size());
        mvc.perform(get("/api/v1/notifications").param("category", "nope").header("Authorization", a)).andExpect(status().isBadRequest());
    }

    @Test
    void turnedOffCategoriesAreNotSaved() throws Exception {
        String a = register("noti-set-a"), b = register("noti-set-b");
        assertTrue(call(get("/api/v1/notifications/settings"), b, null).get("social").asBoolean());
        call(put("/api/v1/notifications/settings"), b, Map.of("social", false, "reward", true, "popup", false));
        message(a, thread(a, "noti-set-b"), "안녕", "s1");
        assertEquals(0, list(b).get("items").size());
        notifications.send(user("noti-set-b").getId(), Notification.Kind.QUEST, "quest:set", null, "5:20");
        assertEquals(1, list(b).get("items").size());
    }

    @Test
    void promotionIsToldOnceAndOnlyToAccounts() throws Exception {
        String a = register("noti-tier");
        var notice = new PromotionNoticeService.Notice("n1", "noti-tier", "금 쿠키 Ⅴ", true);
        long before = rows.count();
        events.publishEvent(new PromotionNoticeService.Promoted("visitor:abc", 10, notice));
        assertEquals(before, rows.count());
        for (int i = 0; i < 2; i++) events.publishEvent(new PromotionNoticeService.Promoted("user:" + user("noti-tier").getId(), 10, notice));
        assertEquals(1, list(a).get("items").size());
        assertEquals("금 쿠키 Ⅴ에 올랐어요", list(a).get("items").get(0).get("title").asText());
    }

    @Test
    void reachingTheGoalPriceIsToldOnce() throws Exception {
        String a = register("noti-goal");
        User me = user("noti-goal");
        points.goal(me, "avatar:🌷");   // 10P
        long balance = accounts.findById(me.getId()).map(PointAccount::getBalance).orElse(0L);
        assertTrue(balance < 10, "새 계정은 10P보다 적게 시작한다: " + balance);
        points.attend(me);
        points.attend(me);
        assertEquals(1, list(a).get("items").size());
        assertEquals("/shop", list(a).get("items").get(0).get("link").asText());
    }

    @Test
    void openScreensGetTheNewNotificationAfterCommit() throws Exception {
        String a = register("noti-live");
        Long me = user("noti-live").getId();
        MvcResult live = mvc.perform(get("/api/v1/notifications/stream").header("Authorization", a)).andExpect(request().asyncStarted()).andReturn();
        awaitText(live, "\"unread\":0");
        tx.executeWithoutResult(s -> { notifications.send(me, Notification.Kind.QUEST, "quest:rollback", null, "99:999"); s.setRollbackOnly(); });
        notifications.send(me, Notification.Kind.QUEST, "quest:live", null, "30:80");
        awaitText(live, "30문제 풀기 완료");
        awaitText(live, "\"unread\":1");
        assertFalse(live.getResponse().getContentAsString(StandardCharsets.UTF_8).contains("99문제"));
        int connected = stream.connected();
        live.getRequest().getAsyncContext().complete();
        long deadline = System.nanoTime() + 2_000_000_000L;
        while (stream.connected() == connected && System.nanoTime() < deadline) Thread.sleep(10);
        assertEquals(connected - 1, stream.connected());
    }

    private void awaitText(MvcResult result, String text) throws Exception {
        long deadline = System.nanoTime() + 3_000_000_000L;
        while (!result.getResponse().getContentAsString(StandardCharsets.UTF_8).contains(text) && System.nanoTime() < deadline) Thread.sleep(10);
        String got = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertTrue(got.contains(text), got);
    }

    @Test
    void oldNotificationsArePurged() throws Exception {
        register("noti-old");
        Long me = user("noti-old").getId();
        rows.save(Notification.builder().userId(me).kind(Notification.Kind.QUEST).groupKey("quest:old").count(1)
                .createdAt(Instant.now().minus(91, ChronoUnit.DAYS)).build());
        notifications.send(me, Notification.Kind.QUEST, "quest:keep", null, "5:20");
        notifications.purge();
        assertFalse(rows.existsByUserIdAndGroupKey(me, "quest:old"));
        assertTrue(rows.existsByUserIdAndGroupKey(me, "quest:keep"));
    }

    @Test
    void repeatedRequestAndWithdrawalDoNotPileUpNotifications() throws Exception {
        String a = register("noti-pile-a"), b = register("noti-pile-b");
        String path = "/api/v1/direct/" + thread(a, "noti-pile-b") + "/friend";
        for (int i = 0; i < 5; i++) {
            call(post(path), a, Map.of("action", "request"));
            assertEquals(1, list(b).get("unread").asInt());
            call(post(path), a, Map.of("action", "remove"));
            assertEquals(0, list(b).get("items").size());
        }
        // 같은 상대에게는 하루에 정해진 수까지만 다시 요청할 수 있다. 상대가 먼저 보내는 요청은 막지 않는다
        mvc.perform(post(path).header("Authorization", a).contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"request\"}"))
                .andExpect(status().isTooManyRequests());
        assertEquals(0, list(b).get("items").size());
        call(post(path), b, Map.of("action", "request"));
        assertEquals(1, list(a).get("unread").asInt());
    }

    @Test
    void eachQuestFinishedTogetherShowsItsOwnPoints() throws Exception {
        String a = register("noti-quest");
        for (int count : new int[]{1, 16})
            call(put("/api/v1/rank/solved"), a, Map.of("visitorId", "noti-quest-device", "count", count));
        String shown = list(a).toString();
        assertTrue(shown.contains("5문제 풀기 완료, 20P") && shown.contains("15문제 풀기 완료, 40P"), shown);
    }
}

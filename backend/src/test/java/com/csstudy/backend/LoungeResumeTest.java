package com.csstudy.backend;

import com.csstudy.backend.controller.LoungeController;
import com.csstudy.backend.entity.LoungeMessage;
import com.csstudy.backend.repository.LoungeMessageRepository;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;
import java.util.stream.LongStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

// 실시간 채팅이 끊겼다 다시 붙을 때(Last-Event-ID) 놓친 글만 받고, 이어 줄 수 없으면 목록 전체를 받는다
class LoungeResumeTest {

    private final LoungeMessageRepository repo = mock(LoungeMessageRepository.class);
    private final ChatReactionService reactions = mock(ChatReactionService.class);
    private final AtomicLong ids = new AtomicLong(100);
    private LoungeStreamService stream;
    private LoungeController controller;
    private MockMvc mvc;

    @BeforeEach
    void start() {
        // 서버가 뜰 때 DB에 최근 글 100개(1번부터 100번)가 있다
        when(repo.findByOrderByIdDesc(any(Pageable.class))).thenReturn(
                LongStream.rangeClosed(1, 100).mapToObj(i -> message(101 - i, "old-" + (101 - i))).toList());
        when(repo.save(any())).thenAnswer(call -> {
            LoungeMessage m = call.getArgument(0);
            if (m.getId() == null) m.setId(ids.incrementAndGet());
            return m;
        });
        restart();
    }

    private void restart() {
        if (stream != null) stream.close();
        stream = new LoungeStreamService(new ObjectMapper(), 100, 2);
        var presence = mock(PresenceService.class);
        when(presence.chatMembers()).thenReturn(List.of());
        controller = new LoungeController(repo, mock(VisitorProfileService.class), presence, mock(AdminAuth.class), stream,
                mock(AuthService.class), reactions, new ClientAddress(false), mock(RoleService.class), mock(AdminAudit.class));
        mvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @AfterEach
    void stop() { stream.close(); }

    @Test
    void firstConnectionGetsTheWholeListWithAnId() throws Exception {
        String body = connect(null, "\"old-100\"");
        assertTrue(body.contains("event:messages"), body);
        assertTrue(body.contains("\"old-1\""));
        assertTrue(lastId(body).endsWith("-0-100"), lastId(body));
    }

    @Test
    void reconnectingGetsOnlyTheMissedMessages() throws Exception {
        String id = lastId(connect(null, "\"old-100\""));
        say("missed-1");
        say("missed-2");
        String body = connect(id, "event:presence");
        assertFalse(body.contains("event:messages"), body);
        assertFalse(body.contains("old-"), body);
        assertTrue(body.indexOf("missed-1") < body.indexOf("missed-2"), body);
        assertEquals(2, body.split("event:message\n", -1).length - 1, body);
        assertTrue(lastId(body).endsWith("-0-102"), body);
        // 이어받은 번호로 또 끊겼다 붙어도 같은 글을 다시 받지 않는다
        assertFalse(connect(lastId(body), "event:presence").contains("event:message"));
    }

    @Test
    void reconnectingWithNothingMissedSendsNoMessages() throws Exception {
        String body = connect(lastId(connect(null, "\"old-100\"")), "event:presence");
        assertFalse(body.contains("event:message"), body);
        assertFalse(body.contains("id:"), body);
    }

    @Test
    void openConnectionsReceiveNewMessagesWithIds() throws Exception {
        var open = mvc.perform(get("/api/v1/lounge/stream")).andReturn().getResponse();
        await(open, "\"old-100\"");
        say("live");
        String body = await(open, "\"live\"");
        assertTrue(Pattern.compile("id:\\d+-0-101\nevent:message\n").matcher(body).find(), body);
    }

    @Test
    void anIdPushedOutOfTheListGetsTheWholeList() throws Exception {
        String epoch = lastId(connect(null, "\"old-100\"")).split("-")[0];
        say("new");   // 1번 글이 목록에서 밀려나 가장 오래된 글은 2번이다
        assertTrue(connect(epoch + "-0-1", "\"new\"").contains("event:messages"));
        assertFalse(connect(epoch + "-0-2", "event:presence").contains("event:messages"));
    }

    @Test
    void aDeletedMessageOrRestartGetsTheWholeList() throws Exception {
        String id = lastId(connect(null, "\"old-100\""));
        when(repo.existsById(50L)).thenReturn(true);
        controller.adminDelete("admin", 50L);
        String body = connect(id, "\"old-100\"");
        assertTrue(body.contains("event:messages"));
        assertFalse(body.contains("\"old-50\""));
        String afterDelete = lastId(body);
        Thread.sleep(5);   // epoch는 뜬 시각이라 같은 밀리초에 다시 뜨지 않게 한다
        restart();
        assertTrue(connect(afterDelete, "\"old-100\"").contains("event:messages"));
    }

    @Test
    void aChangedReactionGetsTheWholeList() throws Exception {
        String id = lastId(connect(null, "\"old-100\""));
        String emoji = "👍";
        assertTrue(ChatReactionService.allowed(emoji));
        when(reactions.toggle(any(), anyLong(), any(), any())).thenReturn(true);
        controller.react(90L, Map.of("visitorId", "visitor-r", "emoji", emoji), new org.springframework.mock.web.MockHttpServletRequest());
        String body = connect(id, "\"old-100\"");
        assertTrue(body.contains("event:messages"));
        assertTrue(body.contains("\":[\"visitor-\"]"), body);   // 90번 글에 달린 반응이 함께 온다
        assertTrue(lastId(body).endsWith("-1-100"), lastId(body));
    }

    @Test
    void rotatingVisitorIdsDoesNotBypassTheReactionLimitPerNetwork() {
        var here = new org.springframework.mock.web.MockHttpServletRequest();
        int refused = 0;
        // 분이 바뀌는 순간에 걸쳐도 두 구간의 한도(240번)는 넘지 못한다
        for (int i = 0; i < 300; i++) {
            try {
                controller.react(90L, Map.of("visitorId", "rotating-" + i, "emoji", "👍"), here);
            } catch (com.csstudy.backend.exception.CookieException e) {
                assertEquals(429, e.getErrorCode().status().value());
                refused++;
            }
        }
        assertTrue(refused >= 60, "거절 " + refused);
        var elsewhere = new org.springframework.mock.web.MockHttpServletRequest();
        elsewhere.setRemoteAddr("10.77.0.2");
        controller.react(90L, Map.of("visitorId", "visitor-r", "emoji", "👍"), elsewhere);
    }

    @Test
    void aBrokenIdGetsTheWholeList() throws Exception {
        for (String id : List.of("", "abc", "1-2", "1-2-3-4", "-1-0-5", "99999999999999999999-0-1")) {
            assertTrue(connect(id, "\"old-100\"").contains("event:messages"), id);
        }
    }

    private void say(String text) {
        var body = Map.<String, Object>of("visitorId", "visitor-" + text, "nickname", "name", "text", text);
        assertEquals(200, controller.send(body, new MockHttpServletRequest()).getStatusCode().value());
    }

    private String connect(String lastEventId, String until) throws Exception {
        var request = get("/api/v1/lounge/stream");
        if (lastEventId != null) request.header("Last-Event-ID", lastEventId);
        return await(mvc.perform(request).andReturn().getResponse(), until);
    }

    private static String await(org.springframework.mock.web.MockHttpServletResponse response, String until) throws Exception {
        String body = "";
        for (long end = System.currentTimeMillis() + 5000; System.currentTimeMillis() < end; Thread.sleep(10)) {
            body = response.getContentAsString(StandardCharsets.UTF_8);
            int at = body.indexOf(until);
            if (at >= 0 && body.indexOf("\n\n", at) >= 0) return body;
        }
        return fail("받지 못함: " + until + "\n" + body);
    }

    private static String lastId(String body) {
        var m = Pattern.compile("(?m)^id:(.+)$").matcher(body);
        String id = null;
        while (m.find()) id = m.group(1);
        assertNotNull(id, body);
        return id;
    }

    private static LoungeMessage message(long id, String text) {
        return LoungeMessage.builder().id(id).visitorId("visitor-" + id).nickname("name").text(text).createdAt(Instant.now()).build();
    }
}

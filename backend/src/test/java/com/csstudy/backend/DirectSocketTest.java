package com.csstudy.backend;

import com.csstudy.backend.service.DirectSocketHandler;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.socket.*;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.*;

// 1:1 채팅 웹소켓. 실제 서버를 띄워 로그인 확인, 전달, 거절, 끊기를 본다
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT) @ActiveProfiles("test")
class DirectSocketTest {
    @LocalServerPort int port;
    @Autowired TestRestTemplate http;
    @Autowired ObjectMapper json;
    @Autowired DirectSocketHandler handler;

    final class Peer extends TextWebSocketHandler {
        final BlockingQueue<JsonNode> frames = new LinkedBlockingQueue<>();
        final CompletableFuture<CloseStatus> closed = new CompletableFuture<>();
        WebSocketSession session;
        @Override protected void handleTextMessage(WebSocketSession s, TextMessage m) throws Exception { frames.add(json.readTree(m.getPayload())); }
        @Override public void afterConnectionClosed(WebSocketSession s, CloseStatus status) { closed.complete(status); }
        Peer connect(String origin) throws Exception {
            var headers = new WebSocketHttpHeaders();
            if (origin != null) headers.setOrigin(origin);
            session = new StandardWebSocketClient().execute(this, headers, URI.create("ws://localhost:" + port + "/api/v1/direct/socket")).get(10, TimeUnit.SECONDS);
            return this;
        }
        void say(Map<String, ?> body) throws Exception { session.sendMessage(new TextMessage(json.writeValueAsString(body))); }
        JsonNode next(String type) throws Exception {
            for (;;) {
                JsonNode frame = frames.poll(10, TimeUnit.SECONDS);
                assertThat(frame).as("%s를 기다림", type).isNotNull();
                if (frame.get("type").asText().equals(type)) return frame;
            }
        }
    }

    record Account(String name, String token) {}

    Account register() {
        String name = "ws-" + UUID.randomUUID().toString().substring(0, 8);
        return new Account(name, call(HttpMethod.POST, "/auth/register", null, Map.of("nickname", name, "password", "test-password")).get("token").asText());
    }
    JsonNode call(HttpMethod method, String path, Account who, Object body) {
        HttpHeaders headers = new HttpHeaders();
        if (who != null) headers.setBearerAuth(who.token());
        var response = http.exchange("/api/v1" + path, method, new HttpEntity<>(body, headers), JsonNode.class);
        assertThat(response.getStatusCode().is2xxSuccessful()).as(path + " " + response.getStatusCode()).isTrue();
        return response.getBody();
    }
    Peer login(Account who) throws Exception {
        Peer peer = new Peer().connect("https://mycookie.dev");
        peer.say(Map.of("type", "auth", "token", who.token()));
        peer.next("ready");
        return peer;
    }

    @Test void deliversToBothAndNobodyElse() throws Exception {
        Account a = register(), b = register(), c = register();
        long id = call(HttpMethod.POST, "/direct", a, Map.of("nickname", b.name())).get("id").asLong();
        Peer pa = login(a), pb = login(b), pc = login(c);

        var message = Map.of("type", "send", "threadId", id, "text", "안녕", "clientId", "one", "ref", "1");
        pa.say(message);
        JsonNode done = pa.next("done"), got = pb.next("message");
        assertThat(done.get("result").get("mine").asBoolean()).isTrue();
        assertThat(got.get("message").get("text").asText()).isEqualTo("안녕");
        assertThat(got.get("message").get("mine").asBoolean()).isFalse();
        assertThat(got.get("threadId").asLong()).isEqualTo(id);
        assertThat(got.get("unread").asInt()).isEqualTo(1);
        // 답을 못 받아 다시 보내도 한 번만 저장된다
        pa.say(message);
        assertThat(pa.next("done").get("result").get("id")).isEqualTo(done.get("result").get("id"));
        assertThat(call(HttpMethod.GET, "/direct/" + id + "/messages", b, null)).hasSize(1);

        // HTTP로 보낸 반응도 열린 화면에 온다
        long messageId = got.get("message").get("id").asLong();
        call(HttpMethod.POST, "/direct/" + id + "/messages/" + messageId + "/reactions", b, Map.of("emoji", "👍"));
        assertThat(pa.next("reactions").get("threadId").asLong()).isEqualTo(id);
        pb.next("reactions");

        pb.say(Map.of("type", "read", "threadId", id, "last", messageId, "ref", "2"));
        assertThat(pb.next("read").get("unread").asInt()).isZero();
        assertThat(call(HttpMethod.GET, "/direct", b, null).get(0).get("unread").asInt()).isZero();

        // 남의 대화에는 보내거나 읽음 처리할 수 없고, 아무 소식도 받지 않는다
        pc.say(Map.of("type", "send", "threadId", id, "text", "끼어들기", "clientId", "x", "ref", "3"));
        assertThat(pc.next("failed").get("ref").asText()).isEqualTo("3");
        pc.say(Map.of("type", "read", "threadId", id, "last", messageId, "ref", "4"));
        pc.next("failed");
        assertThat(pc.frames).isEmpty();
    }

    @Test void limitsBurst() throws Exception {
        Account a = register(), b = register();
        long id = call(HttpMethod.POST, "/direct", a, Map.of("nickname", b.name())).get("id").asLong();
        Peer pa = login(a);
        for (int i = 0; i < 6; i++) pa.say(Map.of("type", "send", "threadId", id, "text", "ㅋㅋ", "clientId", "c" + i, "ref", "" + i));
        for (int i = 0; i < 5; i++) pa.next("done");
        assertThat(pa.next("failed").get("ref").asText()).isEqualTo("5");
    }

    @Test void refusesStrangers() throws Exception {
        Peer wrong = new Peer().connect(null);
        wrong.say(Map.of("type", "auth", "token", "없는-토큰"));
        wrong.next("denied");
        assertThat(wrong.closed.get(10, TimeUnit.SECONDS).getCode()).isEqualTo(1008);
        // 로그인 확인 전에 다른 요청을 보내면 끊는다
        Peer early = new Peer().connect(null);
        early.say(Map.of("type", "send", "threadId", 1, "text", "x", "clientId", "x"));
        assertThat(early.closed.get(10, TimeUnit.SECONDS).getCode()).isEqualTo(1008);
        assertThatThrownBy(() -> new Peer().connect("https://evil.example")).isInstanceOf(ExecutionException.class);
    }

    @Test void dropsFloodAndLogout() throws Exception {
        Account a = register(), b = register();
        long id = call(HttpMethod.POST, "/direct", a, Map.of("nickname", b.name())).get("id").asLong();
        Peer flood = login(a);
        for (int i = 0; i < 80 && !flood.closed.isDone(); i++) try { flood.say(Map.of("type", "pong")); } catch (Exception closed) { break; }
        assertThat(flood.closed.get(10, TimeUnit.SECONDS).getCode()).isEqualTo(1008);

        Peer open = login(a);
        call(HttpMethod.POST, "/auth/logout", a, null);
        open.say(Map.of("type", "send", "threadId", id, "text", "로그아웃 뒤", "clientId", "late", "ref", "1"));
        open.next("denied");
        assertThat(call(HttpMethod.GET, "/direct/" + id + "/messages", b, null)).isEmpty();

        // 듣기만 하던 연결도 로그아웃한 뒤에는 상대의 메시지를 받지 못한다
        Peer listening = login(b);
        Account other = register();
        long second = call(HttpMethod.POST, "/direct", other, Map.of("nickname", b.name())).get("id").asLong();
        listening.next("threads");
        call(HttpMethod.POST, "/auth/logout", b, null);
        call(HttpMethod.POST, "/direct/" + second + "/messages", other, Map.of("text", "비밀", "clientId", "s"));
        assertThat(listening.next("denied").has("message")).isFalse();
        assertThat(listening.frames.stream().noneMatch(f -> f.has("message"))).isTrue();
    }

    // 로그인하지 않은 연결로 자리를 다 차지하지 못한다
    @Test void limitsGuestsPerAddress() throws Exception {
        List<Peer> guests = new ArrayList<>();
        try {
            for (int i = 0; i < 25; i++) guests.add(new Peer().connect(null));
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            while (open(guests) != 20 && System.nanoTime() < deadline) Thread.sleep(20);
            assertThat(open(guests)).isEqualTo(20);
        } finally {
            for (Peer guest : guests) guest.session.close();
        }
        // 서버가 닫힌 것을 다 치울 때까지 기다려 다른 시험의 자리를 막지 않는다
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (handler.guests() > 0 && System.nanoTime() < deadline) Thread.sleep(20);
        assertThat(handler.guests()).isZero();
    }

    private static long open(List<Peer> peers) { return peers.stream().filter(p -> p.session.isOpen()).count(); }

    @Test void keepsNewestConnections() throws Exception {
        Account a = register();
        Peer first = login(a);
        for (int i = 0; i < 5; i++) login(a);
        first.closed.get(10, TimeUnit.SECONDS);   // 1013으로 끊는데 Tomcat 클라이언트는 이 번호를 몰라 1002로 적는다
    }
}

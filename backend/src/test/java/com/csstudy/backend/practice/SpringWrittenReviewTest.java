package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SpringWrittenReviewTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final SpringReviewClient client = mock(SpringReviewClient.class);
    private final String answer = "필수 인자가 빌드에 영향을 준다.";
    private final SpringWrittenGrader.Item held = new SpringWrittenGrader.Item("위치", null, "보완", "보류");
    private final SpringWrittenGrader.Grade grade = new SpringWrittenGrader.Grade(1, List.of(
        new SpringWrittenGrader.Item("충족", "필수 인자", null, null), held,
        new SpringWrittenGrader.Item("미충족", null, "힌트", null),
        new SpringWrittenGrader.Item("추가 기준", null, "힌트", "보류")));

    @Test void sendOnlyHeldAndKeepOriginalDecisions() throws Exception {
        when(client.configured()).thenReturn(true);
        when(client.evaluate("문제", List.of("위치", "추가 기준"), answer))
            .thenReturn(mapper.readTree("[\"필수 인자\",\"\"]"));
        var result = new SpringHeldReview(client, true, 1, 1).review(1L, "문제", answer, grade);
        assertEquals("REVIEWED", result.status());
        assertEquals(2, result.grade().score());
        assertEquals(0, result.grade().getHeldCount());
        assertSame(grade.items().get(0), result.grade().items().get(0));
        assertSame(grade.items().get(2), result.grade().items().get(2));
        assertTrue(result.grade().items().get(1).aiReviewed());
        assertTrue(result.grade().items().get(3).aiReviewed());
        assertEquals("힌트", result.grade().items().get(3).hint());
        assertEquals(result.grade(), mapper.readValue(mapper.writeValueAsString(result.grade()), SpringWrittenGrader.Grade.class));
    }

    @Test void noHoldsDisabledOrMissingKeyNeverSend() throws Exception {
        var service = new SpringHeldReview(client, true, 3, 30);
        assertEquals("UNCHANGED", service.review(1L, "문제", answer, new SpringWrittenGrader.Grade(0, List.of())).status());
        assertEquals("DISABLED", service.review(1L, "문제", answer, grade).status());
        when(client.configured()).thenReturn(true);
        assertEquals("DISABLED", new SpringHeldReview(client, false, 3, 30).review(1L, "문제", answer, grade).status());
        verify(client, never()).evaluate(any(), any(), any());
    }

    @Test void failuresAreAtomicAndConsumeQuota() throws Exception {
        when(client.configured()).thenReturn(true);
        when(client.evaluate(any(), any(), any()))
            .thenReturn(mapper.readTree("[\"필수 인자\",\"꾸며낸 문장\"]"))
            .thenReturn(mapper.readTree("[\"필수 인자\"]"))
            .thenThrow(new IOException("timeout"));
        var service = new SpringHeldReview(client, true, 2, 3);
        var bad = service.review(1L, "문제", answer, grade);
        assertSame(grade, bad.grade());
        assertEquals("INVALID_EVIDENCE", bad.status());
        assertSame(grade, service.review(1L, "문제", answer, grade).grade());
        assertEquals("LIMIT", service.review(1L, "문제", answer, grade).status());
        assertEquals("UNAVAILABLE", service.review(2L, "문제", answer, grade).status());
        assertEquals("LIMIT", service.review(3L, "문제", answer, grade).status());
        verify(client, times(3)).evaluate(any(), any(), any());
    }

    @Test void concurrentCallDoesNotQueueOrSpendQuota() throws Exception {
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        when(client.configured()).thenReturn(true);
        when(client.evaluate(any(), any(), any())).thenAnswer(call -> {
            entered.countDown();
            release.await(3, TimeUnit.SECONDS);
            return mapper.readTree("[\"\",\"\"]");
        });
        var service = new SpringHeldReview(client, true, 2, 2);
        var task = new FutureTask<>(() -> service.review(1L, "문제", answer, grade));
        new Thread(task).start();
        try {
            assertTrue(entered.await(3, TimeUnit.SECONDS));
            assertEquals("BUSY", service.review(2L, "문제", answer, grade).status());
        } finally {
            release.countDown();
        }
        assertEquals("REVIEWED", task.get(3, TimeUnit.SECONDS).status());
        assertEquals("REVIEWED", service.review(2L, "문제", answer, grade).status());
    }

    @Test void localHttpContractAndQuotaResponse() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var body = new AtomicReference<String>();
        server.createContext("/test", exchange -> {
            body.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] data = """
                {"candidates":[{"finishReason":"STOP","content":{"parts":[{"text":"[\\\"필수 인자\\\",\\\"\\\"]"}]}}]}
                """.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, data.length);
            try (var out = exchange.getResponseBody()) { out.write(data); }
        });
        server.createContext("/limit", exchange -> {
            exchange.sendResponseHeaders(429, -1);
            exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var local = new SpringReviewClient(mapper, "test-only", URI.create(base + "/test"));
            assertEquals("REVIEWED", new SpringHeldReview(local, true, 1, 1).review(1L, "문제", answer, grade).status());
            var payload = mapper.readTree(mapper.readTree(body.get()).at("/contents/0/parts/0/text").asText());
            assertEquals(3, payload.size());
            assertEquals(answer, payload.get("answer").asText());
            assertEquals(mapper.valueToTree(List.of("위치", "추가 기준")), payload.get("criteria"));
            var limited = new SpringReviewClient(mapper, "test-only", URI.create(base + "/limit"));
            assertSame(grade, new SpringHeldReview(limited, true, 1, 1).review(1L, "문제", answer, grade).grade());
        } finally {
            server.stop(0);
        }
    }

    @Test void replayEightSyntheticHeldResponsesOffline() throws Exception {
        replay("di", "저장소를 안 주고는 이 서비스를 만들 수 없고 한번 꽂은 참조는 final이라 다른 걸로 갈아 끼우지 못해요.", "01?00", "[\"final이라 다른 걸로 갈아 끼우지 못해요\"]", "1");
        replay("prototype", "같은 이름으로 두 번 달랬는데 각자 따로 만들어 준 물건이라 주소가 달라요.", "?0000", "[\"각자 따로 만들어 준 물건\"]", "1");
        replay("prototype", "스프링이 쓸 준비까지 해 주고 건네지만 파괴 메서드를 알아서 불러 주는 서비스까지 하진 않아요.", "0?100", "[\"스프링이 쓸 준비까지 해 주고\"]", "1");
        replay("scan", "결제 서비스를 스캔 대상에 추가할 필요가 없다. com.pay도 com.shop 아래라고 본다.", "?0000", "[\"\"]", "0");
        replay("proxy", "밖에서 서비스를 부르면 원본으로 가기 전에 대리 객체부터 만나게 돼요.", "?0000", "[\"대리 객체부터 만나게 돼요.\"]", "1");
        replay("proxy", "this로 부르면 본인 코드로 곧장 가서 중간 대리자를 안 만나니까 덧붙였던 로깅도 빠져요.", "0??00", "[\"\",\"this로 부르면 본인 코드로 곧장 가서 중간 대리자를 안 만나니까 덧붙였던 로깅도 빠져요.\"]", "01");
        replay("lifecycle", "멤버를 다 채운 다음 준비 작업을 해요. 준비 작업을 할 메서드에 PostConstruct를 달아 둡니다.", "00?00", "[\"준비 작업을 할 메서드에 PostConstruct를 달아 둡니다.\"]", "1");
        replay("lifecycle", "소멸 시 연결을 닫는 건 잘못이라고 본다. 다음에 쓸 수 있게 그냥 열어 둔다.", "0000?", "[\"\"]", "0");
    }

    private void replay(String id, String text, String initial, String json, String expected) throws Exception {
        var question = new SpringWrittenPractice(mapper).question(id);
        var before = SpringWrittenGrader.grade(question, text);
        for (int i = 0; i < initial.length(); i++) {
            var item = before.items().get(i);
            assertEquals(initial.charAt(i), item.holdReason() != null ? '?' : item.evidence() == null ? '0' : '1');
        }
        var criteria = before.items().stream().filter(i -> i.holdReason() != null)
            .map(SpringWrittenGrader.Item::criterion).toList();
        when(client.configured()).thenReturn(true);
        when(client.evaluate(question.prompt(), criteria, text)).thenReturn(mapper.readTree(json));
        var result = new SpringHeldReview(client, true, 1, 1).review(1L, question.prompt(), text, before);
        assertEquals("REVIEWED", result.status());
        int cursor = 0;
        for (int i = 0; i < initial.length(); i++) {
            var item = result.grade().items().get(i);
            if (initial.charAt(i) == '?') {
                assertTrue(item.aiReviewed());
                assertEquals(expected.charAt(cursor++) == '1', item.evidence() != null);
            } else {
                assertSame(before.items().get(i), item);
            }
        }
        assertEquals(expected.length(), cursor);
        assertEquals(0, result.grade().getHeldCount());
        assertEquals(result.grade().score(), result.grade().items().stream().filter(i -> i.evidence() != null).count());
    }
}

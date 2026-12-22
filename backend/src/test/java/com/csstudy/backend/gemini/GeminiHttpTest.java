package com.csstudy.backend.gemini;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

// 실제 Gemini는 부르지 않는다. 이 PC에 잠깐 띄운 서버로만 확인한다
class GeminiHttpTest {
    private final ObjectMapper json = new ObjectMapper();
    private final GeminiHttp http = new GeminiHttp(json, Duration.ofSeconds(3));
    private final CountDownLatch release = new CountDownLatch(1);
    private final ExecutorService workers = Executors.newCachedThreadPool();
    private HttpServer server;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.setExecutor(workers);
        server.start();
    }

    @AfterEach
    void stop() {
        release.countDown();
        server.stop(0);
        workers.shutdownNow();
    }

    private URI uri(String path) {
        return URI.create("http://127.0.0.1:" + server.getAddress().getPort() + path);
    }

    private void respond(String path, int status, String body) {
        server.createContext(path, exchange -> {
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
    }

    @Test
    void buildsModelEndpoint() {
        assertEquals("https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent",
                GeminiHttp.endpoint("test-model", "generateContent").toString());
    }

    @Test
    void sendsKeyAndJsonThenReturnsParsedBody() throws Exception {
        var seen = new AtomicReference<String>();
        server.createContext("/ok", exchange -> {
            seen.set(exchange.getRequestMethod() + "|" + exchange.getRequestHeaders().getFirst("x-goog-api-key") + "|"
                    + exchange.getRequestHeaders().getFirst("Content-Type") + "|"
                    + new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] bytes = "{\"answer\":\"정답\"}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        var result = http.post(uri("/ok"), "test-key", Map.of("q", "질문"), Duration.ofSeconds(5));
        assertEquals("정답", result.path("answer").asText());
        assertEquals("POST|test-key|application/json|{\"q\":\"질문\"}", seen.get());
    }

    @Test
    void nonOkStatusBecomesExceptionWithoutLeakingBodyOrKey() {
        for (int status : new int[]{201, 400, 403, 429, 500, 503}) {
            respond("/s" + status, status, "provider-detail");
            var ex = assertThrows(GeminiHttp.StatusException.class,
                    () -> http.post(uri("/s" + status), "secret-key", Map.of(), Duration.ofSeconds(5)));
            assertEquals(status, ex.status());
            assertEquals("Gemini HTTP " + status, ex.getMessage());
        }
    }

    @Test
    void timesOutWhenServerDoesNotAnswer() {
        server.createContext("/silent", exchange -> hold());
        assertTimeout(Duration.ofSeconds(5), () -> assertThrows(HttpTimeoutException.class,
                () -> http.post(uri("/silent"), "k", Map.of(), Duration.ofMillis(300))));
    }

    @Test
    void timesOutWhenBodyStallsAfterHeaders() {
        server.createContext("/stall", exchange -> {
            exchange.sendResponseHeaders(200, 100);
            exchange.getResponseBody().write('{');
            exchange.getResponseBody().flush();
            hold();
        });
        // 본문 제한이 없으면 끝나지 않으므로 따로 끊는 시간 제한을 둔다
        assertTimeoutPreemptively(Duration.ofSeconds(5), () -> assertThrows(HttpTimeoutException.class,
                () -> http.post(uri("/stall"), "k", Map.of(), Duration.ofMillis(500))));
    }

    @Test
    void connectionFailureStaysIoException() throws Exception {
        int unused;
        try (var socket = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) { unused = socket.getLocalPort(); }
        assertThrows(java.io.IOException.class,
                () -> http.post(URI.create("http://127.0.0.1:" + unused + "/"), "k", Map.of(), Duration.ofSeconds(5)));
    }

    private void hold() {
        try { release.await(); } catch (InterruptedException ex) { Thread.currentThread().interrupt(); }
    }
}

package com.csstudy.backend.chatbot;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class EscalationClientTest {
    private final ObjectMapper json = new ObjectMapper();
    private final GeminiClient gemini = new GeminiClient(json, "", "chat", "embed");
    private final List<HybridIndex.Chunk> hits = List.of(new HybridIndex.Chunk("cs", "DB", "/db", "인덱스는 조회를 빠르게 합니다."));

    @Test
    void keyAloneTurnsItOnWithTheDefaultModel() throws Exception {
        var sent = new AtomicReference<JsonNode>();
        var auth = new AtomicReference<String>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/chat/completions", ex -> {
            sent.set(json.readTree(ex.getRequestBody()));
            auth.set(ex.getRequestHeaders().getFirst("Authorization"));
            byte[] body = json.writeValueAsBytes(Map.of("choices", List.of(Map.of("message",
                Map.of("content", "{\"intent\":\"CS\",\"answer\":\"인덱스는 조회를 빠르게 합니다. [1]\"}")))));
            ex.sendResponseHeaders(200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        server.start();
        try {
            var client = new EscalationClient(json, gemini, "http://127.0.0.1:" + server.getAddress().getPort() + "/v1", "test-key", "");
            assertTrue(client.configured());
            var reply = client.answer("인덱스는 왜 쓰나요?", hits, null);
            assertEquals(GeminiClient.Intent.CS, reply.intent());
            assertEquals("인덱스는 조회를 빠르게 합니다. [1]", reply.answer());
        } finally {
            server.stop(0);
        }
        assertEquals("gpt-6-astra", sent.get().path("model").asText());
        assertEquals("json_object", sent.get().path("response_format").path("type").asText());
        assertTrue(sent.get().path("messages").path(1).path("content").asText().contains("인덱스는 왜 쓰나요?"));
        assertEquals("Bearer test-key", auth.get());
    }

    @Test
    void withoutAKeyItStaysOff() {
        assertFalse(new EscalationClient(json, gemini, "https://api.openai.com/v1", " ", "").configured());
    }
}

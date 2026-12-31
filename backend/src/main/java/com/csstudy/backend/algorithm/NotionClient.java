package com.csstudy.backend.algorithm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

// 노션 공식 API. 키는 홈서버 .env에만 두고 머리글로 보낸다. 오류에는 상태 번호만 담고 응답 내용은 남기지 않는다
@Component
class NotionClient {

    static class NotionException extends RuntimeException {
        final int status;
        String operation = "노션";
        String description() { return operation + " 응답 " + status + (status == 404 ? ". DB 주소와 연결 권한을 확인해 주세요." : ""); }
        NotionException(int status) { super("notion " + status); this.status = status; }
    }

    // 안쪽을 읽을 블록. 다른 페이지나 DB 안까지 따라가지 않는다
    private static final Set<String> OPEN = Set.of("toggle", "heading_1", "heading_2", "heading_3", "column_list", "column",
            "callout", "quote", "bulleted_list_item", "numbered_list_item", "to_do", "paragraph", "synced_block");
    private static final int DEPTH = 3;

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final ObjectMapper json = new ObjectMapper();
    private final String api;
    private final String key;
    private final Duration gap;
    private long nextAt;

    @Autowired
    NotionClient(@Value("${app.algorithm.notion-key:}") String key) {
        this("https://api.notion.com", key, Duration.ofMillis(350)); // 노션 한도는 평균 초당 3번
    }

    NotionClient(String api, String key, Duration gap) {
        this.api = api;
        this.key = key.strip();
        this.gap = gap;
    }

    boolean enabled() { return !key.isEmpty(); }

    /** DB의 줄을 끝까지 읽는다. since가 있으면 그 뒤로 고친 것만 */
    List<JsonNode> query(String database, String since) {
        ObjectNode body = json.createObjectNode().put("page_size", 50); // 풀이 DB는 한 번에 100줄을 달라고 하면 답이 늦다
        if (since != null) {
            body.putObject("filter").put("timestamp", "last_edited_time").putObject("last_edited_time").put("on_or_after", since);
        }
        return queryPages(database, body);
    }

    List<JsonNode> solutionPages(String database, String problemId) {
        ObjectNode body = json.createObjectNode().put("page_size", 50);
        body.putObject("filter").put("property", "문제").putObject("relation").put("contains", problemId);
        return queryPages(database, body);
    }

    private List<JsonNode> queryPages(String database, ObjectNode body) {
        List<JsonNode> out = new ArrayList<>();
        while (true) {
            JsonNode page = send("POST", "/databases/" + database + "/query", body);
            page.path("results").forEach(out::add);
            if (!page.path("has_more").asBoolean()) return out;
            body.put("start_cursor", page.path("next_cursor").asText());
        }
    }

    String relatedSolutionDb(String database) {
        JsonNode properties = send("GET", "/databases/" + database, null).path("properties");
        return properties.path("문제풀이").path("relation").path("database_id").asText("");
    }

    JsonNode page(String id) { return send("GET", "/pages/" + id, null); }

    List<JsonNode> relations(String page, JsonNode property) {
        List<JsonNode> links = new ArrayList<>();
        if (!property.path("has_more").asBoolean()) {
            property.path("relation").forEach(links::add);
            return links;
        }
        String path = "/pages/" + page + "/properties/" + property.path("id").asText() + "?page_size=100";
        String cursor = "";
        while (true) {
            JsonNode result = send("GET", path + cursor, null);
            for (JsonNode item : result.path("results")) links.add(item.path("relation"));
            if (!result.path("has_more").asBoolean()) return links;
            cursor = "&start_cursor=" + result.path("next_cursor").asText();
        }
    }

    List<JsonNode> blocks(String parent) { return blocks(parent, DEPTH); }

    private List<JsonNode> blocks(String parent, int depth) {
        List<JsonNode> out = new ArrayList<>();
        String cursor = "";
        while (true) {
            JsonNode page = send("GET", "/blocks/" + parent + "/children?page_size=100" + cursor, null);
            for (JsonNode block : page.path("results")) {
                if (depth > 1 && block.path("has_children").asBoolean() && OPEN.contains(block.path("type").asText())) {
                    ((ObjectNode) block).putArray("_children").addAll(blocks(block.path("id").asText(), depth - 1));
                }
                out.add(block);
            }
            if (!page.path("has_more").asBoolean()) return out;
            cursor = "&start_cursor=" + page.path("next_cursor").asText();
        }
    }

    void update(String block, ObjectNode body) { send("PATCH", "/blocks/" + block, body); }

    void append(String parent, JsonNode children, String after) {
        ObjectNode body = json.createObjectNode();
        body.set("children", children);
        if (after != null) body.put("after", after);
        send("PATCH", "/blocks/" + parent + "/children", body);
    }

    void delete(String block) { send("DELETE", "/blocks/" + block, null); }

    JsonNode create(ObjectNode page) { return send("POST", "/pages", page); }

    private JsonNode send(String method, String path, JsonNode body) {
        boolean reads = method.equals("GET") || path.endsWith("/query"); // 읽기만 잠깐 멈춘 것에 한 번 더 시도한다
        for (int attempt = 0; ; attempt++) {
            pause();
            try {
                HttpResponse<String> response = http.send(HttpRequest.newBuilder(URI.create(api + "/v1" + path))
                        .timeout(Duration.ofSeconds(60))
                        .header("Authorization", "Bearer " + key).header("Notion-Version", "2022-06-28").header("Content-Type", "application/json")
                        .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                        .build(), HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() / 100 == 2) return json.readTree(response.body());
                if (reads && response.statusCode() >= 500 && attempt == 0) { Thread.sleep(500); continue; }
                // 429는 처리되지 않은 요청이라 어떤 요청이든 다시 보내도 된다
                if (response.statusCode() != 429 || attempt >= 3) throw new NotionException(response.statusCode());
                long wait = response.headers().firstValue("Retry-After").filter(v -> v.matches("\\d{1,2}")).map(Long::parseLong).orElse(1L);
                Thread.sleep(Math.min(wait, 10) * 1000);
            } catch (IOException e) {
                if (!reads || attempt > 0) throw new NotionException(0);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new NotionException(0);
            }
        }
    }

    private void pause() {
        long wait;
        synchronized (this) {
            long now = System.nanoTime(), at = Math.max(now, nextAt);
            nextAt = at + gap.toNanos();
            wait = at - now;
        }
        if (wait <= 0) return;
        try { Thread.sleep(wait / 1_000_000, (int) (wait % 1_000_000)); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new NotionException(0); }
    }
}

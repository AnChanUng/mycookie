package com.csstudy.backend.algorithm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

// 테스트용 노션. 페이지와 블록을 메모리에 두고 실제 API와 같은 모양으로 답한다
class FakeNotion implements AutoCloseable {
    final ObjectMapper json = new ObjectMapper();
    final Map<String, ObjectNode> problems = new LinkedHashMap<>(), solutions = new LinkedHashMap<>();
    final Map<String, List<ObjectNode>> children = new HashMap<>();
    final List<String> calls = Collections.synchronizedList(new ArrayList<>());
    Instant now = Instant.parse("2026-12-01T00:00:00Z");
    String relatedDb = "";
    boolean down;
    boolean solutionsHidden;
    int failAfter; // 이만큼 답한 뒤부터 멈춘다
    int failNext; // 다음 요청에 돌려줄 오류 번호
    private int next = 1;
    private final HttpServer server;

    FakeNotion() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
    }

    String url() { return "http://127.0.0.1:" + server.getAddress().getPort(); }
    @Override public void close() { server.stop(0); }

    String problem(String title, String week) { return problem(title, week, "https://example.test/p" + next); }

    String problem(String title, String week, String url) {
        String id = "p" + next++;
        ObjectNode row = row(id), props = (ObjectNode) row.get("properties");
        text(props.putObject("문제이름").put("type", "title"), "title", title);
        props.putObject("url").put("type", "url").put("url", url);
        props.putObject("주차").put("type", "multi_select").putArray("multi_select").addObject().put("name", week);
        problems.put(id, row);
        return id;
    }

    String solution(String problem, String member, ObjectNode... blocks) {
        String id = "s" + next++;
        ObjectNode row = row(id), props = (ObjectNode) row.get("properties");
        text(props.putObject("이름").put("type", "title"), "title", member);
        props.putObject("담당자").putArray("multi_select").addObject().put("name", member);
        props.putObject("문제").putArray("relation").addObject().put("id", problem);
        solutions.put(id, row);
        put(id, null, List.of(blocks));
        return id;
    }

    ObjectNode block(String type, String text, ObjectNode... inner) {
        ObjectNode out = json.createObjectNode().put("type", type);
        text(out.putObject(type), "rich_text", text);
        if (type.equals("code")) ((ObjectNode) out.get("code")).put("language", "javascript");
        if (inner.length > 0) out.putArray("inner").addAll(List.of(inner));
        return out;
    }

    void edit(String page) { solutions.get(page).put("last_edited_time", minute()); }
    void link(String problem, String... pages) {
        ObjectNode props = (ObjectNode) problems.get(problem).get("properties");
        var relation = props.putObject("문제풀이").putArray("relation");
        for (String page : pages) relation.addObject().put("id", page);
    }
    List<String> shape(String page) {
        return children.getOrDefault(page, List.of()).stream().map(b -> b.path("type").asText() + ":" + SolutionBody.text(b)).toList();
    }

    private String minute() { return now.toString().substring(0, 16) + ":00.000Z"; }
    private ObjectNode row(String id) {
        ObjectNode row = json.createObjectNode().put("id", id).put("created_time", minute()).put("last_edited_time", minute());
        row.putObject("properties");
        return row;
    }
    private void text(ObjectNode into, String field, String text) {
        ArrayNode parts = into.putArray(field);
        if (!text.isEmpty()) parts.addObject().put("plain_text", text);
    }

    private void put(String parent, String after, Iterable<? extends JsonNode> blocks) {
        List<ObjectNode> list = children.computeIfAbsent(parent, k -> new ArrayList<>());
        int at = list.size();
        if (after != null) for (int i = 0; i < list.size(); i++) if (list.get(i).get("id").asText().equals(after)) at = i + 1;
        for (JsonNode raw : blocks) {
            ObjectNode block = raw.deepCopy();
            String id = "b" + next++;
            JsonNode inner = block.remove("inner");
            if (inner == null && block.path(block.path("type").asText()) instanceof ObjectNode data) inner = data.remove("children");
            block.put("id", id).put("has_children", inner != null);
            plain(block);
            list.add(at++, block);
            if (inner != null) put(id, null, inner);
        }
    }

    // 실제 노션처럼 보낸 text.content를 plain_text로 돌려준다
    private void plain(ObjectNode block) {
        for (JsonNode part : block.path(block.path("type").asText()).path("rich_text")) {
            String content = part.path("text").path("content").asText(null);
            if (content == null) continue;
            if (content.length() > 2000) throw new IllegalArgumentException("too long");
            ((ObjectNode) part).put("plain_text", content);
        }
    }

    private synchronized void handle(HttpExchange http) throws java.io.IOException {
        String method = http.getRequestMethod(), path = http.getRequestURI().getPath();
        JsonNode body = json.readTree(http.getRequestBody().readAllBytes());
        calls.add(method + " " + path);
        int status = 200;
        ObjectNode out = json.createObjectNode();
        try {
            String[] part = path.split("/");
            if (down || failAfter > 0 && calls.size() > failAfter) status = 500;
            else if (failNext > 0) { status = failNext; failNext = 0; http.getResponseHeaders().add("Retry-After", "0"); }
            else if (!"Bearer key".equals(http.getRequestHeaders().getFirst("Authorization"))) status = 401;
            else if (solutionsHidden && path.equals("/v1/databases/solutions/query")) status = 404;
            else if (path.endsWith("/query")) {
                List<ObjectNode> rows = new ArrayList<>((part[3].equals("problems") ? problems : solutions).values());
                String since = body.path("filter").path("last_edited_time").path("on_or_after").asText("");
                if (!since.isEmpty()) rows.removeIf(r -> Instant.parse(r.get("last_edited_time").asText()).isBefore(Instant.parse(since)));
                String problem = body.at("/filter/relation/contains").asText("");
                if (!problem.isEmpty()) rows.removeIf(r -> !r.at("/properties/문제/relation/0/id").asText().equals(problem));
                int from = body.path("start_cursor").asInt(0), to = Math.min(rows.size(), from + 2); // 두 줄씩 나눠 준다
                out.putArray("results").addAll(rows.subList(from, to));
                out.put("has_more", to < rows.size()).put("next_cursor", Integer.toString(to));
            } else if (part[2].equals("databases") && method.equals("GET")) {
                out.putObject("properties").putObject("문제풀이").putObject("relation").put("database_id", relatedDb);
            } else if (part[2].equals("pages") && method.equals("GET")) {
                if (solutions.containsKey(part[3])) out = solutions.get(part[3]);
                else status = 404;
            }
            else if (part[2].equals("pages")) {
                JsonNode props = body.get("properties");
                String id = solution(props.at("/문제/relation/0/id").asText(), props.at("/담당자/multi_select/0/name").asText());
                put(id, null, body.get("children"));
                out = solutions.get(id);
            } else if (path.endsWith("/children") && method.equals("GET")) {
                out.putArray("results").addAll(children.getOrDefault(part[3], List.of()));
                out.put("has_more", false);
            } else if (path.endsWith("/children")) { put(part[3], body.path("after").asText(null), body.get("children")); touch(part[3]); }
            else for (var entry : children.entrySet()) {
                ObjectNode found = entry.getValue().stream().filter(b -> b.get("id").asText().equals(part[3])).findFirst().orElse(null);
                if (found == null) continue;
                if (method.equals("DELETE")) entry.getValue().remove(found);
                else { ((ObjectNode) found.get("code")).setAll((ObjectNode) body.get("code")); plain(found); }
                touch(entry.getKey());
                break;
            }
        } catch (RuntimeException e) { status = 400; }
        byte[] bytes = json.writeValueAsString(out).getBytes(StandardCharsets.UTF_8);
        http.sendResponseHeaders(status, bytes.length);
        try (var stream = http.getResponseBody()) { stream.write(bytes); }
    }

    private void touch(String page) { if (solutions.containsKey(page)) edit(page); }
}

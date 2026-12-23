package com.csstudy.backend.algorithm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 개인 풀이 페이지의 내용. 페이지는 "전략", "코드", "회고" 제목으로 나뉜다.
 * 전략이나 회고에 붙인 코드 조각은 풀이로 세지 않고, 코드 칸에 실제 코드가 있을 때만 푼 것으로 본다.
 */
record SolutionBody(String strategy, List<Code> codes, String retro, boolean retroEditable) {

    // 노션 코드 블록 하나. label은 접힌 칸 안에 있을 때 그 칸의 제목
    record Code(String id, String language, String text, String label) {}

    // 회고 칸의 블록과 화면에 보이는 글(마크다운). 고칠 때 바뀐 블록만 찾는 데 쓴다
    record Line(String id, String text) {}

    // 페이지에서 쓰기에 필요한 위치
    record Layout(SolutionBody body, String codeHeading, String retroHeading, List<Line> retroLines) {}

    static final String HIDDEN = "(노션에서 볼 수 있는 내용)";
    private static final JsonNodeFactory JSON = JsonNodeFactory.instance;
    private static final int TEXT_LIMIT = 2000; // 노션이 글 조각 하나에 받는 글자 수
    private static final Pattern LIST = Pattern.compile("^(- \\[( |x)] |- |\\d+\\. )(.*)$");

    boolean solved() { return codes.stream().anyMatch(c -> !c.text().isBlank()); }

    /** 화면에서 고치기 시작한 내용이 지금 노션 내용과 같은지 견줄 값 */
    String version() {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            for (Code code : codes) digest.update((code.id() + "\0" + code.text() + "\0").getBytes(StandardCharsets.UTF_8));
            digest.update(retro.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest.digest(), 0, 12);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** 블록 번호와 언어를 빼고 글만 견줄 값. 같은 글이면 어디서 왔든 같다 */
    String mark() {
        List<Code> plain = codes.stream().filter(c -> !c.text().isBlank()).map(c -> new Code("", "", c.text().strip(), "")).toList();
        return new SolutionBody("", plain, strategy.strip() + "\0" + retro.strip(), true).version();
    }

    boolean empty() { return !solved() && strategy.isBlank() && retro.isBlank(); }

    /** blocks: 노션 블록 목록. 안쪽 블록은 각 블록의 "_children"에 붙어 있다 */
    static Layout parse(List<JsonNode> blocks) {
        List<String> strategy = new ArrayList<>();
        List<Code> codes = new ArrayList<>(), loose = new ArrayList<>();
        List<Line> retro = new ArrayList<>();
        String section = "", codeHeading = null, retroHeading = null;
        boolean editable = true;
        for (JsonNode block : blocks) {
            String type = block.path("type").asText();
            if (type.startsWith("heading_")) {
                String title = text(block).replaceAll("[^가-힣A-Za-z]", "");
                String next = title.startsWith("전략") ? "전략" : title.startsWith("코드") ? "코드" : title.startsWith("회고") ? "회고" : null;
                if (next != null) {
                    section = next;
                    if (next.equals("코드") && codeHeading == null) codeHeading = block.path("id").asText();
                    if (next.equals("회고") && retroHeading == null) retroHeading = block.path("id").asText();
                    JsonNode inner = block.path("_children"); // 제목을 접는 칸으로 만든 페이지
                    if (next.equals("코드")) collect(inner, "", codes);
                    for (JsonNode child : inner) {
                        if (next.equals("전략")) strategy.add(markdown(child));
                        if (next.equals("회고")) { retro.add(new Line(child.path("id").asText(), markdown(child))); editable = false; }
                    }
                    continue;
                }
            }
            switch (section) {
                case "전략" -> strategy.add(markdown(block));
                case "코드" -> collect(List.of(block), "", codes);
                case "회고" -> {
                    if (type.equals("child_database") || type.equals("child_page")) editable = false;
                    String line = markdown(block);
                    if (line.contains(HIDDEN) || block.path("has_children").asBoolean() || !plain(block)) editable = false;
                    retro.add(new Line(block.path("id").asText(), line));
                }
                default -> collect(List.of(block), "", loose);
            }
        }
        if (codeHeading == null) codes.addAll(loose); // 제목 없이 코드만 붙인 페이지
        SolutionBody body = new SolutionBody(String.join("\n", strategy).strip(), List.copyOf(codes),
                String.join("\n", retro.stream().map(Line::text).toList()).strip(), editable);
        return new Layout(body, codeHeading, retroHeading, retro);
    }

    private static void collect(Iterable<JsonNode> blocks, String label, List<Code> into) {
        for (JsonNode block : blocks) {
            if (block.path("type").asText().equals("code")) {
                into.add(new Code(block.path("id").asText(), block.path("code").path("language").asText("plain text"), text(block), label));
            }
            String own = text(block);
            collect(block.path("_children"), block.path("type").asText().equals("code") || own.isBlank() ? label : own, into);
        }
    }

    static String text(JsonNode block) {
        StringBuilder out = new StringBuilder();
        for (JsonNode part : block.path(block.path("type").asText()).path("rich_text")) out.append(part.path("plain_text").asText());
        return out.toString();
    }

    // 링크, 굵은 글씨, 색, 멘션처럼 글자만으로 다시 만들 수 없는 것이 있으면 false. 웹에서 고치다 사라지지 않게 읽기만 한다
    private static boolean plain(JsonNode block) {
        JsonNode content = block.path(block.path("type").asText());
        if (!List.of("", "default").contains(content.path("color").asText(""))) return false;
        if (block.path("type").asText().equals("code") && !LANGUAGES.contains(content.path("language").asText())) return false;
        for (JsonNode part : content.path("rich_text")) {
            if (!part.path("type").asText("text").equals("text") || part.path("href").isTextual()) return false;
            for (JsonNode mark : part.path("annotations")) if (mark.asBoolean() || mark.isTextual() && !mark.asText().equals("default")) return false;
        }
        return true;
    }

    // 화면에 보일 글. 굵은 글씨, 코드, 링크를 마크다운으로 옮긴다
    private static String inline(JsonNode block) {
        StringBuilder out = new StringBuilder();
        for (JsonNode part : block.path(block.path("type").asText()).path("rich_text")) {
            String text = part.path("plain_text").asText(), core = text.strip();
            JsonNode marks = part.path("annotations");
            if (!core.isEmpty() && !core.contains("\n")) {
                String styled = marks.path("code").asBoolean() ? "`" + core + "`" : core;
                if (marks.path("bold").asBoolean()) styled = "**" + styled + "**";
                if (marks.path("strikethrough").asBoolean()) styled = "~~" + styled + "~~";
                if (part.path("href").asText("").matches("https?://[^\\s()<>]+")) styled = "[" + styled + "](" + part.path("href").asText() + ")";
                text = text.replace(core, styled);
            }
            out.append(text);
        }
        return out.toString();
    }

    private static String markdown(JsonNode block) {
        String type = block.path("type").asText(), text = type.equals("code") ? text(block) : inline(block);
        String own = switch (type) {
            case "paragraph", "toggle", "callout" -> text;
            case "bulleted_list_item" -> "- " + text;
            case "numbered_list_item" -> "1. " + text;
            case "to_do" -> (block.path("to_do").path("checked").asBoolean() ? "- [x] " : "- [ ] ") + text;
            case "quote" -> "> " + text;
            case "heading_1", "heading_2", "heading_3" -> "#### " + text;
            case "code" -> "```" + block.path("code").path("language").asText() + "\n" + text + "\n```";
            case "divider" -> "---";
            default -> HIDDEN;
        };
        // 화면에서 다시 만들 수 없는 종류는 읽기만 한다
        if (List.of("toggle", "callout").contains(type)) own += "\n" + HIDDEN;
        StringBuilder out = new StringBuilder(own);
        for (JsonNode child : block.path("_children")) out.append('\n').append(markdown(child).indent(2).stripTrailing());
        return out.toString();
    }

    /** 회고에서 바뀐 부분만: 지울 블록, 새로 넣을 블록, 넣을 자리(이 블록 다음. null이면 맨 앞) */
    record Change(List<String> remove, ArrayNode add, String after) {}

    static Change diff(List<Line> before, String now) {
        List<String> lines = new ArrayList<>(List.of(now.strip().split("\n", -1)));
        if (now.isBlank()) lines.clear();
        // 앞뒤 빈 줄은 화면에 보이지 않으니 노션에 그대로 둔다
        int lead = 0, last = before.size();
        while (last > 0 && before.get(last - 1).text().isBlank()) last--;
        while (lead < last && before.get(lead).text().isBlank()) lead++;
        String anchor = lead == 0 ? null : before.get(lead - 1).id();
        before = before.subList(lead, last);
        int head = 0, from = 0;
        while (head < before.size() && matches(before.get(head), lines, from)) from += size(before.get(head++));
        int tail = before.size(), to = lines.size();
        while (tail > head && matches(before.get(tail - 1), lines, to - size(before.get(tail - 1))) && to - size(before.get(tail - 1)) >= from) {
            to -= size(before.get(--tail));
        }
        // 코드 칸(```)의 짝이 나뉘면 뒤쪽을 맞추지 않고 통째로 다시 쓴다
        if (lines.subList(from, to).stream().filter(l -> l.startsWith("```")).count() % 2 != 0) { tail = before.size(); to = lines.size(); }
        return new Change(before.subList(head, tail).stream().map(Line::id).toList(), blocks(lines.subList(from, to)),
                head == 0 ? anchor : before.get(head - 1).id());
    }

    private static int size(Line line) { return line.text().split("\n", -1).length; }

    private static boolean matches(Line line, List<String> lines, int from) {
        int size = size(line);
        return from >= 0 && from + size <= lines.size() && String.join("\n", lines.subList(from, from + size)).equals(line.text());
    }

    /** 화면에서 쓴 글을 노션 블록으로 바꾼다 */
    static ArrayNode blocks(List<String> lines) {
        ArrayNode out = JSON.arrayNode();
        for (int i = 0; i < lines.size(); i++) {
            String line = lines.get(i);
            if (line.startsWith("```")) {
                int end = i + 1;
                while (end < lines.size() && !lines.get(end).equals("```")) end++;
                out.add(code(String.join("\n", lines.subList(i + 1, Math.min(end, lines.size()))), line.substring(3).strip()));
                i = end;
                continue;
            }
            if (line.equals("---")) { ObjectNode rule = JSON.objectNode().put("type", "divider"); rule.putObject("divider"); out.add(rule); continue; }
            Matcher list = LIST.matcher(line);
            if (list.matches()) {
                String mark = list.group(1), text = list.group(3);
                if (mark.startsWith("- [")) {
                    ObjectNode todo = block("to_do", text);
                    ((ObjectNode) todo.path("to_do")).put("checked", mark.contains("x"));
                    out.add(todo);
                } else out.add(block(mark.equals("- ") ? "bulleted_list_item" : "numbered_list_item", text));
            } else if (line.startsWith("> ")) out.add(block("quote", line.substring(2)));
            else if (line.startsWith("#### ")) out.add(block("heading_3", line.substring(5)));
            else out.add(block("paragraph", line));
        }
        return out;
    }

    static ObjectNode block(String type, String text) {
        ObjectNode out = JSON.objectNode().put("type", type);
        out.putObject(type).set("rich_text", richText(text));
        return out;
    }

    static ObjectNode code(String text, String language) {
        ObjectNode out = block("code", text);
        ((ObjectNode) out.path("code")).put("language", LANGUAGES.contains(language) ? language : "plain text");
        return out;
    }

    static final List<String> LANGUAGES = List.of("java", "python", "javascript", "typescript", "c++", "c", "c#", "kotlin", "sql", "plain text");

    static ArrayNode richText(String text) {
        ArrayNode out = JSON.arrayNode();
        for (int at = 0; at < text.length(); ) {
            int end = Math.min(text.length(), at + TEXT_LIMIT);
            if (end < text.length() && Character.isHighSurrogate(text.charAt(end - 1))) end--;
            out.addObject().put("type", "text").putObject("text").put("content", text.substring(at, end));
            at = end;
        }
        return out;
    }
}

package com.csstudy.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// 학습 메일 맨 위에 싣는 "오늘의 면접 질문". 사이트 문제(content/*.md)의 기본 면접 질문을 하루에 하나씩 돌려 쓴다.
// 메일용으로 따로 쓴 설명(newsletter/basic-letters.json)이 있는 질문을 그 순서대로 먼저 보내고,
// 나머지는 문제 파일의 답변에서 코드와 표를 뺀 글을 싣는다. 심화(ADVANCED) 질문은 빼고, 과목을 돌아가며 섞는다
@Component
public class NewsletterBasicQuestions {

    public record FollowUp(String q, String a) {}

    // 메일용으로 따로 쓴 설명. explanation은 문단 목록, blogKeywords는 실무 사례 글을 고를 때 제목에서 찾을 말
    public record Written(String file, String question, String answer, List<String> explanation, String pitfall,
                          List<FollowUp> followUps, List<String> blogKeywords, String title, boolean inPlace) {}

    /**
     * shortAnswer: 30초 답변. explanation: 마크다운 문단 목록. pitfall: 자주 하는 실수(쓴 설명에만 있다).
     * tip: 문제 파일의 면접 팁(쓴 설명이 없을 때만 쓴다). blogKeywords가 비면 실무 사례는 다른 방법으로 고른다.
     */
    public record BasicQuestion(String file, String title, String category, String question, String shortAnswer,
                                List<String> explanation, String pitfall, String tip, List<FollowUp> followUps,
                                List<String> keywords, List<String> blogKeywords) {}

    // 과목을 돌아가는 순서. 목록에 없는 과목은 뒤에 붙는다
    private static final List<String> CATEGORY_ORDER = List.of(
            "spring", "java", "database", "network", "operating-system", "data-structure", "software-engineering", "algorithm");
    private static final int SHORT_ANSWER_LIMIT = 260;
    // 자세한 설명은 소제목 단위로 이만큼까지 싣는다. 넘치는 뒷부분은 사이트에서 본다
    private static final int DETAIL_LIMIT = 2200;

    private final List<BasicQuestion> questions;
    private final java.util.Set<String> inPlaceFiles;

    public NewsletterBasicQuestions(ObjectMapper json) throws IOException {
        List<Written> written;
        try (InputStream in = new ClassPathResource("newsletter/basic-letters.json").getInputStream()) {
            written = json.readValue(in, new TypeReference<List<Written>>() {});
        }
        Map<String, Written> byFile = new LinkedHashMap<>();
        for (Written w : written) byFile.put(w.file(), w);
        inPlaceFiles = written.stream().filter(Written::inPlace).map(Written::file).collect(java.util.stream.Collectors.toUnmodifiableSet());
        Resource[] files = new PathMatchingResourcePatternResolver().getResources("classpath*:content/**/*.md");
        Map<String, List<Parsed>> byCategory = new LinkedHashMap<>();
        for (String category : CATEGORY_ORDER) byCategory.put(category, new ArrayList<>());
        for (Resource file : files) {
            Parsed parsed = parse(file, byFile);
            if (parsed != null) byCategory.computeIfAbsent(parsed.question.category(), k -> new ArrayList<>()).add(parsed);
        }
        // 과목 안에서는 기초부터, 같은 난이도는 파일 이름 순서
        Comparator<Parsed> order = Comparator.comparingInt((Parsed p) -> "BASIC".equals(p.difficulty) ? 0 : 1)
                .thenComparing(p -> p.question.file());
        byCategory.values().forEach(list -> list.sort(order));
        // 설명을 쓴 질문을 쓴 순서대로 먼저, 그다음 나머지를 과목별로 돌아가며
        Map<String, BasicQuestion> all = new LinkedHashMap<>();
        byCategory.values().forEach(list -> list.forEach(p -> all.put(p.question.file(), p.question)));
        List<BasicQuestion> mixed = new ArrayList<>();
        for (Written w : written) {
            BasicQuestion q = all.get(w.file());
            if (q == null) throw new IllegalStateException("학습 메일 설명의 문제 파일이 없습니다: " + w.file());
            if (!w.inPlace()) mixed.add(q);
        }
        for (int round = 0; ; round++) {
            boolean any = false;
            for (List<Parsed> list : byCategory.values()) {
                if (round < list.size()) {
                    any = true;
                    BasicQuestion q = list.get(round).question;
                    if (!byFile.containsKey(q.file()) || inPlaceFiles.contains(q.file())) mixed.add(q);
                }
            }
            if (!any) break;
        }
        this.questions = List.copyOf(mixed);
        if (questions.isEmpty()) throw new IllegalStateException("학습 메일에 쓸 기본 질문(content/*.md)이 없습니다");
    }

    boolean isReplacement(BasicQuestion question) {
        return inPlaceFiles.contains(question.file());
    }

    public int size() {
        return questions.size();
    }

    /** 세트 순번(1부터)에 맞는 오늘의 질문. 질문이 다 돌면 처음부터 다시 쓴다. */
    public BasicQuestion forDay(int day) {
        return questions.get(Math.floorMod(day - 1, questions.size()));
    }

    private record Parsed(BasicQuestion question, String difficulty) {}

    private static Parsed parse(Resource file, Map<String, Written> byFile) throws IOException {
        String raw = new String(file.getInputStream().readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n");
        if (!raw.startsWith("---\n")) return null;
        int end = raw.indexOf("\n---", 4);
        if (end < 0) return null;
        Map<String, String> front = new LinkedHashMap<>();
        for (String line : raw.substring(4, end).split("\n")) {
            int colon = line.indexOf(':');
            if (colon > 0) front.put(line.substring(0, colon).trim(), line.substring(colon + 1).trim().replaceAll("^\"|\"$", ""));
        }
        String difficulty = front.getOrDefault("difficulty", "BASIC").toUpperCase();
        String title = front.get("title");
        if (title == null || "ADVANCED".equals(difficulty)) return null;
        String body = raw.substring(end + 4);
        String question = section(body, "질문").strip();
        String answer = shortAnswer(section(body, "답변"));
        if (question.isEmpty()) return null;
        List<String> keywords = new ArrayList<>();
        for (String line : section(body, "핵심 키워드").split("\n")) {
            String k = line.replaceFirst("^\\s*[-*]\\s*", "").strip();
            if (!k.isEmpty()) keywords.add(k);
        }
        String name = file.getFilename() == null ? title : file.getFilename();
        String category = front.getOrDefault("category", "etc");
        String id = category + "/" + name;
        Written w = byFile.get(id);
        if (w != null) {
            String mailQuestion = w.question() == null || w.question().isBlank() ? question : w.question();
            return new Parsed(new BasicQuestion(id, w.title() == null ? title : w.title(), category, mailQuestion, w.answer(), List.copyOf(w.explanation()), w.pitfall(), "",
                    List.copyOf(w.followUps()), List.copyOf(keywords), List.copyOf(w.blogKeywords())), difficulty);
        }
        if (answer.isEmpty()) return null;
        String full = section(body, "답변");
        String detail = detail(full);
        return new Parsed(new BasicQuestion(id, title, category, question, answer, detail.isEmpty() ? List.of() : List.of(detail), "",
                tip(full), List.of(), List.copyOf(keywords), List.of()), difficulty);
    }

    // 답변의 소제목(###)부터 코드와 표를 빼고 글과 목록만 모은다. 소제목은 굵은 글씨 줄로 바꾸고, 면접 팁은 따로 싣는다
    private static String detail(String answer) {
        StringBuilder out = new StringBuilder();
        StringBuilder block = new StringBuilder();
        boolean started = false, code = false, skip = false;
        for (String row : (answer + "\n### 끝").split("\n")) {
            if (row.startsWith("```")) { code = !code; continue; }
            if (code) continue;
            if (row.startsWith("### ")) {
                // 앞 소제목 묶음을 넣을 자리가 남았으면 넣는다(첫 묶음은 길어도 넣는다)
                if (started && !skip && block.toString().strip().contains("\n")) {
                    if (out.length() > 0 && out.length() + block.length() > DETAIL_LIMIT) break;
                    out.append(block);
                }
                block.setLength(0);
                started = true;
                String name = row.substring(4).strip();
                skip = name.contains("면접 팁") || name.contains("면접 포인트");
                block.append("**").append(name).append("**\n");
                continue;
            }
            if (!started || skip || row.strip().startsWith("|")) continue;
            block.append(row).append("\n");
        }
        return out.toString().replaceAll("\n{3,}", "\n\n").strip();
    }

    private static String tip(String answer) {
        int start = answer.indexOf("### 면접 팁");
        if (start < 0) start = answer.indexOf("### 면접 포인트");
        if (start < 0) return "";
        start = answer.indexOf('\n', start) + 1;
        int end = answer.indexOf("\n### ", start);
        String raw = end < 0 ? answer.substring(start) : answer.substring(start, end);
        return raw.replaceAll("(?s)```.*?```", "").strip();
    }

    // "## 이름" 다음 줄부터 다음 "## " 앞까지
    private static String section(String body, String name) {
        int start = body.indexOf("## " + name + "\n");
        if (start < 0) return "";
        start = body.indexOf('\n', start) + 1;
        int end = body.indexOf("\n## ", start);
        return end < 0 ? body.substring(start) : body.substring(start, end);
    }

    // 답변 앞쪽의 글 문단만 모은다(소제목, 코드, 표, 목록이 나오면 멈춘다). 너무 길면 문장 단위로 자른다
    private static String shortAnswer(String answer) {
        StringBuilder out = new StringBuilder();
        for (String paragraph : answer.strip().split("\n\\s*\n")) {
            String p = paragraph.strip();
            if (p.isEmpty() || p.startsWith("#") || p.startsWith("```") || p.startsWith("|") || p.startsWith(">")
                    || p.matches("(?s)^([-*]|\\d+\\.)\\s.*") || p.startsWith("**")) break;
            String joined = p.replaceAll("\\s*\n\\s*", " ");
            if (out.length() > 0 && out.length() + joined.length() > SHORT_ANSWER_LIMIT) break;
            if (out.length() > 0) out.append(' ');
            out.append(joined);
            if (out.length() >= SHORT_ANSWER_LIMIT / 2) break;
        }
        String text = out.toString();
        if (text.length() <= SHORT_ANSWER_LIMIT) return text;
        StringBuilder cut = new StringBuilder();
        for (String sentence : text.split("(?<=[.!?])\\s+")) {
            if (cut.length() > 0 && cut.length() + sentence.length() + 1 > SHORT_ANSWER_LIMIT) break;
            if (cut.length() > 0) cut.append(' ');
            cut.append(sentence);
        }
        return cut.toString();
    }
}

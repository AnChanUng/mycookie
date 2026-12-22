package com.csstudy.backend.service;

import com.csstudy.backend.entity.Question;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;

/** Packaged learning notes supply the rubric without changing stored answers or old grades. */
final class GradingRubrics {
    private record Key(String title, String question) {}
    private static final Pattern TITLE = Pattern.compile("(?m)^title:\\h*(.+)$");
    private static final Pattern ITEM = Pattern.compile("(?m)^\\h*[-*+]\\h+(.+)$");
    private static final Pattern LIST_SUFFIX = Pattern.compile(
            "(?:은|는|이|가)?\\h*(?:모두|전부|매우|정말)?\\h*(?:중요하다|중요합니다|필요하다|필수다|핵심이다)[.!?]*$");
    private static final Pattern FENCE = Pattern.compile("(?ms)^\\h*(\u0060\u0060\u0060|~~~).*?^\\h*\\1\\h*$");
    private static final Map<String, List<String>> ALIASES = loadAliases();
    private record Note(List<GradingKeyword> terms, Set<String> labels) {}
    private static final Map<Key, Note> NOTES = load();

    private GradingRubrics() {}

    private static Map<String, List<String>> loadAliases() {
        var aliases = new HashMap<String, List<String>>();
        try {
            String text = new ClassPathResource("grading-concepts.txt").getContentAsString(StandardCharsets.UTF_8);
            for (String row : text.lines().map(String::strip).toList()) {
                if (row.isEmpty() || row.startsWith("#")) continue;
                var parts = List.of(row.split("\\|", -1));
                if (parts.size() < 2 || parts.stream().anyMatch(String::isBlank)
                        || aliases.putIfAbsent(parts.get(0), parts.subList(1, parts.size())) != null) {
                    throw new IllegalArgumentException("Invalid grading concept: " + row);
                }
            }
            return Map.copyOf(aliases);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    // Exclude copied lines from concept credit. Store the original answer unchanged.
    static String explanation(Question question, String answer) {
        Note note = lookup(question);
        if (note != null && answer.contains(",")) {
            var labels = new HashSet<>(note.labels());
            note.terms().forEach(term -> labels.add(lineKey(term.name())));
            String list = LIST_SUFFIX.matcher(answer.strip()).replaceFirst("");
            if (Arrays.stream(list.split(",")).map(GradingRubrics::lineKey).allMatch(labels::contains)) return "";
        }
        Set<String> copied = new HashSet<>();
        if (question.getTitle() != null) copied.add(lineKey(question.getTitle()));
        if (question.getContent() != null) question.getContent().lines().map(GradingRubrics::lineKey)
                .filter(key -> !key.isEmpty()).forEach(copied::add);
        if (copied.isEmpty()) return answer;
        return answer.lines().filter(line -> !copied.contains(lineKey(line)))
                .collect(java.util.stream.Collectors.joining("\n"));
    }

    private static String lineKey(String line) {
        return line.replaceAll("^\\h*(?:>\\h*|#{1,6}\\h+)+", "")
                .replaceAll("[\\s*~?!.,:]+", "").toLowerCase(Locale.ROOT);
    }

    static List<GradingKeyword> find(Question question) {
        Note note = lookup(question);
        return note == null ? List.of() : note.terms();
    }

    private static Note lookup(Question question) {
        if (question.getTitle() == null || question.getContent() == null) return null;
        return NOTES.get(new Key(question.getTitle().strip(),
                question.getContent().replace("\r\n", "\n").strip()));
    }

    private static Map<Key, Note> load() {
        var notes = new HashMap<Key, Note>();
        try {
            var weights = GradingWeights.load();
            var files = new PathMatchingResourcePatternResolver().getResources("classpath*:content/**/*.md");
            for (var file : files) {
                String text = file.getContentAsString(StandardCharsets.UTF_8).replace("\r\n", "\n");
                int end = text.indexOf("\n---", 4);
                if (!text.startsWith("---\n") || end < 0) continue;
                var title = TITLE.matcher(text.substring(0, end));
                if (!title.find()) continue;
                String body = text.substring(end + 4);
                String prompt = section(body, "질문");
                if (prompt.isBlank()) continue;
                Key key = new Key(title.group(1).strip().replaceAll("^\"|\"$", ""), prompt);
                var terms = keywords(body);
                var labels = terms.stream().map(term -> lineKey(term.name())).collect(java.util.stream.Collectors.toSet());
                var rule = weights.remove(file.getFilename());
                if (rule != null) terms = GradingWeights.apply(terms, rule);
                // If two resources disagree, never choose a rubric by filesystem order.
                notes.merge(key, new Note(terms, Set.copyOf(labels)),
                        (a, b) -> a.equals(b) ? a : new Note(List.of(), Set.of()));
            }
            if (!weights.isEmpty()) throw new IllegalArgumentException("Unknown grading notes: " + weights.keySet());
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read grading rubrics", e);
        }
        return Map.copyOf(notes);
    }

    private static String section(String body, String name) {
        var heading = Pattern.compile("(?m)^##\\h+" + name + "\\h*$").matcher(body);
        if (!heading.find()) return "";
        int end = body.indexOf("\n## ", heading.end());
        return body.substring(heading.end(), end < 0 ? body.length() : end).strip();
    }

    static List<GradingKeyword> keywords(String markdown) {
        String text = FENCE.matcher(markdown.replace("\r\n", "\n")).replaceAll("");
        var items = ITEM.matcher(section(text, "핵심 키워드"));
        Set<String> terms = new LinkedHashSet<>();
        while (items.find()) {
            String line = items.group(1).replace("**", "").replace("\u0060", "").strip();
            // Split enumerations, but preserve I/O, TCP/IP, formulas and parentheses.
            for (String part : line.split("(?:,\\h*|\\h+(?:/|vs)\\h+)(?![^()]*\\))")) {
                String term = part.strip().replace(',', '·');
                if (term.isBlank()) continue;
                // A pipe denotes alternative expressions for one scoring item.
                var variants = new LinkedHashSet<>(Arrays.asList(term.split("\\h+\\|\\h+")));
                variants.removeIf(GradingRubrics::isLabel);
                if (variants.isEmpty()) continue;
                var name = GradingKeyword.parse(variants.iterator().next()).name();
                variants.addAll(ALIASES.getOrDefault(name, List.of()));
                terms.add(String.join(" | ", variants));
            }
        }
        return GradingKeyword.group(terms, section(text, "답변"));
    }

    static boolean isLabel(String text) {
        return text.endsWith("?")
                || text.replaceFirst("[:：]$", "").matches("장점|단점|장단점|특징|해결\\s*방법|예시|원인|정의|개요|구현|동작\\s*과정");
    }
}

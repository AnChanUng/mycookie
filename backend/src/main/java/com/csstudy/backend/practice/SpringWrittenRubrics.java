package com.csstudy.backend.practice;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import static com.csstudy.backend.practice.SpringWrittenGrader.*;

final class SpringWrittenRubrics {
    private static final Pattern REFERENCE = Pattern.compile("\\{\\{([^{}]+)}}");
    private static final Pattern NEVER = Pattern.compile("(?!)");

    private record Definition(String id, String title, String prompt, String source, String url, String note,
                              List<Rule> criteria) {}
    private record Rule(String label, String example, List<String> terms, String reject,
                        List<List<String>> alternatives, String contradiction, String followUpContradiction,
                        boolean affirmative, String hint, List<String> reviewSignals) {}

    private final Map<String, List<String>> synonyms;

    private SpringWrittenRubrics(Map<String, List<String>> synonyms) {
        this.synonyms = synonyms;
    }

    static List<Question> load(ObjectMapper mapper, InputStream questions, InputStream dictionary) throws IOException {
        var loader = new SpringWrittenRubrics(mapper.readValue(dictionary, new TypeReference<>() {}));
        List<Definition> definitions = mapper.readValue(questions, new TypeReference<>() {});
        var ids = new HashSet<String>();
        if (definitions.isEmpty()) throw new IllegalArgumentException("Empty question bank");
        return definitions.stream().map(q -> {
            if (q.id == null || !q.id.matches("[a-z0-9_-]+") || !ids.add(q.id)
                    || q.title == null || q.title.isBlank() || q.prompt == null || q.prompt.isBlank()
                    || q.source == null || q.source.isBlank() || q.url == null || !q.url.startsWith("https://")
                    || q.criteria == null || q.criteria.size() != 5
                    || q.criteria.stream().map(Rule::label).distinct().count() != 5) {
                throw new IllegalArgumentException("Invalid metadata, repeated ID or invalid criteria: " + q.id);
            }
            var criteria = q.criteria.stream().map(loader::compile).toList();
            return new Question(q.id, q.title, q.prompt, q.source, q.url, q.note, criteria);
        }).toList();
    }

    private Criterion compile(Rule rule) {
        if (rule.label == null || rule.label.isBlank() || rule.example == null || rule.example.isBlank()) {
            throw new IllegalArgumentException("Each criterion needs a label and example");
        }
        List<List<Pattern>> alternatives = rule.alternatives == null ? List.of()
            : rule.alternatives.stream().map(this::group).toList();
        var signals = rule.reviewSignals == null ? List.<Pattern>of() : group(rule.reviewSignals);
        if (signals.size() == 1) throw new IllegalArgumentException("Review needs both subject and action");
        return new Criterion(rule.label, rule.example, group(rule.terms), optional(rule.reject),
            alternatives, optional(rule.contradiction), optional(rule.followUpContradiction), rule.affirmative, rule.hint, signals);
    }

    private List<Pattern> group(List<String> terms) {
        if (terms == null || terms.isEmpty()) throw new IllegalArgumentException("Empty required terms");
        return terms.stream().map(this::pattern).toList();
    }

    private Pattern optional(String text) {
        return text == null ? NEVER : pattern(text);
    }

    private Pattern pattern(String text) {
        String expanded = REFERENCE.matcher(text).replaceAll(match -> {
            var words = synonyms.get(match.group(1));
            if (words == null || words.isEmpty() || words.stream().anyMatch(String::isBlank)) {
                throw new IllegalArgumentException("Invalid synonym group: " + match.group());
            }
            String literalGroup = words.stream().map(Pattern::quote).collect(Collectors.joining("|", "(?:", ")"));
            return Matcher.quoteReplacement(literalGroup);
        });
        Pattern pattern = Pattern.compile(expanded);
        if (text.isBlank() || pattern.matcher("").find()) {
            throw new IllegalArgumentException("Pattern matches empty text: " + text);
        }
        return pattern;
    }
}

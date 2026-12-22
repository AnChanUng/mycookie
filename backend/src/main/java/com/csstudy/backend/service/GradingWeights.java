package com.csstudy.backend.service;

import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.*;

final class GradingWeights {
    private GradingWeights() {}

    static Map<String, String> load() throws IOException {
        var rules = new HashMap<String, String>();
        String text = new ClassPathResource("grading-weights.txt").getContentAsString(StandardCharsets.UTF_8);
        for (String row : text.lines().map(String::strip).toList()) {
            if (row.isEmpty() || row.startsWith("#")) continue;
            var fields = row.split(";", 2);
            if (fields.length != 2 || rules.putIfAbsent(fields[0], fields[1]) != null) {
                throw new IllegalArgumentException("Invalid grading rule: " + row);
            }
        }
        return rules;
    }

    // 기본값은 Markdown의 모든 개념을 균등 배점한다. 지정한 문항은 아래 목록만 평가한다.
    static List<GradingKeyword> apply(List<GradingKeyword> original, String rule) {
        var result = new ArrayList<GradingKeyword>();
        var used = new HashSet<String>();
        for (String entry : rule.split(";", -1)) {
            var pair = entry.split(":", 2);
            if (pair.length != 2) throw new IllegalArgumentException(entry);
            int points = Integer.parseInt(pair[0]);
            var parts = pair[1].split("\\|", -1);
            boolean extra = parts[0].startsWith("+");
            String name = extra ? parts[0].substring(1) : parts[0];
            if (points < 1 || points > 100 || name.isBlank() || GradingRubrics.isLabel(name)) {
                throw new IllegalArgumentException("Invalid concept: " + entry);
            }
            var forms = new LinkedHashSet<String>();
            if (extra) forms.add(name);
            else forms.addAll(original.stream().filter(k -> k.name().equals(name)).findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("Unknown Markdown concept: " + name)).forms());
            forms.addAll(Arrays.asList(parts).subList(1, parts.length));
            for (String form : forms) {
                if (form.isBlank() || !used.add(form.toLowerCase(Locale.ROOT))) {
                    throw new IllegalArgumentException("Empty or overlapping concept: " + entry);
                }
            }
            result.add(new GradingKeyword(name, Set.copyOf(forms), points));
        }
        if (!result.stream().allMatch(k -> k.weight() == 1)
                && result.stream().mapToInt(GradingKeyword::weight).sum() != 100) {
            throw new IllegalArgumentException("Expected 100 points: " + rule);
        }
        return List.copyOf(result);
    }
}

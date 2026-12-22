package com.csstudy.backend.service;

import java.util.Map;
import java.util.regex.Pattern;

/** Compact action labels use all named actions. A slash alone is not evidence. */
final class GradingPhrase {
    private GradingPhrase() {}

    private static final Map<String, Pattern> TERMS = Map.of(
            "인접", Pattern.compile("인접|이웃|\\b(?:adjacent|neighbou?ring)\\b"),
            "요소", Pattern.compile("요소|원소|항목|값|\\b(?:elements?|items?|values?)\\b"),
            "비교", Pattern.compile("비교|\\bcompar(?:e[sd]?|ing)\\b"),
            "교환", Pattern.compile("교환|바꾼|바꾸|\\b(?:swap(?:s|ped|ping)?|exchange[sd]?)\\b"),
            "삽입", Pattern.compile("삽입|\\binsert(?:s|ion|ed)?\\b"),
            "삭제", Pattern.compile("삭제|\\bdelet(?:e[sd]?|ion)\\b")
    );

    static boolean matches(String form, String answer) {
        if (!form.matches("[가-힣a-zA-Z /]+")) return false;
        if (!form.contains("/")) {
            // Keep every word of the concept, allowing particles between them.
            String[] words = form.toLowerCase(java.util.Locale.ROOT).split(" +");
            if (words.length < 2 || !form.matches(".*[가-힣].*")) return false;
            String join = "(?:은|는|이|가|을|를|의|한|된|으로|에|에서)?\\s+";
            return Pattern.compile("(?<![불비역])" + String.join(join, words)).matcher(answer).find();
        }
        if (!form.matches(".*[가-힣].*")) return false;
        for (String part : form.toLowerCase(java.util.Locale.ROOT).split("[ /]+")) {
            var term = TERMS.get(part);
            if (term == null ? !answer.contains(part) : !term.matcher(answer).find()) return false;
        }
        return true;
    }
}

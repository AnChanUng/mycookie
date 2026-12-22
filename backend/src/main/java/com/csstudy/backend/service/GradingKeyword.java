package com.csstudy.backend.service;

import java.util.*;
import java.util.regex.Pattern;

/** 모범 답안에 명시된 이름만 묶는다. 약어를 자동으로 만들어 내지 않는다. */
record GradingKeyword(String name, Set<String> forms, int weight) {
    GradingKeyword(String name, Set<String> forms) {
        this(name, forms, 1);
    }

    private static final Pattern PAIR = Pattern.compile(
            "^([가-힣A-Za-z0-9 -]{1,30}?)\\s*\\(([A-Za-z0-9][A-Za-z0-9 '-]{0,29})\\)$");

    private static final Pattern BIG_O = Pattern.compile("O\\((?:[^()]|\\([^()]*\\))+\\)");
    private static final Pattern QUALIFIED = Pattern.compile("^(.{2,})\\s+\\(([^()]*)\\)$");

    private static GradingKeyword parseCriterion(String text) {
        String[] alternatives = text.split("\\h+\\|\\h+");
        if (alternatives.length > 1) {
            var base = parse(alternatives[0]);
            var forms = new LinkedHashSet<>(base.forms());
            for (int i = 1; i < alternatives.length; i++) {
                forms.add(alternatives[i]);
            }
            return new GradingKeyword(base.name(), forms);
        }
        return parse(text);
    }

    static GradingKeyword parse(String text) {
        var formula = BIG_O.matcher(text);
        if (formula.find()) {
            var forms = new LinkedHashSet<>(List.of(text, formula.group()));
            return new GradingKeyword(text, forms);
        }
        var pair = PAIR.matcher(text);
        if (pair.matches()) {
            String name = pair.group(1).trim();
            String alias = pair.group(2).trim();
            // Minor GC (Young Generation)처럼 설명을 덧붙인 경우는 제외한다.
            if ((name.matches(".*[가-힣].*") || name.matches("[A-Z][A-Z0-9]+"))
                    && alias.matches(".*[A-Za-z].*")) {
                return new GradingKeyword(name, new LinkedHashSet<>(List.of(name, alias)));
            }
        }
        var parenthetical = QUALIFIED.matcher(text);
        if (parenthetical.matches() && !text.contains(" vs ")) {
            String base = parenthetical.group(1).trim();
            String detail = parenthetical.group(2);
            if (detail.contains("·")) return new GradingKeyword(base, Set.of(base));
            if (base.matches("[A-Z][A-Z0-9]+") && detail.matches("[가-힣 ]+")) {
                return new GradingKeyword(base, Set.of(base, detail));
            }
        }
        return new GradingKeyword(text, Set.of(text));
    }

    private static String key(String text) {
        return text.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
    }

    static List<GradingKeyword> group(Collection<String> terms, String text) {
        var entries = new ArrayList<>(terms.stream().map(GradingKeyword::parseCriterion).toList());
        // 길이 제한 등으로 빠진 표기는 이미 뽑힌 용어의 별칭으로만 쓴다.
        var selected = new HashSet<String>();
        entries.forEach(entry -> selected.add(key(entry.name)));
        var bold = Pattern.compile("\\*\\*([^*\\r\\n]+)\\*\\*").matcher(text);
        while (bold.find()) {
            String label = bold.group(1).trim();
            if (!terms.contains(label)) {
                var pair = parse(label);
                if (pair.forms.size() > 1 && selected.contains(key(pair.name))) entries.add(pair);
            }
        }
        Map<String, String> owners = new HashMap<>();
        for (var entry : entries) {
            for (String form : entry.forms) {
                if (!form.equals(entry.name)) {
                    // 서로 다른 용어의 공통 약어만으로 두 항목을 모두 맞히지 않도록 한다.
                    owners.merge(key(form), key(entry.name), (a, b) -> a.equals(b) ? a : "");
                }
            }
        }

        Map<String, GradingKeyword> groups = new LinkedHashMap<>();
        for (var entry : entries) {
            String id = key(entry.name);
            if (entry.forms.size() == 1 && owners.containsKey(id) && !owners.get(id).equals(id)) {
                continue; // 반복 영문 추출 등으로 다시 등장한 별칭
            }
            var group = groups.computeIfAbsent(id, k -> new GradingKeyword(entry.name, new LinkedHashSet<>()));
            for (String form : entry.forms) {
                if (form.equals(entry.name) || id.equals(owners.get(key(form)))) {
                    group.forms.add(form);
                }
            }
        }
        return groups.values().stream().limit(20).toList();
    }

    // 공백을 지우면 '큐'와 '다큐'를 구별할 수 없으므로 원문에서 조사까지 확인한다.
    private static final String PARTICLES =
            "(?:은|는|이|가|을|를|과|와|의|도|만|에(?:서|는|도|만)?|으로|로|에서(?:는|도|만)|"
            + "으로(?:는|도)|로(?:는|도)|이나|나|이라(?:는|고)|라(?:는|고)|이다|입니다|란|이란)?";

    static boolean singleHangul(String form) {
        return form.length() == 1 && form.charAt(0) >= '가' && form.charAt(0) <= '힣';
    }

    boolean matches(String answer, String compactAnswer) {
        for (String form : forms) {
            if ((form.contains("/") || form.contains(" ")) && GradingPhrase.matches(form, answer)) return true;
            if (singleHangul(form)) {
                if (Pattern.compile("(?<![\\p{L}\\p{N}_])" + form + PARTICLES + "(?![\\p{L}\\p{N}_])")
                        .matcher(answer).find()) return true;
            } else if (form.matches("[A-Za-z0-9][A-Za-z0-9 '-]*")) {
                // 공백을 지우기 전에 영문 단어 경계를 검사한다. OS는 허용하고 POST는 제외한다.
                String words = String.join("\\s*", Arrays.stream(form.split("\\s+")).map(Pattern::quote).toList());
                if (Pattern.compile("(?<![A-Za-z0-9_])" + words + "(?![A-Za-z0-9_])",
                        Pattern.CASE_INSENSITIVE).matcher(answer).find()) return true;
            } else if (form.startsWith("O(") && BIG_O.matcher(form).matches()) {
                if (compactAnswer.replace("²", "^2").replace("³", "^3").contains(key(form))) return true;
            } else {
                String token = key(form);
                for (int i = compactAnswer.indexOf(token); i >= 0; i = compactAnswer.indexOf(token, i + 1)) {
                    if (i == 0 || "불비역".indexOf(compactAnswer.charAt(i - 1)) < 0) return true;
                }
            }
        }
        return false;
    }
}

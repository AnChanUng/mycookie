package com.csstudy.backend.service;

import java.util.List;
import java.util.regex.Pattern;

/** 비교 문항에서만 대상과 속성의 대응을 검사한다. 명확한 연결이 없으면 기존 근거 검사를 유지한다. */
record GradingRelation(GradingKeyword left, GradingKeyword right, Pattern leftSubject, Pattern rightSubject) {
    enum Result { NONE, WRONG_PROPERTY, UNSUPPORTED_SUBJECT }

    private record Rule(String left, String right, Pattern leftSubject, Pattern rightSubject) {}
    private static final List<Rule> RULES = List.of(
            new Rule("LIFO", "FIFO", subject("스택|stack"), subject("큐|queue")),
            new Rule("스택", "큐", subject("깊이\\s*우선(?:\\s*탐색)?|dfs"),
                    subject("너비\\s*우선(?:\\s*탐색)?|bfs"))
    );

    private static Pattern subject(String noun) {
        return Pattern.compile("(?<![\\p{L}\\d_])(?:" + noun + ")"
                + "(?=은|는|이|가|의|에|로|으|을|를|다|\\W|$)", Pattern.UNICODE_CHARACTER_CLASS);
    }

    static List<GradingRelation> forRubric(List<GradingKeyword> terms) {
        var relations = new java.util.ArrayList<GradingRelation>();
        for (var rule : RULES) {
            var left = terms.stream().filter(k -> k.name().equals(rule.left)).findFirst();
            var right = terms.stream().filter(k -> k.name().equals(rule.right)).findFirst();
            if (left.isPresent() && right.isPresent()) {
                relations.add(new GradingRelation(left.get(), right.get(), rule.leftSubject, rule.rightSubject));
            }
        }
        return relations;
    }

    private static final Pattern COORDINATION = Pattern.compile("[,，]\\s*|(?<=이고|이며|하고|하며|쓰고|쓰며)\\s+");

    Result check(GradingKeyword term, String text) {
        boolean property = term.equals(left) || term.equals(right);
        boolean subject = leftSubject.matcher(term.name().toLowerCase(java.util.Locale.ROOT)).matches()
                || rightSubject.matcher(term.name().toLowerCase(java.util.Locale.ROOT)).matches();
        if (!property && !subject) return Result.NONE;
        for (String part : COORDINATION.split(text)) {
            boolean a = leftSubject.matcher(part).find();
            boolean b = rightSubject.matcher(part).find();
            if (a == b) continue;
            GradingKeyword wrong = a ? right : left;
            String compact = part.replaceAll("\\s+", "");
            if (!wrong.matches(part, compact)) continue;
            if (term.equals(wrong)) return Result.WRONG_PROPERTY;
            // 잘못된 관계의 주어만으로는 가점하지 않는다. 별도 문장의 올바른 설명은 인정한다.
            if (subject && term.matches(part, compact)) return Result.UNSUPPORTED_SUBJECT;
        }
        return Result.NONE;
    }
}

package com.csstudy.backend.service;

import java.util.List;
import java.util.regex.Pattern;

/** 교체 순서가 명시된 소제목의 설명만 비교한다. 알고리즘 이름이나 문항 ID로 추측하지 않는다. */
enum GradingReplacementOrder {
    EARLY_ENTRY("먼저들어온|처음들어온|먼저적재된"),
    LATE_ENTRY("나중에들어온|늦게들어온|마지막에들어온|최근에들어온"),
    OLD_USE("오래전에?(?:사용|참조|접근)|(?:오랫동안|오래도록)(?:사용|참조|접근)(?:되지않은|하지않은|안된)"),
    RECENT_USE("(?:최근에?|방금|마지막으로)(?:사용|참조|접근)(?!(?:되|하)지않은|[된한]적이?없)");

    enum Decision { SUPPORTED, CONTRADICTED, UNKNOWN }

    private static final Pattern ACTION = Pattern.compile(
            "(?:페이지|항목|데이터|블록)(?:를|을|부터|먼저|를먼저|을먼저)?(?:교체|제거|퇴출|쫓아|내보)");
    // "먼저 들어온 페이지가 아니라"처럼 비교하려고 꺼낸 기준은 실제 교체 기준이 아니다.
    private static final Pattern CONTRASTED = Pattern.compile(
            "^(?:한|된)?(?:페이지|항목|데이터|블록|것|순서|시점|시간|여부)*(?:이|가|과|와|을|를)?"
            + "(?:아니라|아닌|아니고|상관없이|관계없이|무관하게|달리|대신)");
    private final Pattern order;

    GradingReplacementOrder(String pattern) {
        this.order = Pattern.compile(pattern);
    }

    static GradingReplacementOrder from(List<String> references) {
        for (String ref : references) {
            if (ref.contains("사용되지않을")) continue; // 미래의 사용 예측은 과거 사용 순서와 다르다.
            if (ACTION.matcher(ref).find()) return identify(ref);
        }
        return null;
    }

    private static GradingReplacementOrder identify(String text) {
        GradingReplacementOrder last = null;
        int position = -1;
        for (var candidate : values()) {
            var found = candidate.order.matcher(text);
            while (found.find()) {
                if (found.start() < position || CONTRASTED.matcher(text.substring(found.end())).find()) continue;
                last = candidate;
                position = found.start();
            }
        }
        return last;
    }

    Decision check(String text) {
        var action = ACTION.matcher(text);
        if (!action.find()) return Decision.UNKNOWN;
        var actual = identify(text.substring(0, action.start()));
        if (actual == null) return Decision.UNKNOWN;
        String predicate = text.substring(action.end());
        if (predicate.matches(".*(?:틀렸|아니|못|거짓).*")) return Decision.CONTRADICTED;
        if (predicate.matches("하지않(?:는다|습니다|음)")) {
            if (actual == this) return Decision.CONTRADICTED;
            return this == OLD_USE && actual == RECENT_USE || this == EARLY_ENTRY && actual == LATE_ENTRY
                    ? Decision.SUPPORTED : Decision.UNKNOWN;
        }
        if (!predicate.matches("한다|합니다|된다|됩니다|낸다|냅니다")) {
            return Decision.UNKNOWN;
        }
        return actual == this ? Decision.SUPPORTED : Decision.CONTRADICTED;
    }
}

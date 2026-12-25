package com.csstudy.backend.service;

import java.util.List;
import java.util.regex.Pattern;

/** 비교 문항에서만 대상과 속성의 대응을 검사한다. 명확한 연결이 없으면 기존 근거 검사를 유지한다. */
record GradingRelation(GradingKeyword left, GradingKeyword right, Pattern leftSubject, Pattern rightSubject) {
    enum Result { NONE, WRONG_PROPERTY, UNSUPPORTED_SUBJECT }

    private record Rule(String left, String right, Pattern leftSubject, Pattern rightSubject) {}
    private static final List<Rule> RULES = List.of(
            new Rule("LIFO", "FIFO", subject("스택|stack"), subject("큐|queue")),
            new Rule("스택 활용", "큐 활용", subject("스택|stack"), subject("큐|queue")),
            new Rule("스택", "큐", subject("깊이\\s*우선(?:\\s*탐색)?|dfs"),
                    subject("너비\\s*우선(?:\\s*탐색)?|bfs"))
    );

    // '각각'이 명시된 두 대상만 순서대로 연결한다. 부정이나 예외가 붙은 문장은 그대로 둔다.
    private static Pattern parallel(String subjects, String properties) {
        return Pattern.compile("(?im)(^|[.!?;])\\h*(" + subjects + ")(?:과|와)\\h*(" + subjects + ")"
                + "(?:은|는|이|가)\\h*각각\\h*(" + properties + ")(?:과|와)\\h*(" + properties + ")"
                + "(?:\\h*방식)?(?:으로\\h*동작한다|이다|입니다|[을를]\\h*(?:사용|이용)(?:한다|합니다)|[을를]\\h*쓴다)"
                + "\\h*(?=[.!?;]|$)");
    }
    private static final Pattern STACK_PAIR = parallel("스택|stack|큐|queue", "lifo|fifo|후입선출|선입선출");
    private static final Pattern SEARCH_PAIR = parallel("dfs|bfs", "스택|큐|stack|queue|재귀");
    private static final Pattern NEXT_SUBJECT = Pattern.compile(
            "(나오|나가|빠지|꺼내|처리되|제거되)고,?\\h+(?=(?:스택|큐|stack|queue)(?:은|는|에서))", Pattern.CASE_INSENSITIVE);
    private static final Pattern REMOVAL = Pattern.compile(
            "(?:가장\\h*)?(먼저|처음에?|마지막에?|나중에?|최근에?)\\h*(?:넣은|들어간|삽입한|들어온|저장한)"
            + "\\h*(?:것|거|값|데이터|원소|항목|요소)[이가을를]?\\h*(?:가장\\h*)?먼저\\h*"
            + "(?:나온다|나옵니다|나간다|나갑니다|꺼낸다|꺼냅니다|빠진다|빠집니다"
            + "|처리된다|처리됩니다|제거된다|제거됩니다)(?=[.!?;,\\s]|$)");

    static String expand(String answer, List<GradingKeyword> keywords) {
        for (var relation : forRubric(keywords)) answer = relation.dropContrast(answer);
        var names = keywords.stream().map(GradingKeyword::name).toList();
        if (names.contains("스택") && names.contains("큐")) {
            answer = SEARCH_PAIR.matcher(answer).replaceAll("$1$2는 $4를 사용한다. $3는 $5를 사용한다");
        }
        if (!names.contains("LIFO") || !names.contains("FIFO")) return answer;
        answer = STACK_PAIR.matcher(answer).replaceAll("$1$2은 $4 방식이다. $3는 $5 방식이다");
        answer = NEXT_SUBJECT.matcher(answer).replaceAll(m -> switch (m.group(1)) {
            case "나오", "나가" -> "나온다. ";
            case "빠지" -> "빠진다. ";
            case "처리되" -> "처리된다. ";
            case "제거되" -> "제거된다. ";
            default -> "꺼낸다. ";
        });
        return REMOVAL.matcher(answer).replaceAll(m -> m.group()
                + (m.group(1).matches("먼저|처음에?") ? " (FIFO)이다" : " (LIFO)이다"));
    }

    // "큐는 LIFO와 달리 FIFO로"는 LIFO를 큐의 속성으로 말한 것이 아니다. 주어가 있고
    // 바로 뒤에 반대쪽 속성이 이어질 때만 대조한 속성을 뺀다. 남은 속성은 그대로 검사한다.
    // 한 문장에 대조가 두 번 나와도 앞의 것을 건너뛰지 않게 가장 가까운 대조부터 찾는다.
    private String dropContrast(String answer) {
        String subject = "(?:" + leftSubject.pattern() + "|" + rightSubject.pattern() + ")(?:은|는|이|가|에서는?)";
        String a = forms(left), b = forms(right);
        return Pattern.compile("(" + subject + "\\h+(?:[^.!?;\\n]{0,20}?\\h)??)(?:" + a + CONTRASTED + "(?=" + b + ")|"
                + b + CONTRASTED + "(?=" + a + "))", Pattern.CASE_INSENSITIVE).matcher(answer).replaceAll("$1");
    }

    private static final String CONTRASTED = "(?:\\h*(?:방식|구조|순서))?(?:(?:과|와)는?\\h*(?:달리|다르게|반대로)"
            + "|(?:이|가)\\h*(?:아닌|아니라|아니고)|(?:[을를]\\h*(?:쓰는|사용하는|이용하는))?\\h*대신),?\\h+";

    private static String forms(GradingKeyword term) {
        return "(?:" + term.forms().stream().map(Pattern::quote).collect(java.util.stream.Collectors.joining("|")) + ")";
    }

    // HTTP가 암호화하지 않는다는 설명은 HTTPS의 전송 암호화를 부정하지 않는다.
    private static final Pattern HTTP_SUBJECT = Pattern.compile("(?<![a-z\\d_])http(?:은|는|이|가|에서는?|:)");
    private static final Pattern SECURE_SUBJECT = Pattern.compile("(?<![a-z\\d_])(?:https|ssl|tls)(?![a-z])");

    static boolean deniesPlainHttp(GradingKeyword term, String text) {
        return term.name().equals("전송 암호화") && HTTP_SUBJECT.matcher(text).find()
                && !SECURE_SUBJECT.matcher(text).find();
    }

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

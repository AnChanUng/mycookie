package com.csstudy.backend.practice;

import java.util.regex.Pattern;

/** 공통 문장 경계와 부정·반박 표현. 개념별 정오 판정은 각 채점기에서 담당한다. */
public final class WrittenClaims {
    private WrittenClaims() {}

    public static boolean isTermList(String passage) {
        if (passage.indexOf(',') < 0 && passage.indexOf('，') < 0) return false;
        String[] fragments = passage.split("[,，]");
        if (fragments.length < 3) return false;
        int isolated = 0;
        for (String fragment : fragments) {
            String part = fragment.strip();
            if (part.split("\\s+").length > 2) return false;
            if (!part.isEmpty() && !part.contains(" ")) isolated++;
        }
        // A sentence ending on the last token doesn't connect isolated keywords.
        return isolated >= 3 || !passage.matches(".*(다|요|함|음|니다)$");
    }

    public static final Pattern SENTENCE = Pattern.compile("[^!?。\\n;.]++(?:\\.(?=[a-zA-Z])[^!?。\\n;.]++)*");
    public static final Pattern CONTRAST = Pattern.compile("(?<=지만|는데|않고),?\\s+|,?\\s+(?:하지만|그러나|반면)\\s+");
    // Opt in only for claims that require an affirmative predicate.
    public static final Pattern DISAVOWAL = Pattern.compile(
        "(?:는|인|된|한)\\s*(?:게|것이|건|것은)\\s*(?:아니|아닙|아닌)(?!지 않)");
    // Connectives such as "찾되" or "하며" start a new sub-clause inside one sentence.
    public static final Pattern CLAUSE_BREAK = Pattern.compile("(?:되|며|면서)\\s+");
    public static final Pattern NEGATED_END =Pattern.compile(
        "(?:지\\s*(?:않|못)|필요(?:가)?\\s*없|아니(?:다|에요|었|라고|라)|아닙)"
            + "(?:는다|는다고|지만|는데|고|았다|습니다|합니다|다|어요|아요|음|니다|한다|하다|해요)?$");
    // "순서가 틀리면"은 조건이지 앞 주장을 부정하는 말이 아니다.
    public static final Pattern DENIAL = Pattern.compile(
        "(?:틀렸|틀리(?!지\\s*않|면)|오해(?!(?:를|을)\\s*(?:줄|막|없애|피하|방지|해소|풀))"
            + "|사실이 아니|잘못됐|잘못된 설명|거짓|동의하지 않|불가능한 방법|(?:방법|것)은 불가능)");
    // "정정할 내용은 없다" keeps the earlier sentences.
    public static final Pattern RETRACTION = Pattern.compile(
        "^(?:(?:방금|앞|이전|위).{0,15})?(?:취소|철회|정정)(?!\\S*\\s*(?:내용|것|부분|점)(?:은|이|는)?\\s*없)");
    public static final Pattern QUOTED = Pattern.compile(
        "(?:다|라)고?\\s*(?:하)?는\\s*(?:주장|설명|말|생각|이야기|견해)?\\s*(?:은|는|이|가|도)?\\s*$");
    public static final Pattern REBUTTED = Pattern.compile(
        "^\\S{0,3}는\\s*(?:(?:주장|설명|말|생각|이야기|견해)\\S*\\s*(?:틀렸|틀리다|틀립|잘못|거짓|사실이 아니)"
            // "...준다는 것은 아니다"처럼 바로 뒤에서 그 주장을 부정하면 주장한 것으로 보지 않는다
            + "|(?:게|것은|것이|건)\\s*(?:아니|아닙))");
}

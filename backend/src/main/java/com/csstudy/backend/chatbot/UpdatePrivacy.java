package com.csstudy.backend.chatbot;

import java.util.regex.Pattern;

final class UpdatePrivacy {
    private static final Pattern PRIVATE_LINE = Pattern.compile(
            "(?iu)https?://|www[.]|[\\p{L}\\d._%+-]+@[\\p{L}\\d.-]+[.][a-z]{2,}"
            + "|(?<!\\d)\\d(?:[\\d .()\\u2010-\\u2015-]{6,}\\d)(?!\\d)"
            + "|비밀번호|인증번호|주민등록번호|계좌번호|상세주소|API[ _-]?키|api[ _-]?key"
            + "|진단명|병력|정신과|처방약|성생활|성적 지향|종교|정치 성향|부채액"
            + "|(?:친구|동료|상사|팀장)\\s+[가-힣]{2,4}(?:님|씨|은|는|이|가|과|와)(?=\\s|[.,!?]|$)");
    private static final Pattern INVISIBLE = Pattern.compile("[\\p{Cf}\\p{Cc}&&[^\\r\\n\\t]]");

    private UpdatePrivacy() {}

    static String prepare(String text) {
        String normalized = normalize(text);
        return normalized.lines().filter(line -> !PRIVATE_LINE.matcher(line).find())
                .collect(java.util.stream.Collectors.joining("\n")).strip();
    }

    static boolean containsPrivatePattern(String text) {
        return PRIVATE_LINE.matcher(normalize(text)).find();
    }

    private static String normalize(String text) {
        return java.text.Normalizer.normalize(INVISIBLE.matcher(text).replaceAll(""),
                java.text.Normalizer.Form.NFKC);
    }
}

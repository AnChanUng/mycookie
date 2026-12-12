package com.csstudy.backend.practice;

import java.util.regex.Pattern;

final class KoreanAnswerNormalizer {
    private static final Pattern JOIN = Pattern.compile(
        "생성\\s+자|프로토\\s+타입|싱글\\s+[톤턴]|재\\s+(?:할당|사용)|매\\s+번|매개\\s+변수");
    private static final Pattern OMITTED = Pattern.compile("빠(?:진|졌|질|져)(?=\\s|$|[다면을어지던고서있으])");
    private static final Pattern CREATED = Pattern.compile("만든(?=\\s*(?:때|시점|순간))|만들었|만드(?=니까)");
    private static final Pattern SPACES = Pattern.compile("\\s+");

    static String spacing(String text) {
        // Normalize only the matching copy. Evidence always uses the original passage.
        String compact = JOIN.matcher(text).replaceAll(match -> SPACES.matcher(match.group()).replaceAll(""));
        return SPACES.matcher(compact).replaceAll(" ").replace("한개", "한 개").replace("한인스턴스", "한 인스턴스")
            .replace("한차례", "한 차례").replace("단위시험", "단위 시험")
            .replace("다시대입", "다시 대입").replace("처음받은", "처음 받은")
            .replace("다시쓴", "다시 쓴").replace("지않", "지 않");
    }

    static String normalize(String text) {
        String spaced = spacing(text);
        return CREATED.matcher(OMITTED.matcher(spaced).replaceAll("빠지")).replaceAll("만들")
            .replace("꺼냈", "꺼내").replace("끼웠", "끼워").replace("가리킬", "가리키")
            .replace("바꾸지 못", "바꿀 수 없").replace("넘겼", "넘기");
    }
}

package com.csstudy.backend.dto;

import java.util.List;
import java.util.Map;

// 검색 결과. total은 고른 종류에서 조건에 맞는 전체 수이고 items는 관련도 순으로 앞의 일부만 담는다.
// counts는 종류별(question, note, web, tech) 맞는 수로, 화면이 종류 탭에 숫자를 붙이는 데 쓴다.
// fuzzy가 true면 글자 그대로 맞는 글이 없어 비슷한 글(오타 보정)을 대신 보여 준 것이다
public record SearchResponse(String query, String kind, long total, boolean fuzzy, Map<String, Long> counts, List<Item> items) {

    // kind: question(문제, bank와 id로 문제은행의 문제를 찾는다), note(전공노트), web(웹노트), tech(기술블로그, url은 원문)
    // match: keyword(글자로 찾음), meaning(뜻이 비슷해 찾음), both(둘 다)
    public record Item(String kind, String bank, String id, String title, String snippet, String url, String match) {}
}

package com.csstudy.backend.dto;

import java.util.List;

// 검색 결과. total은 조건에 맞는 전체 수이고 items는 관련도 순으로 앞의 일부만 담는다.
// fuzzy가 true면 글자 그대로 맞는 글이 없어 비슷한 글(오타 보정)을 대신 보여 준 것이다
public record SearchResponse(String query, long total, boolean fuzzy, List<Item> items) {

    public record Item(String bank, String id, String title, String snippet) {}
}

package com.csstudy.backend.search;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

// RRF(순위 역수 합)로 글자 검색과 의미 검색을 합치는 규칙
class SearchFusionTest {

    private static SearchService.Hit hit(String kind, String bank, String id) {
        return new SearchService.Hit(kind, bank, id, id, "", null, 0);
    }

    @Test
    void keepsKeywordOrderWhenMeaningIsEmpty() {
        List<SearchService.Ranked> r = SearchService.fuse(List.of(hit("question", "cu", "a"), hit("note", "notes", "b")), List.of());
        assertEquals(List.of("a", "b"), r.stream().map(x -> x.hit().id()).toList());
        assertEquals(List.of("keyword", "keyword"), r.stream().map(SearchService.Ranked::match).toList());
    }

    @Test
    void ranksItemsFoundBothWaysFirstAndMarksMeaningOnly() {
        // 글자 검색: a, b, c / 의미 검색: c, d. c는 양쪽에서 찾아 점수가 가장 높고, d는 뜻으로만 찾았다
        List<SearchService.Ranked> r = SearchService.fuse(
                List.of(hit("question", "cu", "a"), hit("question", "cu", "b"), hit("question", "cu", "c")),
                List.of(hit("question", "cu", "c"), hit("note", "notes", "d")));
        assertEquals("c", r.get(0).hit().id());
        assertEquals("both", r.get(0).match());
        assertEquals(4, r.size());
        assertEquals("meaning", r.stream().filter(x -> x.hit().id().equals("d")).findFirst().orElseThrow().match());
    }

    @Test
    void treatsTechPostsAsSameRegardlessOfCompanyName() {
        List<SearchService.Ranked> r = SearchService.fuse(List.of(hit("tech", "인프랩", "7")), List.of(hit("tech", "INFLAB", "7")));
        assertEquals(1, r.size());
        assertEquals("both", r.get(0).match());
    }
}

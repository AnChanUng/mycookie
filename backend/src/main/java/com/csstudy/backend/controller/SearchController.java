package com.csstudy.backend.controller;

import com.csstudy.backend.dto.SearchResponse;
import com.csstudy.backend.search.SearchService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

// 검색(문제, 전공노트, 웹노트, 기술블로그). kind로 종류를 고른다(all, question, note, web, tech). 로그인 없이 누구나 쓴다. 요청 제한은 TrafficGuard의 search 묶음(IP당 1분 120번)
@RestController
@RequestMapping("/api/v1/search")
@RequiredArgsConstructor
public class SearchController {

    private final SearchService searchService;

    @GetMapping
    public SearchResponse search(@RequestParam(value = "q", required = false) String q,
                                 @RequestParam(value = "kind", required = false) String kind) {
        return searchService.search(q, kind);
    }
}

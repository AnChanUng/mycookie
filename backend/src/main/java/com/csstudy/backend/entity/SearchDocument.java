package com.csstudy.backend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

// 서버 검색(GET /api/v1/search)이 찾는 글 한 건. 문제은행 문제, 전공노트, 웹노트를 넣는다(docs/search.md). 기술블로그 글은 news_articles를 바로 찾는다.
// 원본은 화면 코드의 문제은행이고, frontend/scripts/export-search-bank.mjs로 뽑은 search-bank.json을
// 서버가 뜰 때 SearchIndexLoader가 통째로 다시 넣는다. 그래서 이 테이블은 언제 지워도 다시 만들어진다.
// search_text(제목과 본문을 소문자로 합친 글)에는 PostgreSQL에서만 pg_trgm GIN 인덱스를 따로 건다.
@Entity
@Table(name = "search_documents",
        uniqueConstraints = @UniqueConstraint(name = "uk_search_documents_ref", columnNames = {"bank", "ref_id"}))
@Getter
@NoArgsConstructor
public class SearchDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // 문제은행 키(예: cu, csnote). 화면이 결과를 문제은행 화면으로 잇는 데 쓴다
    @Column(nullable = false, length = 40)
    private String bank;

    // 문제은행 안의 문제 번호
    @Column(name = "ref_id", nullable = false, length = 80)
    private String refId;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String body;

    // 글 종류: question(문제), note(전공노트), web(웹노트). 예전 행처럼 비어 있으면 question으로 본다
    @Column(length = 16)
    private String kind;

    // 노트처럼 화면 주소가 정해진 글의 링크(예: /notes#id). 문제는 화면이 문제은행 키로 잇는다
    @Column(length = 300)
    private String url;


    @Column(name = "search_text", nullable = false, columnDefinition = "TEXT")
    private String searchText;

    @Column(name = "study_context", columnDefinition = "TEXT")
    private String studyContext;

    @Column(name = "study_answer", columnDefinition = "TEXT")
    private String studyAnswer;
}

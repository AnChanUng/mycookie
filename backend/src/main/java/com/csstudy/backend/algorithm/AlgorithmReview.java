package com.csstudy.backend.algorithm;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

// 한 사람의 코드에 달린 리뷰. 노션에는 쓰지 않고 여기에만 둔다
@Entity
@Table(name = "algorithm_reviews", indexes = @Index(name = "idx_algorithm_review_problem", columnList = "problemId"))
@Getter @Setter @NoArgsConstructor
class AlgorithmReview {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, length = 36) private String problemId;
    // 코드를 쓴 사람
    @Column(nullable = false, length = 100) private String member;
    @Column(nullable = false, length = 36) private String codeId;
    // 리뷰를 쓴 사람. AI가 썼으면 비어 있다
    @Column(length = 100) private String author;
    private Long userId;
    // 고른 줄과 그때의 내용. 코드 전체를 보고 쓴 리뷰면 비어 있다
    private Integer line;
    @Column(columnDefinition = "text") private String quote;
    // AI가 본 코드의 표시. 같은 코드를 다시 물으면 저장해 둔 리뷰를 보여 준다
    @Column(length = 64) private String codeMark;
    @Column(nullable = false, columnDefinition = "text") private String body;
    @Column(nullable = false) private Instant createdAt;
}

package com.csstudy.backend.algorithm;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

// 노션 개인 풀이 페이지 하나. body는 페이지에서 읽은 전략, 코드, 회고(SolutionBody의 JSON)
@Entity
@Table(name = "algorithm_solutions", indexes = @Index(name = "idx_algorithm_solution_problem", columnList = "problemId"))
@Getter @Setter @NoArgsConstructor
class AlgorithmSolution {
    @Id @Column(length = 36) private String id;
    @Column(length = 36) private String problemId;
    @Column(nullable = false, length = 100) private String member;
    @Column(nullable = false, columnDefinition = "text") private String body;
    @Column(nullable = false) private boolean solved;
    // 풀었다는 알림은 풀이마다 한 번만 보낸다(코드를 지웠다 다시 넣어도 또 보내지 않는다)
    @Column(nullable = false) private boolean announced;
    @Column(length = 200) private String result;
    @Column(length = 200) private String timeSpent;
    @Column(length = 200) private String complexity;
    @Column(nullable = false) private Instant editedAt;
    // 노션에서 이 내용을 읽기 시작한 시각
    @Column(nullable = false) private Instant syncedAt;
}

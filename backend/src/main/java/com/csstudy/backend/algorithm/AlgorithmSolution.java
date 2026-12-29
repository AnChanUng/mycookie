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
    // 아래 셋은 풀이를 여기에만 저장할 때, 노션에서 가져온 내용을 화면에서 고쳤는지 가리는 데 쓴다. 노션에서 온 적이 없으면 비어 있다
    @Column(length = 36) private String notionPage;
    @Column(length = 40) private String notionMark;
    private Instant notionReadAt;
    // 첫 미전송 편집 직전의 본문. 현재 본문과 함께 저장하므로 재시작해도 다시 보낼 수 있다.
    @Column(columnDefinition = "text") private String pendingBase;
    private Boolean syncConflict;
}

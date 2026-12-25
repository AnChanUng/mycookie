package com.csstudy.backend.algorithm;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

// 화면에서 저장한 기록. 누가 언제 무엇을 올렸는지 남겨, 잘못 고쳐도 예전 코드를 찾을 수 있다
@Entity
@Table(name = "algorithm_edits", indexes = @Index(name = "idx_algorithm_edit_problem", columnList = "problemId, savedAt"))
@Getter @Setter @NoArgsConstructor
class AlgorithmEdit {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    // 로그인하지 않고 편집 코드로 저장했거나, 덮어쓰기 전에 있던 내용이면 비어 있다
    private Long userId;
    @Column(nullable = false, length = 36) private String problemId;
    @Column(nullable = false, length = 100) private String member;
    @Column(length = 40) private String language;
    @Column(nullable = false, columnDefinition = "text") private String code;
    @Column(columnDefinition = "text") private String retro;
    @Column(nullable = false) private Instant savedAt;
}

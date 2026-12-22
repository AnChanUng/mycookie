package com.csstudy.backend.algorithm;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

// 노션 문제 DB의 한 줄. 노션이 원본이고, 다시 띄웠을 때 바로 보여 주려고 저장해 둔다
@Entity
@Table(name = "algorithm_problems")
@Getter @Setter @NoArgsConstructor
class AlgorithmProblem {
    @Id @Column(length = 36) private String id;
    @Column(nullable = false, length = 500) private String title;
    @Column(columnDefinition = "text") private String url;
    @Column(length = 200) private String level;
    // 주차 이름을 줄바꿈으로 이어 둔다(예: week3)
    @Column(nullable = false, length = 500) private String weeks;
    @Column(nullable = false) private Instant createdAt;
    @Column(nullable = false) private Instant editedAt;
}

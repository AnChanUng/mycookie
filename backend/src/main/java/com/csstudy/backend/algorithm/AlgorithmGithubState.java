package com.csstudy.backend.algorithm;

import jakarta.persistence.*;
import lombok.*;

// 풀이 저장소를 어디까지 가져왔는지
@Entity
@Table(name = "algorithm_github_states")
@Getter @Setter @NoArgsConstructor
class AlgorithmGithubState {
    // 설정에 적은 한 칸(이름=저장소)
    @Id @Column(length = 300) private String id;
    @Column(nullable = false, length = 64) private String head;
    // 이미 살펴본 문제들. 한 줄에 "문제 번호 플랫폼 번호"이고, 예전 기록에는 문제 번호만 있다. 코드가 먼저 올라오고 문제가 나중에 생겨도 놓치지 않게 새 문제만 다시 찾는다
    @Column(nullable = false, columnDefinition = "text") private String problems;
}

package com.csstudy.backend.algorithm;

import jakarta.persistence.*;
import lombok.*;

// 편집 코드를 한 번 맞게 넣은 계정. 어느 기기에서 로그인해도 다시 묻지 않는다
@Entity
@Table(name = "algorithm_editors")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor
class AlgorithmEditor {
    @Id private Long userId;
    // 그때의 편집 코드 표시. 코드를 바꾸면 맞지 않게 되어 다시 물어본다
    @Column(nullable = false, length = 64) private String codeMark;
}

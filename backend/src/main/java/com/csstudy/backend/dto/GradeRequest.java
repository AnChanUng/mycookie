package com.csstudy.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class GradeRequest {

    @NotBlank(message = "답변을 입력해주세요.")
    @Size(max = 5000)
    private String userAnswer;
}

package com.csstudy.backend.news;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.time.LocalDate;

// "이번 주 읽을거리" 추천 한 칸. 매주(월요일 시작) LLM이 지난 일주일 기술블로그 글에서 고른 글과 한 줄 이유를 둔다.
// 글 자체는 news_articles에 있고 여기에는 몇 번째 추천인지와 이유, 주제만 둔다
@Entity
@Table(name = "news_weekly_picks",
        uniqueConstraints = @UniqueConstraint(name = "uq_news_weekly_picks_rank", columnNames = {"week_start", "pick_rank"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WeeklyPick {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // 그 주 월요일(한국 시간)
    @Column(name = "week_start", nullable = false)
    private LocalDate weekStart;

    @Column(name = "pick_rank", nullable = false)
    private int rank;

    @Column(name = "article_id", nullable = false)
    private Long articleId;

    // 왜 읽으면 좋은지 한 문장
    @Column(nullable = false, length = 200)
    private String reason;

    // 핵심 주제 1~3개, 쉼표로 잇는다
    @Column(length = 120)
    private String topics;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
}

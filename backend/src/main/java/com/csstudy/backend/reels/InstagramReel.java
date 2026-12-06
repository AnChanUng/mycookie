package com.csstudy.backend.reels;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

// 인스타그램 계정에 올라간 릴스 한 편. 첫 화면 Shorts 줄이 이 주소로 인스타그램 재생기를 띄운다.
// 영상이나 썸네일은 저장하지 않고(인스타그램 주소는 시간이 지나면 바뀐다) 게시물 주소와 게시 시각만 둔다
@Entity
@Table(name = "instagram_reels",
        uniqueConstraints = @UniqueConstraint(name = "uq_instagram_reels_media_id", columnNames = "media_id"),
        indexes = @Index(name = "idx_instagram_reels_published", columnList = "published_at"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstagramReel {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // 인스타그램이 매긴 게시물 번호. 같은 릴스가 두 번 들어오지 않게 한다
    @Column(name = "media_id", nullable = false, length = 40)
    private String mediaId;

    // https://www.instagram.com/reel/코드/ 모양의 게시물 주소
    @Column(nullable = false, length = 300)
    private String permalink;

    @Column(name = "published_at", nullable = false)
    private Instant publishedAt;

    @Column(name = "fetched_at", nullable = false)
    private Instant fetchedAt;
}

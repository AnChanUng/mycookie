package com.csstudy.backend.reels;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

// 인스타그램 API 토큰. 장기 토큰은 60일 뒤 만료되므로 서버가 주기적으로 새로 받아 여기에 둔다(행은 하나뿐).
// 처음 값은 홈서버 .env의 INSTAGRAM_ACCESS_TOKEN이고, .env 값을 바꾸면 seedHash가 달라져 새 값으로 다시 시작한다
@Entity
@Table(name = "instagram_tokens")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstagramToken {

    static final long SINGLE_ROW = 1L;

    @Id
    private Long id;

    @Column(name = "access_token", nullable = false, length = 1000)
    private String accessToken;

    // 처음 넣은 .env 값의 SHA-256. 토큰 자체가 아니라 바뀌었는지만 본다
    @Column(name = "seed_hash", nullable = false, length = 64)
    private String seedHash;

    @Column(name = "refreshed_at", nullable = false)
    private Instant refreshedAt;
}

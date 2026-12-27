package com.csstudy.backend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

// 로그인 전 시작한 트리도 완성한 뒤 한 계정으로만 받을 수 있다.
@Entity
@Table(name = "cookie_tree_2027")
@Getter
@Setter
public class CookieTreeRun {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private int completed;

    @Column(name = "rewarded_user_id", unique = true)
    private Long rewardedUserId;
}

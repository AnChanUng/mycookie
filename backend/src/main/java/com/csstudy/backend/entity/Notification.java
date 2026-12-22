package com.csstudy.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

// 계정 한 명에게 온 알림 하나. 문구는 저장하지 않고 종류와 값만 두어, 볼 때 지금 닉네임으로 만든다(NotificationService)
@Entity
@Table(name = "notifications", indexes = {
        @Index(name = "idx_notifications_user", columnList = "user_id, id"),
        @Index(name = "idx_notifications_group", columnList = "user_id, group_key"),
        @Index(name = "idx_notifications_created", columnList = "created_at")})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification {

    /** 알림 설정에서 켜고 끄는 묶음 */
    public enum Category { SOCIAL, REWARD }

    @Getter
    @RequiredArgsConstructor
    public enum Kind {
        MESSAGE(Category.SOCIAL),
        FRIEND_REQUEST(Category.SOCIAL),
        FRIEND_ACCEPTED(Category.SOCIAL),
        TIER_UP(Category.REWARD),
        QUEST(Category.REWARD),
        GOAL_READY(Category.REWARD);

        private final Category category;
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private Kind kind;

    // 같은 일로 온 알림을 하나로 묶는 이름("message:12")
    @Column(name = "group_key", nullable = false, length = 80)
    private String groupKey;

    // 알림을 일으킨 계정. 없으면 서비스가 보낸 것이다
    @Column(name = "actor_id")
    private Long actorId;

    // 종류마다 문구에 필요한 값(대화방 번호, 등급 이름, "문제 수:포인트")
    @Column(length = 80)
    private String detail;

    // 묶인 수
    @Column(nullable = false)
    private int count;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;
}

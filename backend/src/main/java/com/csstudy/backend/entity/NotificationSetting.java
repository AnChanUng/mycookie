package com.csstudy.backend.entity;

import jakarta.persistence.*;
import lombok.*;

// 계정별 알림 설정. 줄이 없으면 모두 받는다
@Entity
@Table(name = "notification_settings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class NotificationSetting {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false)
    private boolean social;

    @Column(nullable = false)
    private boolean reward;

    // 새 알림이 오면 화면 아래에 잠깐 띄운다
    @Column(nullable = false)
    private boolean popup;

    public static NotificationSetting defaults(Long userId) { return new NotificationSetting(userId, true, true, true); }

    public boolean accepts(Notification.Category category) {
        return switch (category) { case SOCIAL -> social; case REWARD -> reward; };
    }
}

package com.csstudy.backend.chatbot;

import com.csstudy.backend.entity.User;
import jakarta.persistence.*;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "chatbot_update_activity", indexes = @Index(columnList = "user_id, asked_at"))
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Getter
class UpdateActivity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    @org.hibernate.annotations.OnDelete(action = org.hibernate.annotations.OnDeleteAction.CASCADE)
    private User user;

    @Column(name = "asked_at", nullable = false)
    private Instant askedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private UpdateTopic topic;

    UpdateActivity(User user, Instant askedAt, UpdateTopic topic) {
        this.user = user;
        this.askedAt = askedAt;
        this.topic = topic;
    }
}

package com.csstudy.backend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "cookie_tree_wish_2027", indexes = @Index(columnList = "updated_at"))
@Getter
@NoArgsConstructor
public class CookieTreeWish {
    @Id
    private UUID browserId;

    @Column(nullable = false, length = 120)
    private String text;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public CookieTreeWish(UUID browserId, String text) {
        this.browserId = browserId;
        this.text = text;
        this.updatedAt = Instant.now();
    }
}

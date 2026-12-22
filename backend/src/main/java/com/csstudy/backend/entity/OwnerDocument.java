package com.csstudy.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "owner_documents")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OwnerDocument {

    @Id
    @Column(name = "doc_key", length = 40)
    private String key;

    @Lob
    @Column(nullable = false, columnDefinition = "TEXT")
    private String json;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}

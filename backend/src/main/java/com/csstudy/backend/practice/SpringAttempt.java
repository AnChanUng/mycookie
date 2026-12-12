package com.csstudy.backend.practice;

import com.csstudy.backend.entity.User;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(name = "spring_written_attempts", indexes = {
    @Index(columnList = "owner_id,question,created"),
    @Index(columnList = "status,created")
})
class SpringAttempt {
    @Id UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    User owner;
    @Version Long version;
    String question;
    @Column(columnDefinition = "text") String prompt;
    @Column(length = 2000) String answer;
    @Column(columnDefinition = "text") String gradeJson;
    Instant created;
    String status;
    @Column(length = 500) String reason;
    @Column(length = 500) String review;
}

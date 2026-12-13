package com.csstudy.backend.practice;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;

interface SpringAttemptRepository extends JpaRepository<SpringAttempt, UUID> {
    Optional<SpringAttempt> findByIdAndOwnerId(UUID id, Long ownerId);
    Slice<SpringAttempt> findByOwnerIdAndQuestionOrderByCreatedDescIdDesc(Long ownerId, String question, Pageable page);
    Slice<SpringAttempt> findByStatusOrderByCreatedAscIdAsc(String status, Pageable page);
}

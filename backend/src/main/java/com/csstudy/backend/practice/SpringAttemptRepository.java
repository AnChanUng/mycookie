package com.csstudy.backend.practice;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

interface SpringAttemptRepository extends JpaRepository<SpringAttempt, UUID> {
    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
        update SpringAttempt a set a.gradeJson = :grade, a.version = a.version + 1
        where a.id = :id and a.owner.id = :owner and a.version = :version and a.status = 'saved'
        """)
    int replaceGrade(UUID id, Long owner, Long version, String grade);

    Optional<SpringAttempt> findByIdAndOwnerId(UUID id, Long ownerId);
    Slice<SpringAttempt> findByOwnerIdAndQuestionOrderByCreatedDescIdDesc(Long ownerId, String question, Pageable page);
    Slice<SpringAttempt> findByStatusOrderByCreatedAscIdAsc(String status, Pageable page);
}

package com.csstudy.backend.repository;

import com.csstudy.backend.entity.CookieTreeRun;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface CookieTreeRunRepository extends JpaRepository<CookieTreeRun, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from CookieTreeRun r where r.id = :id")
    Optional<CookieTreeRun> findForUpdate(@Param("id") UUID id);

    boolean existsByRewardedUserId(Long userId);
}

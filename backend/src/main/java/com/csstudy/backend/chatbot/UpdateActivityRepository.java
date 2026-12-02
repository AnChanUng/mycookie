package com.csstudy.backend.chatbot;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface UpdateActivityRepository extends JpaRepository<UpdateActivity, Long> {
    List<UpdateActivity> findTop100ByUser_IdAndAskedAtBetweenOrderByAskedAtDescIdDesc(Long userId, Instant from, Instant to);
    @Modifying
    @Query("delete from UpdateActivity a where a.user.id = :userId")
    void deleteByUser_Id(@Param("userId") Long userId);
    @Modifying
    @Query("delete from UpdateActivity a where a.askedAt < :cutoff")
    void deleteByAskedAtBefore(@Param("cutoff") Instant cutoff);
}

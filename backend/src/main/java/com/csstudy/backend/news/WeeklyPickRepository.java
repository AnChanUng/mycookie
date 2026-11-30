package com.csstudy.backend.news;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface WeeklyPickRepository extends JpaRepository<WeeklyPick, Long> {

    List<WeeklyPick> findByWeekStartOrderByRankAsc(LocalDate weekStart);

    boolean existsByWeekStart(LocalDate weekStart);

    @Modifying
    @Query("delete from WeeklyPick p where p.weekStart = :weekStart")
    int deleteWeek(@Param("weekStart") LocalDate weekStart);
}

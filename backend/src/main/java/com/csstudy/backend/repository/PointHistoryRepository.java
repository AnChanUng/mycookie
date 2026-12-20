package com.csstudy.backend.repository;

import com.csstudy.backend.entity.PointHistory;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface PointHistoryRepository extends JpaRepository<PointHistory, Long> {
    List<PointHistory> findTop30ByUserIdOrderByIdDesc(Long userId);

    // before보다 앞선 내역을 최근 것부터. sign이 0이면 모두, 1이면 받은 것, -1이면 쓴 것
    @Query("select h from PointHistory h where h.userId = :userId and h.id < :before"
            + " and (:sign = 0 or (:sign = 1 and h.amount > 0) or (:sign = -1 and h.amount < 0)) order by h.id desc")
    List<PointHistory> page(@Param("userId") Long userId, @Param("before") Long before, @Param("sign") int sign, Pageable page);

    // since 뒤로 꾸준히 모은 포인트(출석, 풀이, 퀘스트). 어쩌다 한 번 들어오는 승급 보상은 뺀다
    @Query("select coalesce(sum(h.amount), 0) from PointHistory h where h.userId = :userId and h.createdAt >= :since"
            + " and h.reason in (com.csstudy.backend.entity.PointHistory.Reason.ATTEND, com.csstudy.backend.entity.PointHistory.Reason.SOLVED,"
            + " com.csstudy.backend.entity.PointHistory.Reason.QUEST)")
    long earnedSince(@Param("userId") Long userId, @Param("since") Instant since);
}

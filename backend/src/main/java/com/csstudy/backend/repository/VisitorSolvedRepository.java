package com.csstudy.backend.repository;

import com.csstudy.backend.entity.VisitorSolved;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.time.Instant;
import java.util.List;

@Repository
public interface VisitorSolvedRepository extends JpaRepository<VisitorSolved, Long> {

    Optional<VisitorSolved> findByVisitorId(String visitorId);
    List<VisitorSolved> findByUserId(Long userId);

    // 첫 보고가 겹쳐도 유일 제약 오류로 트랜잭션이 깨지지 않게, 행이 없을 때만 만든다. 이미 있으면 그대로 둔다
    @Modifying
    @Query(value = "insert into visitor_solved (visitor_id, count, updated_at) values (:visitorId, -1, :now) on conflict do nothing", nativeQuery = true)
    int insertIfAbsent(@Param("visitorId") String visitorId, @Param("now") Instant now);
}

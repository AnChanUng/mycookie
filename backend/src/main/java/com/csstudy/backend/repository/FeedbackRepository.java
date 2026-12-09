package com.csstudy.backend.repository;

import com.csstudy.backend.entity.Feedback;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@Repository
public interface FeedbackRepository extends JpaRepository<Feedback, Long> {

    // 한 방문자가 하루에 보낼 수 있는 제보 수를 막는 데 쓴다
    long countByVisitorIdAndDay(String visitorId, LocalDate day);

    // 사이트 전체 하루 상한(스팸으로 이슈 목록이 덮이지 않게)
    long countByDay(LocalDate day);

    // 처리를 끝내지 못한 제보를 오래된 것부터. 재처리기(FeedbackSweeper)가 쓴다.
    // 켜진 단계만 본다. GitHub 토큰이 없어 이슈를 영영 만들지 않는 환경에서 알림까지 끝난 제보가
    // 한 번에 가져오는 개수를 채워 뒤의 미완료 제보가 밀리지 않게 한다
    @Query("select f from Feedback f where f.createdAt between :from and :to"
            + " and ((:issues = true and f.issueNumber is null) or (:notices = true and f.notifiedAt is null))"
            + " order by f.id")
    List<Feedback> findUnfinished(Instant from, Instant to, boolean issues, boolean notices, Pageable page);
}

package com.csstudy.backend.algorithm;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

interface AlgorithmSolutionRepository extends JpaRepository<AlgorithmSolution, String> {
    // 목록과 인원수에는 본문이 필요 없어 읽지 않는다
    record Row(String id, String problemId, String member, boolean solved, Instant syncedAt) {}

    @Query("select new com.csstudy.backend.algorithm.AlgorithmSolutionRepository$Row(s.id, s.problemId, s.member, s.solved, s.syncedAt) from AlgorithmSolution s")
    List<Row> rows();

    List<AlgorithmSolution> findByProblemId(String problemId);

    Optional<AlgorithmSolution> findFirstByNotionPageOrderByIdAsc(String notionPage);

    @Query("select s.id from AlgorithmSolution s where s.notionMark is null and s.syncedAt < :before")
    List<String> notionOnlyIdsBefore(Instant before);

    @Query("select s.id from AlgorithmSolution s where s.pendingBase is not null order by s.id")
    List<String> pendingIds();

    boolean existsByProblemIdAndMemberAndAnnouncedTrue(String problemId, String member);
}

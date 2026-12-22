package com.csstudy.backend.algorithm;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

interface AlgorithmReviewRepository extends JpaRepository<AlgorithmReview, Long> {
    interface Count { String getProblemId(); long getTotal(); }

    List<AlgorithmReview> findByProblemIdOrderByIdAsc(String problemId);

    @Query("select r.problemId as problemId, count(r) as total from AlgorithmReview r group by r.problemId")
    List<Count> counts();
}

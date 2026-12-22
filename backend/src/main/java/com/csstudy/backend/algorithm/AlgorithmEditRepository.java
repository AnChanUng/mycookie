package com.csstudy.backend.algorithm;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

interface AlgorithmEditRepository extends JpaRepository<AlgorithmEdit, Long> {
    List<AlgorithmEdit> findByProblemIdOrderByIdAsc(String problemId);
}

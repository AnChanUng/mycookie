package com.csstudy.backend.news;

import java.util.List;

// 지난 일주일 기술블로그 글 목록에서 "이번 주 읽을거리"를 고르는 쪽. 운영에서는 Gemini가 고르고, 테스트에서는 가짜로 바꾼다
public interface ReadsCurator {

    record Candidate(long id, String company, String title, String summary) {}

    record Pick(long id, String reason, List<String> topics) {}

    boolean available();

    List<Pick> choose(List<Candidate> candidates) throws Exception;
}

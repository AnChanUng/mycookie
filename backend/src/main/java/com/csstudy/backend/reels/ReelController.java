package com.csstudy.backend.reels;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Map;

// 첫 화면 Shorts 줄: 인스타그램에서 읽어 둔 릴스 주소와 조회수(아직 모르면 null)를 최신순으로 준다. 동기화를 끄면 새 릴스는 더 들어오지 않고 이미 읽어 둔 편은 그대로 준다.
// 한 번도 읽지 않았으면 빈 목록이고, 화면은 저장소의 목록을 쓴다
@RestController
@RequestMapping("/api/v1/reels")
@RequiredArgsConstructor
public class ReelController {

    static final int LIMIT = 30;

    private final InstagramReelRepository reels;

    public record Row(String url, Instant publishedAt, Long views) {}

    @GetMapping
    public Map<String, Object> list() {
        List<Row> rows = reels.findAllByOrderByPublishedAtDesc(PageRequest.of(0, LIMIT)).stream()
                .map(r -> new Row(r.getPermalink(), r.getPublishedAt(), r.getViews())).toList();
        return Map.of("items", rows);
    }
}

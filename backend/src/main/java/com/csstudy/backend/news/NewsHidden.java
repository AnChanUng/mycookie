package com.csstudy.backend.news;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

// 원문 회사가 내려 달라고 한 기술블로그 글을 사이트 어디에도 보여 주지 않는다.
// 홈서버 .env의 NEWS_HIDDEN에 쉼표로 적는다. 항목마다
//   소스 키(NewsSources의 key, 예: inflab) 또는 회사 이름(예: 인프랩): 그 회사 글 전체를 숨기고 더 모으지 않는다
//   글 주소(https://...): 그 글 하나만 숨기고 다시 모으지 않는다
// 적고 백엔드를 다시 켜면 기술블로그 목록, 이번 주 읽을거리, 학습 메일에서 바로 빠진다(DB의 글은 지우지 않는다)
@Component
public class NewsHidden {

    private final Set<String> names;
    private final Set<String> urls;

    public NewsHidden(@Value("${app.news.hidden:}") String raw) {
        Set<String> entries = Arrays.stream(raw == null ? new String[0] : raw.split(","))
                .map(String::strip).filter(s -> !s.isEmpty()).collect(Collectors.toSet());
        this.urls = entries.stream().filter(NewsHidden::isUrl).map(NewsHidden::normalize).collect(Collectors.toUnmodifiableSet());
        this.names = entries.stream().filter(s -> !isUrl(s)).collect(Collectors.toUnmodifiableSet());
    }

    /** 소스 전체(회사)를 숨겼는지 */
    public boolean hidesSource(NewsSources.Source source) {
        return names.contains(source.key()) || names.contains(source.company());
    }

    /** 회사 이름을 적었거나 그 회사의 소스를 모두 숨겼는지(회사 고르기 목록에서 뺄지) */
    public boolean hidesCompany(String company) {
        if (names.contains(company)) return true;
        List<NewsSources.Source> own = NewsSources.ALL.stream().filter(s -> s.company().equals(company)).toList();
        return !own.isEmpty() && own.stream().allMatch(this::hidesSource);
    }

    /** 이 회사 또는 이 글 주소를 숨겼는지 */
    public boolean hides(String sourceKey, String company, String url) {
        return (sourceKey != null && names.contains(sourceKey)) || (company != null && names.contains(company))
                || (url != null && urls.contains(normalize(url)));
    }

    public boolean hides(NewsArticle a) {
        return a != null && hides(a.getSourceKey(), a.getCompany(), a.getUrl());
    }

    /** 숨긴 글을 빼는 조회 조건. 숨긴 것이 없으면 조건을 걸지 않는다 */
    public Specification<NewsArticle> visible() {
        return (root, q, cb) -> {
            var out = cb.conjunction();
            if (!names.isEmpty()) {
                out = cb.and(out, cb.not(root.get("sourceKey").in(names)), cb.not(root.get("company").in(names)));
            }
            // 주소는 끝의 /만 다를 수 있어 두 모양을 함께 막는다
            if (!urls.isEmpty()) {
                Set<String> both = urls.stream().flatMap(u -> java.util.stream.Stream.of(u, u + "/")).collect(Collectors.toSet());
                out = cb.and(out, cb.not(root.get("url").in(both)));
            }
            return out;
        };
    }

    private static boolean isUrl(String s) {
        return s.startsWith("http://") || s.startsWith("https://");
    }

    private static String normalize(String url) {
        String u = url.strip();
        while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
        return u;
    }
}

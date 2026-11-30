package com.csstudy.backend;

import com.csstudy.backend.news.NewsArticle;
import com.csstudy.backend.news.NewsArticleRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 검색 종류(kind): 전공노트, 웹노트는 search_documents에서, 기술블로그는 news_articles(기술 출처만)에서 찾고
// 종류별 맞는 수(counts)를 함께 돌려준다. 시험용 H2라 LIKE 경로를 확인한다
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class SearchKindTest {

    @Autowired MockMvc mvc;
    @Autowired NewsArticleRepository articles;

    private void article(String key, String company, String url, String title, String summary, String at) {
        articles.save(NewsArticle.builder().sourceKey(key).company(company).sourceName(company + " 블로그")
                .urlHash("search-test-" + Integer.toHexString(url.hashCode())).url(url).title(title).summary(summary)
                .publishedAt(Instant.parse(at)).fetchedAt(Instant.parse(at)).build());
    }

    @Test
    void searchesNotesWebNotesAndTechBlogsWithCounts() throws Exception {
        article("inflab", "인프랩", "https://tech.inflab.com/idem-old/", "결제 API 이야기", "멱등키로 중복 결제를 막은 방법", "2026-11-01T00:00:00Z");
        article("inflab", "인프랩", "https://tech.inflab.com/idem-new/", "멱등키 설계 회고", "요약", "2026-11-20T00:00:00Z");
        // 뉴스룸 글은 기술블로그 검색에 나오지 않는다
        article("samsung", "삼성전자", "https://news.samsung.com/kr/idem/", "멱등키 보도자료", "요약", "2026-11-25T00:00:00Z");

        mvc.perform(get("/api/v1/search").param("q", "멱등키"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kind").value("all"))
                .andExpect(jsonPath("$.counts.question").value(0))
                .andExpect(jsonPath("$.counts.note").value(1))
                .andExpect(jsonPath("$.counts.web").value(1))
                .andExpect(jsonPath("$.counts.tech").value(2))
                .andExpect(jsonPath("$.total").value(4))
                // 제목에 검색어가 든 글이 먼저: 노트(제목 일치), 기술블로그 새 글(제목 일치), 그다음 웹노트, 예전 기술블로그 글
                .andExpect(jsonPath("$.items[0].kind").value("note"))
                .andExpect(jsonPath("$.items[0].url").value("/notes#idem-note"))
                .andExpect(jsonPath("$.items[1].kind").value("tech"))
                .andExpect(jsonPath("$.items[1].title").value("멱등키 설계 회고"))
                .andExpect(jsonPath("$.items[1].url").value("https://tech.inflab.com/idem-new/"))
                .andExpect(jsonPath("$.items[2].kind").value("web"))
                .andExpect(jsonPath("$.items[3].kind").value("tech"))
                .andExpect(jsonPath("$.items.length()").value(4));

        mvc.perform(get("/api/v1/search").param("q", "멱등키").param("kind", "tech"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].bank").value("인프랩"))
                .andExpect(jsonPath("$.counts.note").value(1));

        mvc.perform(get("/api/v1/search").param("q", "멱등키").param("kind", "web"))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value("web-idem"));

        // 예전처럼 kind 없이 문제를 찾으면 문제 결과에 kind=question이 붙는다
        mvc.perform(get("/api/v1/search").param("q", "교착상태").param("kind", "question"))
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items[0].kind").value("question"))
                .andExpect(jsonPath("$.items[0].bank").value("csnote"));
    }

    @Test
    void rejectsUnknownKind() throws Exception {
        mvc.perform(get("/api/v1/search").param("q", "교착상태").param("kind", "video"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }
}

package com.csstudy.backend;

import com.csstudy.backend.search.SearchService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 문제 검색 API. 시험용 H2에는 pg_trgm이 없으므로 LIKE 검색 경로를 확인한다(PostgreSQL 경로는 SearchPostgresTest)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SearchTest {

    @Autowired MockMvc mvc;
    @Autowired SearchService search;

    @Test
    void findsDocumentsContainingEveryWordAndPutsTitleMatchesFirst() throws Exception {
        // "교착상태"는 두 문제에 있고, 제목에 들어 있는 문제가 먼저 나온다
        mvc.perform(get("/api/v1/search").param("q", "  교착상태 "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.query").value("교착상태"))
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.fuzzy").value(false))
                .andExpect(jsonPath("$.items[0].bank").value("csnote"))
                .andExpect(jsonPath("$.items[0].id").value("os-1"))
                .andExpect(jsonPath("$.items[1].id").value("db-1"))
                .andExpect(jsonPath("$.items[1].snippet").value(containsString("교착상태")));

        // 띄어 쓴 단어가 모두 들어 있어야 하고, 영문은 대소문자를 가리지 않는다
        mvc.perform(get("/api/v1/search").param("q", "tcp 윈도우"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value("net-1"));
        mvc.perform(get("/api/v1/search").param("q", "tcp 교착상태"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.items").isEmpty());
    }

    @Test
    void treatsLikeWildcardsAsPlainCharacters() throws Exception {
        mvc.perform(get("/api/v1/search").param("q", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value("esc-1"));
        mvc.perform(get("/api/v1/search").param("q", "a_b"))
                .andExpect(jsonPath("$.total").value(1));
        mvc.perform(get("/api/v1/search").param("q", "_"))
                .andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void rejectsEmptyOrTooLongQueryWithCookieError() throws Exception {
        mvc.perform(get("/api/v1/search").param("q", "   "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SEARCH_QUERY_INVALID"));
        mvc.perform(get("/api/v1/search"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SEARCH_QUERY_INVALID"));
        mvc.perform(get("/api/v1/search").param("q", "가".repeat(101)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SEARCH_QUERY_INVALID"));
    }

    @Test
    void chatbotCanReadApprovedQuestionByTheSameReferenceAsSearchResults() throws Exception {
        mvc.perform(get("/api/v1/search").param("q", "낙관적 잠금"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].bank").value("practical"))
                .andExpect(jsonPath("$.items[0].id").value("prq-example"))
                .andExpect(jsonPath("$.items[0].studyContext").doesNotExist());

        var question = search.studyQuestion("practical", "prq-example").orElseThrow();
        assertTrue(question.text().contains("2. 충돌"));
        assertTrue(question.explanation().startsWith("정답은 2번"));
        assertTrue(search.studyQuestion("practical", "없는-문제").isEmpty());
        assertTrue(search.studyQuestion("notes", "idem-note").isEmpty());
        assertTrue(search.studyQuestion("private", "prq-example").isEmpty());
    }
}

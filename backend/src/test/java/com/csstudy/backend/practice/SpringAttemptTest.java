package com.csstudy.backend.practice;

import com.csstudy.backend.entity.User;
import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.RoleService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.context.ActiveProfiles;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@DataJpaTest
@ActiveProfiles("test")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class SpringAttemptTest {
    @Autowired SpringAttemptRepository repository;
    @Autowired EntityManager em;

    @Test void historyAndReviewArePrivateAndRetrySafe() throws Exception {
        var mapper = new ObjectMapper().findAndRegisterModules();
        var auth = mock(AuthService.class);
        var roles = mock(RoleService.class);
        var api = new SpringAttemptController(repository, new SpringWrittenPractice(mapper), auth, roles, mapper);
        var owner = new MockHttpServletRequest();
        var other = new MockHttpServletRequest();
        var user = User.builder().nickname("writer").password("test").build();
        var second = User.builder().nickname("reader").password("test").build();
        em.persist(user);
        em.persist(second);
        when(auth.requireUser(owner)).thenReturn(user);
        when(auth.requireUser(other)).thenReturn(second);
        var id = UUID.randomUUID();
        var submission = new SpringAttemptController.Save(id, "final 필드로 재할당을 막는다.");
        assertEquals(1, api.save("di", submission, owner).grade().score());
        em.flush();
        em.clear();
        assertEquals(id, api.save("di", submission, owner).id());
        assertEquals(1, api.history("di", 0, owner).items().size());
        assertTrue(api.history("di", 0, other).items().isEmpty());
        var comment = new SpringAttemptController.Comment("세 번째 기준을 확인해 주세요.");
        assertEquals(CookieErrorCode.SPRING_WRITTEN_ATTEMPT_NOT_FOUND,
            assertThrows(CookieException.class, () -> api.report(id, comment, other)).getErrorCode());
        assertEquals(CookieErrorCode.SPRING_WRITTEN_ATTEMPT_NOT_FOUND,
            assertThrows(CookieException.class, () -> api.delete(id, other)).getErrorCode());
        assertEquals(CookieErrorCode.SPRING_WRITTEN_ATTEMPT_DUPLICATED, assertThrows(CookieException.class,
            () -> api.save("di", new SpringAttemptController.Save(id, "다른 답안"), owner)).getErrorCode());
        assertTrue(api.pending(0, owner).items().isEmpty());
        api.report(id, comment, owner);
        em.flush();
        assertEquals(CookieErrorCode.SPRING_WRITTEN_REPORT_CLOSED,
            assertThrows(CookieException.class, () -> api.report(id, comment, owner)).getErrorCode());
        assertEquals(id, api.pending(0, owner).items().get(0).id());
        var decision = new SpringAttemptController.Review("upheld", "근거가 확인됩니다.");
        when(roles.require(other, Role.ADMIN)).thenThrow(new CookieException(CookieErrorCode.ROLE_REQUIRED));
        assertEquals(CookieErrorCode.ROLE_REQUIRED,
            assertThrows(CookieException.class, () -> api.pending(0, other)).getErrorCode());
        assertEquals(CookieErrorCode.ROLE_REQUIRED,
            assertThrows(CookieException.class, () -> api.resolve(id, decision, other)).getErrorCode());
        api.resolve(id, decision, owner);
        em.flush();
        assertEquals(CookieErrorCode.SPRING_WRITTEN_REPORT_CLOSED,
            assertThrows(CookieException.class, () -> api.resolve(id, decision, owner)).getErrorCode());
        em.clear();
        assertEquals(decision.text(), api.history("di", 0, owner).items().get(0).review());
        assertTrue(api.pending(0, owner).items().isEmpty());
        api.delete(id, owner);
        em.flush();
        assertTrue(api.history("di", 0, owner).items().isEmpty());
    }

    @Test void reviewRequiresConsentOwnerAndUnchangedAttempt() throws Exception {
        var mapper = new ObjectMapper().findAndRegisterModules();
        var auth = mock(AuthService.class);
        var practice = new SpringWrittenPractice(mapper);
        var attempts = new SpringAttemptController(repository, practice, auth, mock(RoleService.class), mapper);
        var client = mock(SpringReviewClient.class);
        when(client.configured()).thenReturn(true);
        when(client.evaluate(any(), any(), any())).thenReturn(mapper.readTree("[\"\"]"));
        var api = new SpringReviewController(new SpringHeldReview(client, true, 3, 30), practice, repository, auth, mapper);
        var owner = new MockHttpServletRequest();
        var other = new MockHttpServletRequest();
        var user = User.builder().nickname("author").password("test").build();
        var reader = User.builder().nickname("another").password("test").build();
        em.persist(user);
        em.persist(reader);
        when(auth.requireUser(owner)).thenReturn(user);
        when(auth.requireUser(other)).thenReturn(reader);
        String text = "필수 인자가 빌드에 영향을 준다.";
        var id = UUID.randomUUID();
        var input = new SpringReviewController.Submission(text, id, true);
        var initial = attempts.save("di", new SpringAttemptController.Save(id, text), owner);
        assertEquals(1, initial.grade().getHeldCount());
        em.flush();
        em.clear();
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(api).build();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .post("/api/v1/practice/spring-written/di/ai-review").contentType("application/json")
                .content(mapper.writeValueAsBytes(new SpringReviewController.Submission(text, id, false))))
            .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
        assertThrows(CookieException.class, () -> api.review("di", input, other));
        assertThrows(CookieException.class, () -> api.review("scope", input, owner));
        verifyNoInteractions(client);
        assertEquals("REVIEWED", api.review("di", input, owner).status());
        em.clear();
        var saved = attempts.history("di", 0, owner).items().get(0);
        assertTrue(saved.grade().items().get(1).aiReviewed());
        assertEquals(0, saved.grade().getHeldCount());
        assertEquals(0, repository.replaceGrade(id, user.getId(), 0L, "{}"));
        assertEquals("UNCHANGED", api.review("di", input, owner).status());
        verify(client, times(1)).evaluate(any(), any(), any());
    }

    @Test void reviewOldHoldWithoutRegradingFinalItemsOrCreatingAnotherRow() throws Exception {
        var mapper = new ObjectMapper().findAndRegisterModules();
        var auth = mock(AuthService.class);
        var practice = new SpringWrittenPractice(mapper);
        var attempts = new SpringAttemptController(repository, practice, auth, mock(RoleService.class), mapper);
        var client = mock(SpringReviewClient.class);
        var api = new SpringReviewController(new SpringHeldReview(client, true, 3, 30), practice, repository, auth, mapper);
        var request = new MockHttpServletRequest();
        var user = User.builder().nickname("writer").password("test").build();
        em.persist(user);
        when(auth.requireUser(request)).thenReturn(user);
        var id = UUID.randomUUID();
        String text = "저장소를 안 주고는 이 서비스를 만들 수 없고 한번 꽂은 참조는 final이라 다른 걸로 갈아 끼우지 못해요.";
        var initial = attempts.save("di", new SpringAttemptController.Save(id, text), request);
        assertEquals(1, initial.grade().score());
        var old = new java.util.ArrayList<>(initial.grade().items());
        var row = repository.findById(id).orElseThrow();
        var input = new SpringReviewController.Submission(text, id, true);
        old.set(1, new SpringWrittenGrader.Item(old.get(1).criterion(), null, "힌트", "보류"));
        row.gradeJson = mapper.writeValueAsString(new SpringWrittenGrader.Grade(0, old));
        assertEquals("UNCHANGED", api.review("di", input, request).status());
        old.set(1, new SpringWrittenGrader.Item(old.get(1).criterion(), null, "힌트", null));
        row.gradeJson = mapper.writeValueAsString(new SpringWrittenGrader.Grade(0, old));
        em.flush();
        em.clear();
        verifyNoInteractions(client);
        when(client.configured()).thenReturn(true);
        when(client.evaluate(initial.prompt(), java.util.List.of(old.get(2).criterion()), text))
            .thenReturn(mapper.createArrayNode().add("final이라 다른 걸로 갈아 끼우지 못해요"));
        assertEquals("REVIEWED", api.review("di", input, request).status());
        em.clear();
        var history = attempts.history("di", 0, request).items();
        assertEquals(1, history.size());
        var saved = history.get(0);
        assertEquals(id, saved.id());
        assertEquals(1, saved.grade().score());
        assertEquals(old.get(1), saved.grade().items().get(1));
        assertTrue(saved.grade().items().get(2).aiReviewed());
        assertEquals("UNCHANGED", api.review("di", input, request).status());
        verify(client, times(1)).evaluate(any(), any(), any());
    }
}

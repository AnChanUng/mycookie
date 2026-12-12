package com.csstudy.backend.practice;

import com.csstudy.backend.entity.User;
import com.csstudy.backend.service.AdminAuth;
import com.csstudy.backend.service.AuthService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;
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
        var admin = mock(AdminAuth.class);
        var api = new SpringAttemptController(repository, new SpringWrittenPractice(mapper), auth, admin, mapper);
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
        assertThrows(ResponseStatusException.class, () -> api.report(id, comment, other));
        assertThrows(ResponseStatusException.class, () -> api.delete(id, other));
        assertTrue(api.pending(0, owner).items().isEmpty());
        api.report(id, comment, owner);
        em.flush();
        assertThrows(ResponseStatusException.class, () -> api.report(id, comment, owner));
        assertEquals(id, api.pending(0, owner).items().get(0).id());
        var decision = new SpringAttemptController.Review("upheld", "근거가 확인됩니다.");
        doThrow(new SecurityException()).when(admin).require(null, other);
        assertThrows(SecurityException.class, () -> api.pending(0, other));
        assertThrows(SecurityException.class, () -> api.resolve(id, decision, other));
        api.resolve(id, decision, owner);
        em.flush();
        em.clear();
        assertEquals(decision.text(), api.history("di", 0, owner).items().get(0).review());
        assertTrue(api.pending(0, owner).items().isEmpty());
        api.delete(id, owner);
        em.flush();
        assertTrue(api.history("di", 0, owner).items().isEmpty());
    }
}

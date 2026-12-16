package com.csstudy.backend.controller;

import com.csstudy.backend.entity.DevLogEntry;
import com.csstudy.backend.entity.User;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.DevLogHeaderService;
import com.csstudy.backend.service.DevLogService;
import com.csstudy.backend.service.RoleService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

// 저장이 트랜잭션 끝에서 version 충돌로 밀리면 일지 전용 충돌 코드(409)로 알려 준다
class DevLogStaleTest {

    private final DevLogService devLog = mock(DevLogService.class);
    private final DevLogHeaderService header = mock(DevLogHeaderService.class);
    private final RoleService roles = mock(RoleService.class);
    private final DevLogController controller = new DevLogController(devLog, mock(AuthService.class), roles, header);

    @Test
    void 동시_저장_충돌은_일지_충돌_코드로_바꾼다() {
        when(roles.require(any(), any())).thenReturn(new User());
        var stale = new ObjectOptimisticLockingFailureException(DevLogEntry.class, 1L);
        when(devLog.save(any(), any(), any())).thenThrow(stale);
        when(header.save(any(), any())).thenThrow(stale);
        doThrow(stale).when(devLog).delete(any());
        var request = new MockHttpServletRequest();

        for (Runnable call : new Runnable[] {
                () -> controller.save("2026-11-20", Map.of(), request),
                () -> controller.saveHeader(Map.of(), request),
                () -> controller.delete("2026-11-20", request)}) {
            assertThatThrownBy(call::run).isInstanceOfSatisfying(CookieException.class, e -> {
                assertThat(e.getErrorCode()).isEqualTo(CookieErrorCode.DEVLOG_EDIT_CONFLICT);
                assertThat(e.getErrorCode().status().value()).isEqualTo(409);
            });
        }
    }
}

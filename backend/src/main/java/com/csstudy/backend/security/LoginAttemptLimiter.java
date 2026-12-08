package com.csstudy.backend.security;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// 계정별 비밀번호 실패 제한. IP를 여러 개 써도 한 계정에는 정해진 횟수까지만 비밀번호를 넣어 볼 수 있다.
//   {prefix}login:fail:{userId}  기준 시간(기본 15분) 동안 틀린 횟수(첫 실패부터 TTL)
//   {prefix}login:lock:{userId}  잠금 표시(기본 15분 TTL). 시간이 지나면 저절로 풀린다
// 로그인에 성공하면 둘 다 지운다. REDIS_ENABLED=false거나 Redis에 닿지 않으면 이 백엔드의 메모리로 대신한다
@Slf4j
@Component
public class LoginAttemptLimiter {

    private static final DefaultRedisScript<Long> FAIL = new DefaultRedisScript<>("""
            local count = redis.call('INCR', KEYS[1])
            if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
            if count >= tonumber(ARGV[2]) then
              redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
              redis.call('DEL', KEYS[1])
            end
            return count
            """, Long.class);

    private final StringRedisTemplate redis;
    private final String prefix;
    private final boolean enabled;
    private final int maxFailures;
    private final Duration window;
    private final Duration lockFor;
    private final Clock clock;
    private final LinkedHashMap<Long, long[]> failures = new LinkedHashMap<>(128, .75f, true); // 계정 -> {시작, 횟수}
    private final LinkedHashMap<Long, Long> locks = new LinkedHashMap<>(128, .75f, true);     // 계정 -> 풀리는 시각
    private long lastWarn;

    @Autowired
    public LoginAttemptLimiter(ObjectProvider<StringRedisTemplate> redis,
                               @Value("${app.redis.enabled:false}") boolean redisEnabled,
                               @Value("${app.redis.key-prefix:local:}") String prefix,
                               @Value("${app.security.login-lock.enabled:true}") boolean enabled,
                               @Value("${app.security.login-lock.max-failures:10}") int maxFailures,
                               @Value("${app.security.login-lock.window-minutes:15}") int windowMinutes,
                               @Value("${app.security.login-lock.minutes:15}") int lockMinutes) {
        this(redisEnabled ? redis.getIfAvailable() : null, prefix, enabled, maxFailures,
                Duration.ofMinutes(Math.max(1, windowMinutes)), Duration.ofMinutes(Math.max(1, lockMinutes)), Clock.systemUTC());
    }

    LoginAttemptLimiter(StringRedisTemplate redis, String prefix, boolean enabled, int maxFailures,
                        Duration window, Duration lockFor, Clock clock) {
        this.redis = redis;
        this.prefix = prefix + "login:";
        this.enabled = enabled;
        this.maxFailures = Math.max(1, maxFailures);
        this.window = window;
        this.lockFor = lockFor;
        this.clock = clock;
    }

    /** 잠겨 있으면 풀릴 때까지 남은 시간, 아니면 Duration.ZERO */
    public Duration lockedFor(Long userId) {
        if (!enabled || userId == null) return Duration.ZERO;
        if (redis != null) {
            try {
                Long ms = redis.getExpire(prefix + "lock:" + userId, java.util.concurrent.TimeUnit.MILLISECONDS);
                return ms != null && ms > 0 ? Duration.ofMillis(ms) : Duration.ZERO;
            } catch (RuntimeException e) {
                warn(e);
            }
        }
        return memoryLockedFor(userId);
    }

    /** 비밀번호를 한 번 틀렸다. 이번 실패로 잠겼으면 true */
    public boolean fail(Long userId) {
        if (!enabled || userId == null) return false;
        boolean locked;
        if (redis != null) {
            try {
                Long count = redis.execute(FAIL, List.of(prefix + "fail:" + userId, prefix + "lock:" + userId),
                        Long.toString(window.toMillis()), Integer.toString(maxFailures), Long.toString(lockFor.toMillis()));
                locked = count != null && count >= maxFailures;
                if (locked) log.warn("비밀번호를 {}번 틀려 계정 로그인을 {}분 막습니다(계정 번호 {})", maxFailures, lockFor.toMinutes(), userId);
                return locked;
            } catch (RuntimeException e) {
                warn(e);
            }
        }
        locked = memoryFail(userId);
        if (locked) log.warn("비밀번호를 {}번 틀려 계정 로그인을 {}분 막습니다(계정 번호 {})", maxFailures, lockFor.toMinutes(), userId);
        return locked;
    }

    /** 로그인에 성공하면 틀린 횟수를 지운다 */
    public void succeed(Long userId) {
        if (!enabled || userId == null) return;
        if (redis != null) {
            try {
                redis.delete(List.of(prefix + "fail:" + userId, prefix + "lock:" + userId));
            } catch (RuntimeException e) {
                warn(e);
            }
        }
        synchronized (this) {
            failures.remove(userId);
            locks.remove(userId);
        }
    }

    public int maxFailures() { return maxFailures; }

    private synchronized Duration memoryLockedFor(Long userId) {
        Long until = locks.get(userId);
        if (until == null) return Duration.ZERO;
        long left = until - clock.millis();
        if (left > 0) return Duration.ofMillis(left);
        locks.remove(userId);
        return Duration.ZERO;
    }

    private synchronized boolean memoryFail(Long userId) {
        long now = clock.millis();
        long[] entry = failures.get(userId);
        if (entry == null || now - entry[0] >= window.toMillis()) { entry = new long[]{now, 0}; failures.put(userId, entry); }
        entry[1]++;
        trim(failures);
        if (entry[1] < maxFailures) return false;
        failures.remove(userId);
        locks.put(userId, now + lockFor.toMillis());
        trim(locks);
        return true;
    }

    private static void trim(Map<Long, ?> map) {
        var it = map.keySet().iterator();
        while (map.size() > 20_000 && it.hasNext()) { it.next(); it.remove(); }
    }

    private void warn(RuntimeException e) {
        long now = clock.millis();
        if (now - lastWarn > 60_000) {
            lastWarn = now;
            log.warn("Redis에 닿지 않아 로그인 실패 횟수를 메모리로 셉니다: {}", e.getClass().getSimpleName());
        }
    }
}

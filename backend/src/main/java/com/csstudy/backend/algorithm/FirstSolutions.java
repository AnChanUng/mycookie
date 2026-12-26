package com.csstudy.backend.algorithm;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.zip.GZIPInputStream;

/**
 * 예전에 쓴 풀이를 서버가 켜질 때 한 번 채운다. 이미 풀이가 있는 칸은 건드리지 않는다.
 * 저장소가 공개라 파일은 잠가 두고, 서버 설정에만 있는 문제 목록 번호로 연다.
 */
@Service
@Slf4j
class FirstSolutions {

    /** rows: 옮길 풀이, sources: 풀이 저장소 설정(이름=계정/저장소). 환경변수에 적으면 그쪽을 쓴다. solutionDb: 노션 풀이 목록 번호, starts: 사람마다 시작한 주차 */
    @JsonIgnoreProperties(ignoreUnknown = true)
    record Bundle(List<AlgorithmStudy.Import> rows, String sources, String solutionDb, Map<String, Integer> starts) {}

    private static final int IV = 12, TAG_BITS = 128;

    private final AlgorithmStudy study;
    private final byte[] file;
    private final String key;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor(task -> {
        Thread thread = new Thread(task, "algorithm-first");
        thread.setDaemon(true);
        return thread;
    });
    private volatile boolean done;

    @Autowired
    FirstSolutions(AlgorithmStudy study, @Value("${app.algorithm.problem-db:}") String key) throws IOException {
        this(study, key, resource());
    }

    FirstSolutions(AlgorithmStudy study, String key, byte[] file) {
        this.study = study;
        this.key = key;
        this.file = file;
    }

    private static byte[] resource() throws IOException {
        try (InputStream in = FirstSolutions.class.getResourceAsStream("/algorithm/first-solutions.bin")) {
            return in == null ? new byte[0] : in.readAllBytes();
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    void start() {
        if (!study.webOnly()) {
            Map<String, Integer> starts = read(Bundle::starts, Map.of());
            if (!starts.isEmpty()) study.starts(starts);
            done = true;
        } else if (key.isBlank() || file.length == 0) done = true;
        else worker.scheduleWithFixedDelay(this::fill, 5, 10, TimeUnit.SECONDS);
    }

    @PreDestroy
    void stop() { worker.shutdownNow(); }

    /** 다 채웠거나 채울 것이 없는지. 풀이 저장소는 이 뒤에 가져와야 같은 칸을 먼저 차지하지 않는다 */
    boolean done() { return done; }

    void fill() {
        // 문제 목록이 있어야 풀이를 넣을 수 있다
        if (done || !study.ready()) return;
        try {
            Bundle bundle = open();
            int added = study.importAll(bundle.rows());
            if (bundle.starts() != null) study.starts(bundle.starts());
            if (added > 0) log.info("예전 풀이 {}개를 채웠습니다", added);
            done = true;
            worker.shutdown();
        } catch (IOException | GeneralSecurityException e) {
            log.warn("예전 풀이 파일을 열지 못했습니다: {}", e.getClass().getSimpleName());
            done = true;
            worker.shutdown();
        } catch (CookieException e) {
            // 파일이 잘못됐으면 다시 해도 같다. 그 밖에는 잠시 뒤 다시 한다
            log.warn("예전 풀이를 채우지 못했습니다: {}", e.getErrorCode());
            if (e.getErrorCode() != CookieErrorCode.INVALID_REQUEST) return;
            done = true;
            worker.shutdown();
        } catch (RuntimeException e) {
            log.warn("예전 풀이를 채우지 못했습니다. 잠시 뒤 다시 합니다: {}", e.getClass().getSimpleName());
        }
    }

    String sources() { return read(Bundle::sources, ""); }
    String solutionDb() { return read(Bundle::solutionDb, ""); }

    private <T> T read(Function<Bundle, T> field, T fallback) {
        if (key.isBlank() || file.length == 0) return fallback;
        try {
            return Objects.requireNonNullElse(field.apply(open()), fallback);
        } catch (IOException | GeneralSecurityException e) {
            return fallback;
        }
    }

    // 앞 12바이트는 IV, 나머지는 AES-GCM으로 잠근 gzip JSON
    private Bundle open() throws IOException, GeneralSecurityException {
        if (file.length <= IV) throw new IOException("파일이 짧습니다");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, secret(key), new GCMParameterSpec(TAG_BITS, file, 0, IV));
        try (InputStream in = new GZIPInputStream(new ByteArrayInputStream(cipher.doFinal(file, IV, file.length - IV)))) {
            return new ObjectMapper().readValue(in, Bundle.class);
        }
    }

    // 번호는 줄표가 있거나 없어도 같게 본다
    static SecretKeySpec secret(String key) throws GeneralSecurityException {
        String plain = "first-solutions:" + key.strip().toLowerCase(Locale.ROOT).replace("-", "");
        return new SecretKeySpec(MessageDigest.getInstance("SHA-256").digest(plain.getBytes(StandardCharsets.UTF_8)), "AES");
    }
}

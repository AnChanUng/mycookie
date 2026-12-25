package com.csstudy.backend.service.alert;

import com.csstudy.backend.service.GitHubIssueClient;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.regex.Pattern;

// 고위험 오류를 GitHub 이슈로 올린다. 같은 오류의 이슈가 열려 있으면 새로 만들지 않는다.
// 저장소가 공개이므로 오류 메시지는 싣지 않는다(사용자가 쓴 글이나 개인정보가 섞일 수 있다). 오류 이름, 코드 위치, 횟수만 적는다.
// 우리 코드에서 난 오류에만 AGENT_LABEL을 붙여 버그 수정 Agent(.github/workflows/bugfix-agent.yml)에 넘긴다.
// DB 연결 실패, 메모리 부족처럼 코드로 고칠 수 없는 치명 오류는 이슈만 만들고 사람에게 맡긴다
@Slf4j
@Component
public class ErrorIssueReporter {

    static final String ERROR_LABEL = "운영 오류";
    static final String AGENT_LABEL = "agent 수정";
    private static final Pattern NAME = Pattern.compile("[A-Za-z_$][\\w$]*");
    private static final Pattern APP_FRAME = Pattern.compile("([\\w$]+\\.[\\w$<>]+):\\d+");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.of("Asia/Seoul"));

    /** 같은 오류 묶음 하나 */
    record Problem(String exception, String frame, boolean fatal, int count, Instant last) {}

    private final GitHubIssueClient github;
    private final boolean enabled;
    private final boolean agent;
    private final int threshold;

    public ErrorIssueReporter(GitHubIssueClient github,
                              @Value("${app.alert.issue.enabled:false}") boolean enabled,
                              @Value("${app.alert.issue.agent:false}") boolean agent,
                              @Value("${app.alert.error-threshold:10}") int threshold) {
        this.github = github;
        this.enabled = enabled;
        this.agent = agent;
        this.threshold = threshold;
    }

    /**
     * 가장 많이 난 오류 하나를 이슈로 만든다. 그 오류의 이슈가 이미 열려 있으면 다음 오류를 본다. 실패해도 알림 흐름을 막지 않는다.
     * 다음 오류는 알림 기준 횟수를 넘은 것만 올린다. 치명 오류가 있으면 치명 오류만 본다(나머지는 그 장애 때문에 난 것일 수 있다)
     */
    void report(List<Problem> problems) {
        if (!enabled || !github.enabled()) return;
        List<Problem> sorted = problems.stream()
                .filter(p -> NAME.matcher(p.exception()).matches())   // 예외 없이 남긴 ERROR 로그는 위치를 알 수 없어 뺀다
                .sorted(Comparator.comparing(Problem::fatal).thenComparingInt(Problem::count).reversed())
                .toList();
        if (sorted.isEmpty()) return;
        Problem top = sorted.get(0);
        try {
            for (Problem p : sorted) {
                if (p != top && (top.fatal() ? !p.fatal() : p.count() < threshold)) return;
                if (create(p)) return;
            }
        } catch (Exception e) {
            log.warn("운영 오류 이슈를 만들지 못했습니다({})", e.getClass().getSimpleName());
        }
    }

    /** 이슈를 만들었으면 true, 같은 오류의 이슈가 이미 열려 있으면 false */
    private boolean create(Problem p) {
        var frame = APP_FRAME.matcher(p.frame());
        boolean ours = frame.matches();
        String place = ours ? frame.group(1) : null;   // 줄 번호는 배포마다 바뀌므로 같은 오류인지 볼 때 뺀다
        String marker = marker(p.exception() + "@" + place);
        if (github.hasOpen(ERROR_LABEL, marker)) return false;
        boolean fixable = ours && !p.fatal();
        List<String> labels = fixable && agent ? List.of("버그", ERROR_LABEL, AGENT_LABEL)
                : List.of(fixable ? "버그" : "인프라", ERROR_LABEL);
        github.create((fixable ? "[버그] " : "[장애] ") + p.exception() + (ours ? ": " + place : ""),
                body(p, ours, marker), labels);
        return true;
    }

    private static String body(Problem p, boolean ours, String marker) {
        return "운영 서버에서 감지한 오류입니다.\n\n| 항목 | 값 |\n|---|---|\n"
                + "| 오류 | `" + p.exception() + "` |\n"
                + "| 위치 | " + (ours ? "`" + p.frame() + "`" : "우리 코드 밖") + " |\n"
                + "| 최근 5분 횟수 | " + p.count() + " |\n"
                + "| 마지막 발생 | " + TIME.format(p.last()) + " |\n\n"
                + "오류 메시지에는 개인정보가 섞일 수 있어 싣지 않았습니다. 자세한 로그는 Grafana에서 확인합니다.\n\n"
                + marker;
    }

    static String marker(String key) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8));
            return "<!-- error-key:" + HexFormat.of().formatHex(hash, 0, 8) + " -->";
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}

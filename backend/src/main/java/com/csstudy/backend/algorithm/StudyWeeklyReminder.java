package com.csstudy.backend.algorithm;

import com.csstudy.backend.exception.CookieException;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
class StudyWeeklyReminder {
    private static final Pattern WEEK = Pattern.compile("^(?:week[\\s_-]*(\\d+)|(\\d+)\\s*주차)$", Pattern.CASE_INSENSITIVE);
    private static final int SECOND_SEMESTER_WEEK = 18;

    private final AlgorithmStudy study;
    private final StudyNotifier notifier;

    @Scheduled(cron = "0 0 9 * * TUE", zone = "Asia/Seoul")
    void send() {
        if (!notifier.configured()) return;
        AlgorithmStudy.Overview overview;
        try {
            overview = study.overview();
        } catch (CookieException unavailable) {
            notifier.weekly(0, List.of(), "스터디 현황을 지금 불러올 수 없어요.");
            return;
        }
        int latest = overview.problems().stream().flatMap(p -> p.weeks().stream())
                .mapToInt(StudyWeeklyReminder::weekNumber).filter(w -> w >= SECOND_SEMESTER_WEEK)
                .max().orElse(0);
        if (latest == 0) {
            notifier.weekly(0, List.of(), "아직 2학기 문제가 올라오지 않았어요.");
            return;
        }

        List<AlgorithmStudy.Problem> problems = overview.problems().stream()
                .filter(p -> p.weeks().stream().anyMatch(w -> weekNumber(w) == latest)).toList();
        List<StudyNotifier.WeeklyProgress> progress = overview.members().stream().map(name -> {
            Set<String> solved = problems.stream().filter(p -> p.solved().contains(name))
                    .map(AlgorithmStudy.Problem::id).collect(Collectors.toSet());
            return new StudyNotifier.WeeklyProgress(name, solved.size(), problems.size());
        }).toList();
        notifier.weekly(latest, progress, "");
    }

    private static int weekNumber(String text) {
        var match = WEEK.matcher(text.strip());
        if (!match.matches()) return 0;
        try {
            return Integer.parseInt(match.group(1) != null ? match.group(1) : match.group(2));
        } catch (NumberFormatException ignored) {
            return 0;
        }
    }
}

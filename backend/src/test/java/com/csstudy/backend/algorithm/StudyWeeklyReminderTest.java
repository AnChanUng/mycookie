package com.csstudy.backend.algorithm;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.mockito.Mockito.*;

class StudyWeeklyReminderTest {
    @Test
    void countsOnlyLatestSecondSemesterWeek() {
        AlgorithmStudy study = mock(AlgorithmStudy.class);
        StudyNotifier notifier = mock(StudyNotifier.class);
        when(notifier.configured()).thenReturn(true);
        when(study.overview()).thenReturn(new AlgorithmStudy.Overview(1, false, true, List.of("가", "나"),
                List.of(problem("one", List.of("17주차"), "나"),
                        problem("two", List.of("18주차"), "나"),
                        problem("three", List.of("Week 19", "19주차"), "가"),
                        problem("four", List.of("19주차"))), Map.of()));

        new StudyWeeklyReminder(study, notifier).send();

        verify(notifier).weekly(19, List.of(new StudyNotifier.WeeklyProgress("가", 1, 2),
                new StudyNotifier.WeeklyProgress("나", 0, 2)), "");
    }

    @Test
    void doesNotSendWithoutConfiguredChannel() {
        AlgorithmStudy study = mock(AlgorithmStudy.class);
        StudyNotifier notifier = mock(StudyNotifier.class);

        new StudyWeeklyReminder(study, notifier).send();

        verifyNoInteractions(study);
        verify(notifier, never()).weekly(anyInt(), anyList(), anyString());
    }

    private static AlgorithmStudy.Problem problem(String id, List<String> weeks, String... solved) {
        return new AlgorithmStudy.Problem(id, id, "", "", weeks, List.of(solved), List.of());
    }
}

package com.csstudy.backend.service;

import com.csstudy.backend.news.NewsHidden;
import com.csstudy.backend.service.NewsletterBasicQuestions.BasicQuestion;
import com.csstudy.backend.service.NewsletterConcepts.Concept;
import com.csstudy.backend.service.NewsletterDailySets.DailySet;
import com.csstudy.backend.service.NewsletterLetter.Reading;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
final class InterviewPlan {
    record Lesson(String file, String title, String ask, String answer, String summary,
                  List<Integer> sets, List<String> related, String modelAnswer) {
        String reply(BasicQuestion question) {
            return modelAnswer == null ? question.shortAnswer() : modelAnswer;
        }
    }

    final Map<String, Lesson> lessons;
    final Map<String, BasicQuestion> questions = new HashMap<>();
    final Map<Integer, DailySet> cases;
    final Map<String, Concept> concepts;
    private final List<Reading> archive;

    InterviewPlan(ObjectMapper json, NewsletterBasicQuestions bank, NewsletterDailySets sets,
                  NewsletterConcepts glossary, NewsHidden hidden) throws IOException {
        try (var in = new ClassPathResource("newsletter/interview-plan.json").getInputStream()) {
            var rows = json.readValue(in, new TypeReference<List<Lesson>>() {});
            lessons = rows.stream().collect(Collectors.toUnmodifiableMap(Lesson::file, Function.identity()));
        }
        var source = sets.source();
        cases = source.stream().collect(Collectors.toUnmodifiableMap(DailySet::day, Function.identity()));
        concepts = glossary.source().stream().collect(Collectors.toUnmodifiableMap(Concept::slug, Function.identity()));
        for (int i = 1; i <= bank.size(); i++) questions.put(bank.forDay(i).file(), bank.forDay(i));
        if (!lessons.keySet().equals(questions.keySet())) throw new IllegalStateException("학습 메일 질문과 편집 목록 불일치");
        for (Lesson row : lessons.values()) {
            if (!questions.keySet().containsAll(row.related()) || !cases.keySet().containsAll(row.sets()))
                throw new IllegalStateException("학습 메일 연결 누락 " + row.file());
        }
        archive = source.stream().map(DailySet::blog)
                .filter(b -> b != null && b.published() != null && !b.published().isBlank() && !hidden.hidesCompany(b.company()) && !hidden.hides(null, b.company(), b.url()))
                .map(Reading::of).toList();
    }

    List<Reading> supplement(int day, List<Reading> recent) {
        var picks = new ArrayList<>(recent);
        for (int i = 0; i < archive.size() && picks.size() < 2; i++) {
            var item = archive.get(Math.floorMod((day - 1) * 2 + i, archive.size()));
            if (picks.stream().noneMatch(p -> p.url().equals(item.url()))) picks.add(item.unrelated());
        }
        return picks;
    }
}

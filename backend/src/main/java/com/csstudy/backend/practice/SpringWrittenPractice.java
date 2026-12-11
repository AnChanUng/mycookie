package com.csstudy.backend.practice;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/practice/spring-written")
class SpringWrittenPractice {
    record Criterion(String label, String example, List<Pattern> terms, Pattern reject,
                     List<List<Pattern>> alternatives) {
        boolean supports(String text) {
            if (reject.matcher(text).find()) return false;
            return matches(terms, text) || alternatives != null && alternatives.stream().anyMatch(group -> matches(group, text));
        }

        private static boolean matches(List<Pattern> required, String text) {
            return !required.isEmpty() && required.stream().allMatch(term -> term.matcher(text).find());
        }
    }
    record Question(String id, String title, String prompt, String source, String url, List<Criterion> criteria) {}
    record Overview(String id, String title, String prompt, String source, String url) {}
    record Answer(@NotBlank @Size(max=2000) String answer) {}
    record Item(String criterion, String evidence) {}
    record Grade(int score, List<Item> items) {}
    record Passage(String text, double[] vector) {}
    private final List<Question> bank;

    SpringWrittenPractice(ObjectMapper mapper) throws IOException {
        try (var in = new ClassPathResource("spring-written/questions.json").getInputStream()) {
            bank = mapper.readValue(in, new TypeReference<List<Question>>() {});
        }
    }

    @GetMapping
    List<Overview> questions() {
        return bank.stream().map(q -> new Overview(q.id, q.title, q.prompt, q.source, q.url)).toList();
    }

    // Unit-normalized character bigrams, shared by the in-memory and pgvector experiments.
    static double[] vector(String text) {
        String compact = text.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", "");
        double[] result = new double[256];
        for (int i = 1; i < compact.length(); i++) {
            result[(31 * compact.charAt(i - 1) + compact.charAt(i)) % result.length]++;
        }
        double norm = Math.sqrt(Arrays.stream(result).map(x -> x * x).sum());
        if (norm > 0) Arrays.setAll(result, i -> result[i] / norm);
        return result;
    }

    static double similarity(double[] a, double[] b) {
        double score = 0;
        for (int i = 0; i < a.length; i++) score += a[i] * b[i];
        return score;
    }

    private static boolean isTermList(String passage) {
        String[] fragments = passage.split("[,，]");
        return fragments.length >= 3 && Arrays.stream(fragments)
            .allMatch(fragment -> fragment.strip().split("\\s+").length <= 2)
            && !passage.matches(".*(다|요|함|음|니다)$");
    }

    @PostMapping("/{id}/grade")
    Grade grade(@PathVariable String id, @Valid @RequestBody Answer submission) {
        Question q = bank.stream().filter(entry -> entry.id.equals(id)).findFirst()
            .orElseThrow(() -> new CookieException(CookieErrorCode.SPRING_WRITTEN_QUESTION_NOT_FOUND));
        List<Passage> passages = Arrays.stream(submission.answer.split("[.!?。\\n;]+"))
            .map(String::strip).filter(s -> !s.isEmpty()).map(s -> new Passage(s, vector(s))).toList();
        // Each rubric searches the answer for evidence. Keep the closest eligible passage.
        List<Item> items = q.criteria.stream().map(c -> {
            double[] target = vector(c.example);
            String evidence = passages.stream().filter(p -> {
                String text = p.text.toLowerCase(Locale.ROOT);
                return !isTermList(text) && c.supports(text);
            }).max(Comparator.comparingDouble(p -> similarity(target, p.vector)))
              .map(Passage::text).orElse(null);
            return new Item(c.label, evidence);
        }).toList();
        return new Grade((int) items.stream().filter(i -> i.evidence != null).count(), items);
    }
}

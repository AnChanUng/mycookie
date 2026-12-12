package com.csstudy.backend.practice;

import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.util.ArrayList;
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
                     List<List<Pattern>> alternatives, Pattern contradiction) {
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

    private static final Pattern SENTENCE = Pattern.compile("[^!?。\\n;.]++(?:\\.(?=[a-zA-Z])[^!?。\\n;.]++)*");
    private static final Pattern DENIAL = Pattern.compile(
        "(?:틀렸|틀리|오해|사실이 아니|잘못됐|잘못된 설명|거짓|동의하지 않|불가능한 방법|(?:방법|것)은 불가능)");
    private static final Pattern RETRACTION = Pattern.compile(
        "^(?:(?:방금|앞|이전|위).{0,15})?(?:취소|철회|정정)");
    private static final Pattern CONTINUATION = Pattern.compile(
        "^(?:이때|그때|이 방법|그 결과|그 객체|이 필드|그 값|그러면|그러므로|받는 대상|이것|이 과정|빠뜨리면|빠지면)");

    private static List<Passage> passages(String answer) {
        var result = new ArrayList<Passage>();
        var matcher = SENTENCE.matcher(answer);
        int previousStart = -1;
        int previousSize = 0;
        while (matcher.find()) {
            String text = matcher.group().strip();
            if (text.isEmpty()) continue;
            if (RETRACTION.matcher(text).find() && !result.isEmpty()) {
                result.subList(previousSize, result.size()).clear();
                previousStart = -1;
            }
            previousSize = result.size();
            if (previousStart >= 0 && CONTINUATION.matcher(text).find()) {
                String joined = answer.substring(previousStart, matcher.end()).strip();
                result.add(new Passage(joined, vector(joined)));
            }
            result.add(new Passage(text, vector(text)));
            previousStart = matcher.start();
        }
        return result;
    }

    @PostMapping("/{id}/grade")
    Grade grade(@PathVariable String id, @Valid @RequestBody Answer submission) {
        Question q = bank.stream().filter(entry -> entry.id.equals(id)).findFirst()
            .orElseThrow(() -> new CookieException(CookieErrorCode.SPRING_WRITTEN_QUESTION_NOT_FOUND));
        List<Passage> passages = passages(submission.answer);
        // Each rubric searches the answer for evidence. Keep the closest eligible passage.
        List<Item> items = q.criteria.stream().map(c -> {
            boolean conflict = passages.stream().anyMatch(p -> {
                String text = p.text.toLowerCase(Locale.ROOT);
                return c.contradiction.matcher(text).find()
                    || (c.supports(text) && DENIAL.matcher(text).find());
            });
            if (conflict) return new Item(c.label, null);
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

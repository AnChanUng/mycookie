package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.*;
import java.util.*;
import java.util.function.UnaryOperator;
import org.apache.lucene.analysis.ko.KoreanAnalyzer;
import org.apache.lucene.analysis.tokenattributes.CharTermAttribute;
import static com.csstudy.backend.practice.SpringWrittenGrader.*;

public class MorphBenchmark {
    record Sample(Question question, String answer, String expected) {}

    static String nori(KoreanAnalyzer analyzer, String text) {
        String spaced = KoreanAnswerNormalizer.spacing(text);
        var expanded = new StringBuilder(spaced);
        try (var stream = analyzer.tokenStream("answer", spaced)) {
            var term = stream.addAttribute(CharTermAttribute.class);
            stream.reset();
            while (stream.incrementToken()) {
                if (term.length() >= 2 && !spaced.contains(term.toString())) expanded.append(' ').append(term);
            }
            stream.end();
            return expanded.toString();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public static void main(String[] args) throws Exception {
        var mapper = new ObjectMapper();
        var bank = new HashMap<String, Question>();
        var path = Path.of("src/main/resources/spring-written");
        try (var questions = Files.newInputStream(path.resolve("questions.json"));
             var synonyms = Files.newInputStream(path.resolve("synonyms.json"))) {
            SpringWrittenRubrics.load(mapper, questions, synonyms).forEach(q -> bank.put(q.id(), q));
        }
        var samples = new ArrayList<Sample>();
        for (String set : List.of("development", "independent", "morph")) {
            var file = Path.of("src/test/resources/spring-written-" + set + ".json");
            for (var row : mapper.readTree(file.toFile())) {
                samples.add(new Sample(bank.get(row.get(0).asText()), row.get(3).asText(), row.get(2).asText().replace("0","")));
            }
        }
        try (var analyzer = args[0].equals("nori") ? new KoreanAnalyzer() : null) {
            UnaryOperator<String> transform = switch (args[0]) {
                case "nori" -> text -> nori(analyzer, text);
                case "local" -> KoreanAnswerNormalizer::normalize;
                case "base" -> UnaryOperator.identity();
                default -> throw new IllegalArgumentException();
            };
            var times = new long[samples.size() * 5];
            var rows = new ArrayList<String>();
            for (int round = -3; round < 5; round++) {
                int index = 0;
                for (var s : samples) {
                    long start = System.nanoTime();
                    var grade = grade(s.question, s.answer, transform);
                    if (round >= 0) times[round * samples.size() + index] = System.nanoTime() - start;
                    if (round == 0) {
                        String actual = "";
                        for (int i = 0; i < 5; i++) {
                            var quote = grade.items().get(i).evidence();
                            if (quote != null) {
                                if (!s.answer.contains(quote)) throw new AssertionError();
                                actual += i + 1;
                            }
                        }
                        rows.add(s.expected + "/" + actual);
                    }
                    index++;
                }
            }
            Arrays.sort(times);
            System.gc();
            var runtime = Runtime.getRuntime();
            System.out.println(args[0] + " p95_us=" + times[(int)(times.length * .95)-1]/1000
                + " heapKiB=" + (runtime.totalMemory()-runtime.freeMemory())/1024);
            Files.write(Path.of("build/morph/" + args[0] + ".txt"), rows);
        }
    }
}

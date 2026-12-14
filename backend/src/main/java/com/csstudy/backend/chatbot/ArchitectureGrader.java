package com.csstudy.backend.chatbot;


import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import static org.springframework.http.HttpStatus.*;

@Service
class ArchitectureGrader {
    record Question(String id, int version, String title, String scenario, List<String> answerFields, List<String> criteria,
                    List<String> followUpQuestions) {}
    record Item(int number, boolean met, String quote) {}
    record Result(List<Item> items, int score, int outOf) {}

    final List<Question> questions;
    private final JsonNode notes, contract;
    private final GeminiClient gemini;

    ArchitectureGrader(ObjectMapper mapper, GeminiClient gemini) throws IOException {
        this.gemini = gemini;
        questions = List.of(mapper.treeToValue(resource(mapper, "questions.json"), Question[].class));
        notes = resource(mapper, "grading-notes.json");
        contract = resource(mapper, "contract.json");
    }

    private static JsonNode resource(ObjectMapper mapper, String name) throws IOException {
        try (var stream = new ClassPathResource("architecture-grading/" + name).getInputStream()) {
            return mapper.readTree(stream);
        }
    }

    Question find(String id) {
        return questions.stream().filter(q -> q.id().equals(id)).findFirst()
                .orElseThrow(() -> new CookieException(CookieErrorCode.NOT_FOUND, "문항을 찾을 수 없어요."));
    }

    void requireConfigured() {
        if (!gemini.configured()) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE, "현재 AI 채점을 사용할 수 없어요.");
    }

    Result grade(Question question, String answer) throws Exception {
        var criteria = new ArrayList<Map<String,Object>>();
        for (int i = 0; i < question.criteria().size(); i++) {
            criteria.add(Map.of("number", i + 1, "criterion", question.criteria().get(i),
                    "interpretation", notes.required(question.id()).required(i).asText()));
        }
        var input = Map.of("scenario", question.scenario(), "criteria", criteria, "examples", List.of(), "studentAnswer", answer);
        JsonNode reply = gemini.gradeDesign(contract.required("instructions").asText(), input, contract.required("schema"));
        if (reply == null || !reply.isArray() || reply.size() != criteria.size()) throw new IOException("invalid grade length");
        var items = new ArrayList<Item>();
        int score = 0;
        for (JsonNode item : reply) {
            int number = items.size() + 1;
            boolean met = item.path("met").asBoolean();
            String quote = item.path("quote").textValue();
            if (!item.path("number").isIntegralNumber() || item.path("number").asLong() != number ||
                    !item.path("met").isBoolean() || quote == null ||
                    (met ? quote.isBlank() || !answer.contains(quote) : !quote.isEmpty())) {
                throw new IOException("invalid grade evidence");
            }
            items.add(new Item(number, met, quote));
            if (met) score++;
        }
        return new Result(items, score, items.size());
    }
}

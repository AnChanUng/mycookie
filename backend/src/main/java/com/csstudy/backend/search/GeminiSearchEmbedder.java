package com.csstudy.backend.search;

import com.csstudy.backend.gemini.GeminiHttp;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

// Gemini 임베딩으로 검색어와 글을 768차원 벡터로 바꾼다(쿠키 도우미와 같은 모델, CHATBOT_EMBED_MODEL).
// 글은 RETRIEVAL_DOCUMENT, 검색어는 RETRIEVAL_QUERY로 보내고, 여러 글은 batchEmbedContents로 한 번에 보낸다.
// 768차원은 잘라 낸 벡터라 길이가 1이 아니므로 여기서 길이 1로 맞춘다(코사인 거리 계산을 위해)
@Component
public class GeminiSearchEmbedder implements SearchEmbedder {

    private final GeminiHttp http;
    private final String key;
    private final String model;

    public GeminiSearchEmbedder(ObjectMapper json, @Value("${gemini.api-key:}") String key,
                                @Value("${CHATBOT_EMBED_MODEL:gemini-embedding-001}") String model) {
        this.http = new GeminiHttp(json, Duration.ofSeconds(4));
        this.key = key;
        this.model = model;
    }

    @Override
    public boolean available() {
        return !key.isBlank();
    }

    @Override
    public float[] embedQuery(String text) throws Exception {
        JsonNode values = call("embedContent", request(text, "RETRIEVAL_QUERY"), Duration.ofSeconds(3))
                .path("embedding").path("values");
        return normalize(values);
    }

    @Override
    public List<float[]> embedDocuments(List<String> texts) throws Exception {
        List<Object> requests = new ArrayList<>();
        for (String t : texts) requests.add(request(t, "RETRIEVAL_DOCUMENT"));
        JsonNode list = call("batchEmbedContents", Map.of("requests", requests), Duration.ofSeconds(30)).path("embeddings");
        if (list.size() != texts.size()) throw new IllegalStateException("임베딩 수가 맞지 않음: " + list.size());
        List<float[]> out = new ArrayList<>();
        for (JsonNode e : list) out.add(normalize(e.path("values")));
        return out;
    }

    private Map<String, Object> request(String text, String task) {
        return Map.of("model", "models/" + model, "content", Map.of("parts", List.of(Map.of("text", text))),
                "taskType", task, "outputDimensionality", DIMENSIONS);
    }

    private JsonNode call(String action, Object body, Duration timeout) throws Exception {
        try {
            return http.post(GeminiHttp.endpoint(model, action), key, body, timeout);
        } catch (GeminiHttp.StatusException e) {
            throw new IllegalStateException("Gemini 임베딩 HTTP " + e.status());
        }
    }

    static float[] normalize(JsonNode values) {
        if (values.size() != DIMENSIONS) throw new IllegalStateException("임베딩 크기가 다름: " + values.size());
        float[] v = new float[DIMENSIONS];
        double norm = 0;
        for (int i = 0; i < DIMENSIONS; i++) {
            v[i] = (float) values.get(i).asDouble();
            norm += v[i] * v[i];
        }
        if (!(norm > 0)) throw new IllegalStateException("빈 임베딩");
        float len = (float) Math.sqrt(norm);
        for (int i = 0; i < DIMENSIONS; i++) v[i] /= len;
        return v;
    }
}

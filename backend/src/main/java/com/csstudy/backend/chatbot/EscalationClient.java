package com.csstudy.backend.chatbot;

import com.csstudy.backend.search.SearchService.StudyQuestion;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 상위 모델. 저가 모델의 답이 약할 때만 한 번 부른다.
 * OpenAI 호환 Chat Completions 규격으로 호출하므로 주소만 바꾸면 같은 규격의 다른 서비스도 쓸 수 있다.
 * 키가 비어 있으면 꺼진다. 모델 이름을 비우면 DEFAULT_MODEL을 쓴다.
 */
@Component
public class EscalationClient {
    static final String DEFAULT_MODEL = "gpt-6-astra";
    private static final String JSON_ONLY = """
        응답은 JSON 객체 하나로만 쓰세요. 키는 intent와 answer 두 개입니다.
        intent는 SITE, CS, OUT_OF_SCOPE, CLARIFY 중 하나이고 answer는 문자열입니다.
        """;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final ObjectMapper json;
    private final GeminiClient gemini;
    private final String baseUrl, key, model;

    public EscalationClient(ObjectMapper json, GeminiClient gemini,
            @Value("${CHATBOT_ESCALATION_BASE_URL:https://api.openai.com/v1}") String baseUrl,
            @Value("${CHATBOT_ESCALATION_API_KEY:}") String key,
            @Value("${CHATBOT_ESCALATION_MODEL:}") String model) {
        this.json = json; this.gemini = gemini;
        this.baseUrl = baseUrl.strip().replaceAll("/+$", ""); this.key = key.strip(); this.model = model.isBlank() ? DEFAULT_MODEL : model.strip();
    }

    boolean configured() { return !key.isEmpty() && !baseUrl.isEmpty(); }

    GeminiClient.Reply answer(String question, List<HybridIndex.Chunk> chunks, StudyQuestion study) throws Exception {
        var prompt = gemini.prompt(question, chunks, study);
        var body = Map.of("model", model,
            "messages", List.of(
                Map.of("role", "system", "content", prompt.instruction() + JSON_ONLY),
                Map.of("role", "user", "content", json.writeValueAsString(prompt.input()))),
            "response_format", Map.of("type", "json_object"));
        var req = HttpRequest.newBuilder(URI.create(baseUrl + "/chat/completions"))
            .timeout(Duration.ofSeconds(20)).header("Content-Type", "application/json")
            .header("Authorization", "Bearer " + key)
            .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
        var res = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() != 200) throw new IllegalStateException("Escalation HTTP " + res.statusCode());
        JsonNode content = json.readTree(res.body()).path("choices").path(0).path("message").path("content");
        return gemini.parseReply(content.asText(""));
    }
}

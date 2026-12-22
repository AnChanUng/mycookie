package com.csstudy.backend.gemini;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Gemini REST 호출의 공통 전송 부분. 주소, 키 헤더, 시간 제한, 상태 코드 확인만 맡는다.
 * 모델, 프롬프트, 시간 제한 값, 재시도, 사용자 문구는 부르는 쪽이 정한다.
 * 예외와 로그에 키, 요청 본문, 응답 본문을 남기지 않는다.
 */
public class GeminiHttp {
    private static final String MODELS = "https://generativelanguage.googleapis.com/v1beta/models/";

    /** 200이 아닌 응답. 응답 본문은 담지 않는다 */
    public static final class StatusException extends IllegalStateException {
        private final int status;

        public StatusException(int status) {
            super("Gemini HTTP " + status);
            this.status = status;
        }

        public int status() { return status; }
    }

    private final ObjectMapper json;
    private final HttpClient http;

    public GeminiHttp(ObjectMapper json, Duration connectTimeout) {
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(connectTimeout).build();
    }

    /** 예: endpoint("gemini-flash-lite-latest", "generateContent") */
    public static URI endpoint(String model, String action) {
        return URI.create(MODELS + model + ":" + action);
    }

    /**
     * JSON을 보내고 JSON을 받는다.
     *
     * @param timeout 연결부터 응답 본문을 다 받을 때까지의 제한. 넘으면 {@link HttpTimeoutException}
     * @throws StatusException 응답 상태가 200이 아닐 때
     */
    public JsonNode post(URI endpoint, String key, Object body, Duration timeout) throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(endpoint).timeout(timeout)
                .header("Content-Type", "application/json").header("x-goog-api-key", key)
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
        var response = send(request, timeout);
        if (response.statusCode() != 200) throw new StatusException(response.statusCode());
        return json.readTree(response.body());
    }

    // HttpRequest의 timeout은 응답 헤더까지만 잰다. 본문이 중간에 멈춰도 끝나도록 전체 시간을 한 번 더 막는다
    private HttpResponse<String> send(HttpRequest request, Duration timeout) throws IOException, InterruptedException {
        var pending = http.sendAsync(request, HttpResponse.BodyHandlers.ofString());
        try {
            return pending.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
        } catch (TimeoutException ex) {
            pending.cancel(true);
            throw new HttpTimeoutException("request timed out");
        } catch (InterruptedException ex) {
            pending.cancel(true);
            throw ex;
        } catch (ExecutionException ex) {
            if (ex.getCause() instanceof IOException io) throw io;
            throw new IOException(ex.getCause());
        }
    }
}

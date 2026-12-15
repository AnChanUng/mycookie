package com.csstudy.backend.config;

import java.time.Duration;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestTemplate;

@Configuration
public class RestTemplateConfig {

    // 바깥 서버가 응답하지 않아도 호출이 끝나게 시간 제한을 둔다.
    // 제보 처리는 잠금을 잡은 채 이슈 생성과 알림을 부르므로, 제한이 없으면 같은 잠금을 쓰는 제보와 Kafka 소비자가 멈춘다.
    // 결제 승인도 이 빈을 쓰므로 읽기 제한은 넉넉히 둔다.
    @Bean
    public RestTemplate restTemplate() {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(5).toMillis());
        factory.setReadTimeout((int) Duration.ofSeconds(30).toMillis());
        return new RestTemplate(factory);
    }
}

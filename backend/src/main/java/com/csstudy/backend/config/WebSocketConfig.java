package com.csstudy.backend.config;

import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.DirectSocketHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.HandshakeInterceptor;

import java.util.Map;

@Configuration
@EnableWebSocket
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketConfigurer {

    private final DirectSocketHandler direct;
    private final ClientAddress addresses;

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        // 주소를 바꾸면 frontend/nginx/default.conf.template의 웹소켓 위치도 함께 바꾼다
        registry.addHandler(direct, "/api/v1/direct/socket").setAllowedOriginPatterns(CorsConfig.ORIGINS.toArray(String[]::new))
                .addInterceptors(new HandshakeInterceptor() {
                    @Override
                    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler, Map<String, Object> attributes) {
                        if (request instanceof ServletServerHttpRequest servlet) attributes.put(DirectSocketHandler.IP, addresses.resolve(servlet.getServletRequest()));
                        return true;
                    }
                    @Override
                    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler, Exception error) { }
                });
    }
}

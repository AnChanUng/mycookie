package com.csstudy.backend.config;

import com.csstudy.backend.entity.OwnerDocument;
import com.csstudy.backend.repository.OwnerDocumentRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

// 화면 코드에 있던 소유자 전용 자료를 서버가 뜰 때 한 번 DB로 옮긴다(private-seed 폴더의 파일 하나가 문서 하나).
// 이미 DB에 있는 문서는 건드리지 않는다. 운영 DB까지 옮긴 것을 확인하면 이 클래스와 private-seed 폴더를 함께 지운다
@Slf4j
@Component
@RequiredArgsConstructor
public class PrivateSeedLoader {

    private final OwnerDocumentRepository docs;
    private final ObjectMapper json;

    @Value("${app.private-seed.enabled:true}")
    private boolean enabled;

    @EventListener(ApplicationReadyEvent.class)
    public void load() {
        if (!enabled) return;
        try {
            for (Resource file : new PathMatchingResourcePatternResolver().getResources("classpath:private-seed/*.json")) {
                String name = file.getFilename();
                if (name == null) continue;
                String key = name.substring(0, name.length() - ".json".length());
                try {
                    if (docs.existsById(key)) continue;
                    // 다시 읽어 한 줄로 저장한다(깨진 파일이면 여기서 걸러진다)
                    String text = json.readTree(file.getContentAsString(StandardCharsets.UTF_8)).toString();
                    docs.save(OwnerDocument.builder().key(key).json(text).updatedAt(Instant.now()).build());
                    log.info("소유자 전용 자료를 DB로 옮겼어요: {} ({}자)", key, text.length());
                } catch (Exception e) {
                    // 한 문서가 실패해도 서버는 뜨고 나머지는 옮긴다
                    log.warn("소유자 전용 자료를 옮기지 못했어요: {} ({})", key, e.getClass().getSimpleName());
                }
            }
        } catch (Exception e) {
            log.warn("소유자 전용 자료 폴더를 읽지 못했어요 ({})", e.getClass().getSimpleName());
        }
    }
}

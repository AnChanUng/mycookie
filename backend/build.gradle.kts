plugins {
    java
    id("org.springframework.boot") version "3.5.16"
    id("io.spring.dependency-management") version "1.1.7"
}

group = "com.csstudy"
version = "0.0.1-SNAPSHOT"

java {
    // Gradle을 어떤 JDK로 실행해도 컴파일과 테스트는 운영과 같은 Java 17로 한다. 17이 없으면 Gradle이 내려받는다(settings.gradle.kts)
    toolchain { languageVersion = JavaLanguageVersion.of(17) }
}

// 17에 없는 API(가상 스레드 등)를 쓰면 여기서 막는다
tasks.withType<JavaCompile> { options.release.set(17) }

configurations {
    compileOnly {
        extendsFrom(configurations.annotationProcessor.get())
    }
}

repositories {
    mavenCentral()
}

// Spring AI 1.1.x는 Spring Boot 3.5 계열을 기준으로 한다
extra["springAiVersion"] = "1.1.8"

dependencyManagement {
    imports {
        mavenBom("org.springframework.ai:spring-ai-bom:${property("springAiVersion")}")
    }
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    // 1:1 채팅의 실시간 연결
    implementation("org.springframework.boot:spring-boot-starter-websocket")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-cache")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    // API 문서(Swagger UI). 운영에서는 /api/docs 로 열리고 아이디 · 비밀번호(SWAGGER_USER · SWAGGER_PASSWORD)로 막는다
    implementation("org.springdoc:springdoc-openapi-starter-webmvc-ui:2.8.17")
    // HikariCP 커넥션 풀 지표(active · idle · pending · 획득 시간)를 Micrometer로 본다
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    // 같은 지표를 Prometheus 형식으로 내보낸다. 홈서버에서만 별도 관리 포트로 연다(docs/monitoring.md "커넥션 풀")
    runtimeOnly("io.micrometer:micrometer-registry-prometheus")
    implementation("org.springframework.security:spring-security-crypto")
    // 비밀번호 재설정 · 이메일 인증 메일. 온프레미스 SMTP 서버를 그대로 쓴다
    implementation("org.springframework.boot:spring-boot-starter-mail")
    // 홈서버: 접속자 수, 요청 제한 같은 짧게 사는 상태는 Redis에, 제보 처리 같은 비동기 작업은 Kafka 이벤트로
    // (REDIS_ENABLED, KAFKA_ENABLED가 꺼져 있으면 지금처럼 메모리와 바로 처리로 동작한다)
    implementation("org.springframework.boot:spring-boot-starter-data-redis")
    implementation("org.springframework.kafka:spring-kafka")

    // RAG 학습 도우미: ChromaDB 벡터 저장소, OpenAI 호환 임베딩(로컬 TEI의 bge-m3), Gemini 답변 생성, RAG 어드바이저
    implementation("org.springframework.ai:spring-ai-starter-vector-store-chroma")
    implementation("org.springframework.ai:spring-ai-starter-model-openai")
    implementation("org.springframework.ai:spring-ai-starter-model-google-genai")
    implementation("org.springframework.ai:spring-ai-rag")

    runtimeOnly("org.postgresql:postgresql")

    compileOnly("org.projectlombok:lombok")
    annotationProcessor("org.projectlombok:lombok")

    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testRuntimeOnly("com.h2database:h2")
    // 동시성 검증은 운영과 같은 PostgreSQL에서 한다. Docker가 없으면 해당 테스트는 건너뛴다
    testImplementation("org.testcontainers:junit-jupiter")
    testImplementation("org.testcontainers:postgresql")
    testImplementation("org.testcontainers:kafka")
    // 쿠키 도우미 재정렬(cross-encoder) 모델 비교 실험. RERANK_MODELS가 있을 때만 돈다(docs/ai-chatbot-eval.md "재정렬")
    testImplementation("com.microsoft.onnxruntime:onnxruntime:1.32.0")
    testImplementation("ai.djl.huggingface:tokenizers:0.40.0")
}

tasks.withType<Test> {
    useJUnitPlatform()
    // Spring 서술형 회귀 보고서도 테스트 출력으로 두어 빌드 캐시에서 복원될 때 함께 돌아오게 한다(CI가 이 파일을 확인한다)
    outputs.dir(layout.buildDirectory.dir("reports/spring-written"))
    // 전체 통합 테스트의 Spring 컨텍스트와 검색 인덱스를 담을 테스트 JVM 메모리.
    // 운영 앱이나 Gradle 데몬의 메모리 설정에는 영향을 주지 않는다.
    // 홈서버에서 평가만 돌릴 때는 -PtestHeap=512m처럼 줄인다
    maxHeapSize = providers.gradleProperty("testHeap").getOrElse("1g")
}

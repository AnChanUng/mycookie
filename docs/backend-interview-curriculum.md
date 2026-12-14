# 백엔드 기본 면접 문제 출제 기준

## 범위 및 구성

소유자 전용 면접 준비의 **기술 전체 탭**만 재구성한다. 별도 공통 면접 문제집, 기출 자료, 개인 이력서·기업 면접 원본은 바꾸지 않는다.

- 대표 질문 하나로 핵심 개념과 동작을 설명(Depth 1), 이어 선택 이유와 trade-off(Depth 2), 실무 한계 및 검증(Depth 3)을 연습한다.
- 백엔드 16개 카테고리(76개 주제·204문답)는 핵심 개념과 필요한 꼬리질문을 둔다. POJO·PSA·DNS처럼 정의 자체가 독립적인 개념은 Depth 1만 두고 불필요한 심화 문항을 강제로 만들지 않는다. AI / LLM 기본기는 Depth 1 개념 질문 16개만 둔다. 전체 17개 카테고리·92개 주제·220문답이며, 신입/주니어가 30~60초에 구두로 답하도록 첫 문장에서 정의나 핵심 결론을 강조하고 구체적인 원리·예시를 이어 설명한다.
- AI / LLM은 모델 개념부터 학습, 검색, 도구 활용, 평가 및 안전까지 묶어서 학습한다. 파인튜닝과 LoRA, 토큰과 컨텍스트, 에이전트와 도구 호출처럼 밀접한 질문은 하나로 통합하며, 개인 프로젝트에 적용한 RAG 경험 질문이나 별도 AI 객관식 학습 문제집과는 구분한다.
- 기존 65개 주제·88문답·6개 분류에서 42개 주제 ID를 유지, 23개 대표 질문을 통합/제외, 누락된 핵심 주제 16개 추가. 유지한 주제는 카테고리가 바뀌어도 동일 문항 ID를 사용해 학습 기록이 이어진다. 제외한 주제는 별도 문제로 완료 처리하지 않는다. 과거 기록을 다른 질문에 자동 승계하지 않는다.
- 동일한 기술 용어가 등장해도 개념이 다르면 남긴다. 예를 들어 HTTP 메서드의 멱등성(프로토콜 의미)과 결제의 중복 방지(업무 효과 검증), Kafka 로그 소비와 DB/브로커 이중 쓰기(outbox), JVM 메모리와 OS 가상 메모리는 학습 목적이 다르다.
- 기존 대표 질문 ID를 유지하며 개인 삭제·수정 기록은 그대로 반영한다. 재구성 과정에서 별도 개념으로 분리한 새 질문에는 새 ID를 사용한다. 문답의 원본은 공통 데이터에, 편집한 개인 문답은 기존 OWNER 전용 편집 문서에 저장한다. 개인 문서 원본의 내용을 Git에 두지 않는다. 모든 카테고리에서 개인 질문의 추가·수정·삭제 및 대표/꼬리질문별 학습 완료, 완료 숨기기를 지원한다. 원본 문답의 삭제는 소유자 전용 덮어쓰기에 기록해 공통 데이터에는 영향을 주지 않는다.

## 기존 질문의 통합·제외 검토

| 기존 대표 질문(23개) | 처리 |
| --- | --- |
| TCP 연결/종료 | TCP와 UDP의 Depth 2 |
| GET/POST | REST와 HTTP API의 Depth 1/2 |
| OSI 7/TCP-IP 4계층 이름 암기 | 단순 순서 암기 대신 OSI 모델의 역할과 대표 프로토콜을 독립 Depth 1로 설명 |
| 컨텍스트 스위칭 | 프로세스와 스레드 Depth 1/3 |
| Thread-safe 설계 | Java 동시성 및 IoC 빈 상태 |
| 교착/기아 | 동기화와 교착상태 Depth 2/3 |
| ACID, 트랜잭션 격리 수준(2개) | 트랜잭션과 격리 수준 Depth 1/2 |
| 단방향 해시 | 암호화·해시·비밀 관리 Depth 1/2 |
| XSS, CSRF(2개) | 웹 보안 취약점 Depth 1/2/3(SQL Injection과 함께) |
| 인터페이스/추상 클래스 | 객체지향과 다형성 Depth 2 |
| static 정의, 원시/참조 타입(2개) | 단독 문법 암기형에서는 제외(별도 Java 학습에서 다룸) |
| 객체 동일성/동등성 | HashMap과 객체 비교 Depth 2 |
| String/StringBuilder/StringBuffer | 불변 객체와 문자열 Depth 1 |
| Bean Scope, 싱글톤 컨트롤러, 생성자 주입(3개) | IoC·DI·Bean의 개별 Depth 1과 관련된 꼬리질문으로 구분 |
| Filter/Interceptor | Spring MVC 요청 흐름 Depth 2 |
| JPA 사용 이유 | JPA와 영속성 컨텍스트 Depth 1 |
| 개인 AWS 구축 경험을 전제한 문항 | 공통 기본기에서 제외(개인 경험 문제와 구분) |
| 리버스 프록시 | 로드밸런서와 리버스 프록시 Depth 1/2 |

별도 참고용 면접 노트에는 손대지 않는다. 기존 면접 노트에서 내용 가져오는 import를 제거하고, 이 문제 묶음의 새 문답을 직접 작성한다.

## 참고 자료와 기술 근거

기존 참고 저장소 [gyoogle/tech-interview-for-developer](https://github.com/gyoogle/tech-interview-for-developer) 및 [ksundong/backend-interview-question](https://github.com/ksundong/backend-interview-question)의 목차와 주제 범위를 비교했다. 후자는 CC BY-NC-SA이므로 질문·답변을 가져오지 않고 공통 기술의 빈 영역만 점검했다. 이전 ID 중 일부는 학습 기록 보존을 위해 그대로 사용한다. gyoogle의 MIT 라이선스 자료 중 프로세스와 스레드, 스택의 검증된 설명 일부를 사용했다([라이선스 원문](third-party/gyoogle-LICENSE.txt)). 나머지는 아래 공식 자료/명세를 근거로 직접 작성했으며, 실무에서 여러 선택지가 가능한 경우 운영상의 판단 및 검증 방법으로 제안한다.

| 주제 | 공식 자료(버전·절)와 확인 내용 |
| --- | --- |
| Spring 기본 개념 | Spring Framework 6.2.0 [Overview](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/overview.adoc), [IoC and Beans](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/core/beans/introduction.adoc), [Bean Scopes](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/core/beans/factory-scopes.adoc), [AOP](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/core/aop.adoc), [Transaction Abstraction](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/data-access/transaction/strategies.adoc) — IoC, DI, AOP, POJO, PSA, Bean 개념을 독립적으로 설명. |
| JVM, GC | [JVMS 17 §2.5 Runtime Data Areas](https://docs.oracle.com/javase/specs/jvms/se17/html/jvms-2.html#jvms-2.5), [§5 Loading, Linking, Initializing](https://docs.oracle.com/javase/specs/jvms/se17/html/jvms-5.html), [HotSpot GC Tuning 17](https://docs.oracle.com/en/java/javase/17/gctuning/) — 런타임 영역, 클래스 수명주기 및 세대별 수집은 JVM 명세와 구현을 구분 |
| HashMap, 리스트/큐/힙 | [Java 17 HashMap](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/HashMap.html), [java.util API](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/package-summary.html), [PriorityQueue](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/PriorityQueue.html) — 자료구조 선택, 연산 특성, 해시·동등성 계약 |
| Java 언어/동시성 | [JLS 17 §4, §8, §9, §11, §14.20.3, §17](https://docs.oracle.com/javase/specs/jls/se17/html/index.html), [java.util.concurrent Java 17](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/package-summary.html), [String Java 17](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/String.html) — 타입 소거·오버라이딩·예외·try-with-resources·메모리 모델과 불변성 |
| IoC/DI, AOP | Spring Framework 6.2.0 공식 저장소 [DI](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/core/beans/dependencies/factory-collaborators.adoc), [Proxying Mechanisms](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/core/aop/proxying.adoc) — 생성자 주입, 프록시와 내부 호출 제약 |
| Spring 트랜잭션 | Spring Framework 6.2.0 공식 저장소 [Rollback](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/data-access/transaction/declarative/rolling-back.adoc), [Propagation](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/data-access/transaction/declarative/tx-propagation.adoc) — 기본 롤백 규칙, 물리/논리 트랜잭션, REQUIRES_NEW의 연결 점유 |
| MVC, Boot | Spring Framework 6.2.0 [DispatcherServlet](https://github.com/spring-projects/spring-framework/blob/5024bb72279188f1d0dcfe19e8abdd4bdb9887c8/framework-docs/modules/ROOT/pages/web/webmvc/mvc-servlet.adoc), Spring Boot 3.5 [Auto-configuration](https://docs.spring.io/spring-boot/3.5/reference/using/auto-configuration.html), [Externalized Configuration](https://docs.spring.io/spring-boot/3.5/reference/features/external-config.html) — 요청 처리, 조건부 설정과 설정 외부화 |
| JPA | [Jakarta Persistence 3.1 §3.2, §3.7, §4.4.5.3, §4.10](https://jakarta.ee/specifications/persistence/3.1/jakarta-persistence-spec-3.1) — 영속성, flush, 조회 계획, bulk 연산, 컬렉션 fetch join과 페이지 제한 |
| DB | PostgreSQL 17 [Indexes](https://www.postgresql.org/docs/17/indexes.html), [Multicolumn Indexes](https://www.postgresql.org/docs/17/indexes-multicolumn.html), [EXPLAIN](https://www.postgresql.org/docs/17/using-explain.html), [Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html), [Table Expressions](https://www.postgresql.org/docs/17/queries-table-expressions.html), [Isolation](https://www.postgresql.org/docs/17/transaction-iso.html), [Locks](https://www.postgresql.org/docs/17/explicit-locking.html), [Warm Standby](https://www.postgresql.org/docs/17/warm-standby.html) — 실행 계획, 조인, 정합성, 스냅샷·잠금·복제; DB별 구현 차이 명시 |
| 커넥션 풀 | [HikariCP Pool Sizing](https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing), [DataSource Java 17](https://docs.oracle.com/en/java/javase/17/docs/api/java.sql/javax/sql/DataSource.html) — 연결 재사용, 하위 DB 자원에 따른 동시성 제한 |
| 네트워크 | [RFC 1034 §4.3.4](https://www.rfc-editor.org/rfc/rfc1034), [RFC 9293 §3](https://www.rfc-editor.org/rfc/rfc9293.html), [RFC 768](https://www.rfc-editor.org/rfc/rfc768), [RFC 5681](https://www.rfc-editor.org/rfc/rfc5681), [HTTP/2 RFC 9113 §1](https://www.rfc-editor.org/rfc/rfc9113.html), [HTTP/3 RFC 9114 §1](https://www.rfc-editor.org/rfc/rfc9114.html), [TLS 1.3 RFC 8446 §2, §4](https://www.rfc-editor.org/rfc/rfc8446.html) — DNS 캐시, 전송·흐름/혼잡 제어, TLS 키와 인증 |
| Web API | [HTTP RFC 9110 §9.2, §9.3, §15](https://www.rfc-editor.org/rfc/rfc9110.html), [Fetch Standard CORS protocol](https://fetch.spec.whatwg.org/#http-cors-protocol), [HTML server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html), [RFC 6455](https://www.rfc-editor.org/rfc/rfc6455), [PostgreSQL 17 LIMIT/OFFSET](https://www.postgresql.org/docs/17/queries-limit.html) — HTTP 메서드와 오류, CORS, 연결 및 페이지네이션 |
| 인증/인가 | [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519), [OAuth 2.0 Security BCP RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html), [OIDC Core 1.0 §3](https://openid.net/specs/openid-connect-core-1_0.html), [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) — 토큰 검증, 로그인 상태, 자원 권한 |
| 웹 및 데이터 보안 | OWASP [Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html), [XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html), [CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), [Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) — 비밀번호 해시, 입력/출력 처리, 요청 검증, 비밀 수명주기 |
| OS | [Linux man-pages pthreads(7)](https://man7.org/linux/man-pages/man7/pthreads.7.html), [sem_overview(7)](https://man7.org/linux/man-pages/man7/sem_overview.7.html), [epoll(7)](https://man7.org/linux/man-pages/man7/epoll.7.html), [Kernel memory management concepts](https://docs.kernel.org/admin-guide/mm/concepts.html) — 프로세스 내 공유/스레드별 상태, 동기화, I/O, 가상 메모리 |
| Redis | [Key eviction](https://redis.io/docs/latest/develop/reference/eviction/), [Distributed Locks](https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/), [Redis FAQ](https://redis.io/docs/latest/develop/get-started/faq/) — 캐시 한도, 락 해제·임대 만료의 안전 조건과 fencing 고려 |
| Kafka / 이벤트 | [Kafka 4.0 Design](https://kafka.apache.org/40/design/design/), [Transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) — 로그, 오프셋, 전달 보장 범위와 이중 쓰기 |
| 인프라 | [Docker resource constraints](https://docs.docker.com/engine/containers/resource_constraints), [Volumes](https://docs.docker.com/engine/storage/volumes/), [Kubernetes Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/), [Probes](https://kubernetes.io/docs/concepts/workloads/pods/probes/), [GitHub Actions CI](https://docs.github.com/en/actions/automating-builds-and-tests/about-continuous-integration) — 컨테이너 격리·영속성, 선언적 배포와 준비 상태, CI 검증 |
| 설계/운영/테스트 | [Google SRE, Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/), [Addressing Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/), [Testing for Reliability](https://sre.google/sre-book/testing-reliability/), [PostgreSQL 17 Backup and Restore](https://www.postgresql.org/docs/17/backup.html), [AWS idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) — 지연·오류·포화·장애 전파, 재시도, 검증과 복원. 모듈 설계, 배포 전략, 테스트 비중, 복구 목표 선정은 운영 요구에 따른 판단 |
| 데이터 처리 | [Protocol Buffers proto3](https://protobuf.dev/programming-guides/proto3/), [Spring Batch chunk-oriented processing](https://docs.spring.io/spring-batch/reference/step/chunk-oriented-processing.html), [S3 multipart upload](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html) — 형식·호환성, 커밋 단위, 파트 재시도와 업로드 완료 |
| AI / LLM | [Google ML Glossary: Generative AI](https://developers.google.com/machine-learning/glossary/generative), [What is Machine Learning?](https://developers.google.com/machine-learning/intro-to-ml/what-is-ml), [Hugging Face Transformer](https://huggingface.co/learn/llm-course/chapter1/4), [Text Generation](https://huggingface.co/docs/transformers/main/en/main_classes/text_generation) — 모델·학습·추론·파인튜닝·프롬프트·토큰·샘플링·환각 |
| AI 검색·에이전트·운영 | [Google ML Glossary: Generative AI](https://developers.google.com/machine-learning/glossary/generative), [pgvector](https://github.com/pgvector/pgvector), [OpenAI Function Calling](https://platform.openai.com/docs/guides/function-calling), [Evaluation Best Practices](https://platform.openai.com/docs/guides/evaluation-best-practices), [Anthropic: Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents), [MCP Architecture](https://modelcontextprotocol.io/docs/learn/architecture), [OWASP LLM01:2025 Prompt Injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) — 임베딩·RAG·유사도 검색, 도구 실행 주체와 프로토콜, 평가 및 신뢰 경계 |

| 추가 주제 | [Microsoft ODBC 32/64비트 DSN](https://learn.microsoft.com/en-us/troubleshoot/sql/connect/odbc-tool-displays-32-bit-64-bit), [JDBC API](https://docs.oracle.com/javase/8/docs/technotes/guides/jdbc/), [AWS VPC](https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html), [S3 gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html), [Amazon ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/Welcome.html) — 실제 드라이버 비트 수, 접근 경로, 관리 범위. 그래프의 BFS/DFS, ODBC/JDBC, AWS 실행 환경, VPC 네 주제를 추가. |

개인 경험 자료는 별도의 소유자 전용 resume-deck 문서로 관리한다. 새 자료가 있으면 기존 포트폴리오 기술 개념을 추가하지 않아 공통 문답과 중복되지 않는다. 새 자료가 없으면 레거시 자료를 계속 표시한다. 개인 답변이나 경력은 저장소에 넣지 않는다.

## 검증

`check:interview-hub`에서 카테고리, 대표/꼬리질문 개수, ID·제목·정규화한 질문 중복, 답변 핵심 강조와 길이 제한, AI / LLM 카테고리의 Depth 1 전용 필터와 하나씩 보기, 기존 학습 ID와 단계 필터, 개인 편집·삭제 오버레이 및 하나씩 보기에서 편집·삭제 반영, 실제 질문 단위의 완료 표시와 AI 탭의 추가·수정·삭제을 확인한다. 의미상 중복은 위 통합 표와 문답별 수동 검토를 통해 제거한다. 기업 면접 공용 카드에서 목록·하나씩 보기의 수정과 삭제 재검증은 기존 기업 준비 화면 테스트로 수행한다.

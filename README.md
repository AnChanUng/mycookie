<h1 align="center">🍪 나의쿠키</h1>

<p align="center">
  <b>IT 취업 준비, 이제 여기서.</b><br/>
  전공필기·웹 개발·AI·인적성·기술면접을 연습하고, 기업 기술블로그를 읽는 개발자 취업 준비 플랫폼입니다.
</p>

<p align="center"><a href="https://mycookie.dev"><b>나의쿠키에서 공부하기 →</b></a></p>

## 데모

[![나의쿠키 홈, 전공필기, 웹 개발, AI, 기술블로그 화면](docs/images/site-demo.gif)](https://mycookie.dev)

## 기술 스택

| 영역 | 기술 | 역할 |
| --- | --- | --- |
| 프런트엔드 | React 19, Vite 8, JavaScript | 학습·면접 화면, 통합 검색, 기술블로그 |
| 백엔드 | Java 17, Spring Boot 3.5, Spring Data JPA, Gradle | API, 회원·학습 기록, 검색 색인 |
| 데이터·이벤트 | PostgreSQL 18, Redis 7.4, Kafka 3.9 | 영속 데이터, 접속 상태·요청 제한, 메일·제보 이벤트 |
| 검색 | PostgreSQL `pg_trgm`, Gemini Embedding, pgvector/HNSW, RRF | 글자 검색과 확장 설치 시 사용할 의미 검색 |
| 쿠키 도우미 | BM25, Gemini Embedding, RRF, Gemini | 공개 학습 자료 검색과 출처를 포함한 답변 생성 |
| 배포·관측 | Cloudflare Tunnel, Nginx, Docker Compose, GitHub Actions, systemd, Prometheus, Grafana, Loki, Alloy | 홈서버 운영·스테이징 배포, 지표·로그 수집, 백업 |

## 전체 시스템 아키텍처

[![나의쿠키 전체 시스템 아키텍처](docs/architecture/system-overview.svg)](docs/architecture/system-overview.svg)

- **서비스 요청**은 Cloudflare Tunnel을 거쳐 홈서버의 Nginx로 들어갑니다. Nginx는 React 빌드를 제공하고 `/api`를 각 환경의 Spring Boot로 보냅니다. 운영과 스테이징은 PostgreSQL 인스턴스를 공유하고 데이터베이스를 분리합니다. [홈서버 구성](deploy/homeserver/docker-compose.yml) · [인프라 상세도](docs/architecture/architecture.svg)
- **통합 검색**은 `search_documents`의 `pg_trgm`으로 글자 검색을 제공합니다. 의미 검색 코드는 `search_vectors`의 HNSW 코사인 인덱스로 후보를 찾고 두 결과를 RRF로 합칩니다. **pgvector는 운영 미배포 상태로 문서화**돼 있으며, 확장이 없거나 의미 검색을 사용할 수 없으면 글자 검색을 유지합니다. [검색 설계와 배포 상태](docs/search.md)
- **쿠키 도우미는 운영 기본값이 비활성**입니다. 활성화하면 공개 자료 조각을 대상으로 BM25와 Gemini Embedding 검색을 실행하고, RRF 상위 출처를 Gemini에 전달합니다. 벡터는 확장이 있으면 pgvector/HNSW, 없으면 메모리에서 비교하며, 임베딩 조회 실패 시 BM25를 사용합니다. **ChromaDB·BGE-M3·TEI Cross-Encoder** 구성은 별도 실험입니다. [챗봇 설계](docs/ai-chatbot.md) · [검색 평가](docs/ai-chatbot-eval.md)
- **배포·복구**는 GitHub Actions의 PR 검증과 홈서버 systemd의 배포 타이머로 구성합니다. PostgreSQL 덤프는 로컬에 저장하며, 원격 설정 시 암호화한 사본을 rclone으로 Google Drive에 전송합니다. Prometheus·Grafana로 지표를, Alloy·Loki로 컨테이너 로그를 확인합니다. [배포·백업](docs/homeserver.md) · [모니터링](docs/monitoring.md)

## 프로젝트 디렉토리 구조

```text
mycookie/
├── backend/
│   └── src/main/
│       ├── java/com/csstudy/backend/
│       │   ├── controller/
│       │   ├── service/
│       │   ├── repository/
│       │   ├── entity/
│       │   ├── search/
│       │   ├── chatbot/
│       │   └── rag/
│       └── resources/
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   ├── hooks/
│   │   └── data/
│   └── scripts/
├── content/              학습 콘텐츠
├── deploy/
│   ├── homeserver/       Docker Compose, 배포·백업 스크립트, systemd
│   └── monitoring/       지표·로그 수집과 대시보드
├── rag/                  로컬 RAG 실험 환경
├── load-tests/           부하 테스트
├── docs/                 기술 문서, 다이어그램, 데모
└── .github/workflows/   CI, PR 검사, 운영 배포 PR 생성
```

## 핵심 ERD

[![회원·학습 JPA 관계 및 검색·RAG 색인 ERD](docs/architecture/core-erd.svg)](docs/architecture/core-erd.svg)

회원·학습 영역은 [JPA 엔티티](backend/src/main/java/com/csstudy/backend/entity)의 `@Table`, `@JoinColumn`, 유일 제약을 기준으로 그렸습니다. `user_profiles.user_id`는 유일 제약이 있는 스칼라 컬럼이므로 논리 관계로 표시했습니다. `search_documents`, `search_vectors`, `chatbot_chunks`는 각각의 키로 관리하는 색인입니다. [검색 벡터 DDL](backend/src/main/java/com/csstudy/backend/search/SemanticIndex.java) · [챗봇 조각 DDL](backend/src/main/java/com/csstudy/backend/chatbot/ChatbotIndex.java)

## 기술 문제해결 사례

| 문제 | 해결 및 검증 |
| --- | --- |
| 동시 재대결 요청이 여러 방을 생성 | 원래 방을 비관적 잠금으로 직렬화하고, 방 생성 재시도에는 유일 제약을 둔 멱등성 키를 사용했습니다. 로컬 PostgreSQL에서 동시 재대결 100건을 보냈을 때 수정 전 다음 방 10개, 수정 후 1개였습니다. [실시간 대결 동시성](docs/duel-concurrency.md) |
| 의미 검색을 사용할 수 없을 때 검색 품질과 가용성 유지 | PostgreSQL 글자 검색을 기본 경로로 유지하고, 의미 검색이 준비됐을 때만 HNSW 후보를 RRF로 합칩니다. 순위 통합 단위 테스트와 pgvector 통합 테스트로 확인합니다. [통합 검색 설계](docs/search.md) |
| 8GB 홈서버에서 RAG 검색 품질 확보 | 로컬 임베딩·재정렬 실험을 바탕으로 Gemini Embedding과 메모리 BM25를 조합했습니다. 공개 자료 503조각에서 정답 문서가 있는 88문항의 검색 Hit@5가 BM25 85/88에서 하이브리드 88/88로 올랐습니다. 이 실험은 정답 문서 회수를 측정했습니다. [평가 조건과 결과](docs/ai-chatbot-eval.md) |

기여 방법은 [CONTRIBUTING](CONTRIBUTING.md)에서 확인할 수 있습니다.

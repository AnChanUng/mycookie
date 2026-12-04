<div align="center">

# 🍪 나의쿠키

### IT 취업 준비, 이제 여기서

전공필기, 웹 개발, AI, 인적성, 기술면접을 연습하고 기업 기술블로그까지 읽는 개발자 취업 준비 플랫폼입니다.

[사이트](https://mycookie.dev) | [패치노트](https://mycookie.dev/changelog) | [기술 블로그](https://cookie.tistory.com/258) | [RAG 구축기](https://cookie.tistory.com/261)

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Spring Boot](https://img.shields.io/badge/Spring_Boot_3.5-6DB33F?logo=springboot&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_18-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis_7.4-FF4438?logo=redis&logoColor=white)
![Kafka](https://img.shields.io/badge/Kafka_3.9-231F20?logo=apachekafka&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_API-8E75B2?logo=googlegemini&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare_Tunnel-F38020?logo=cloudflare&logoColor=white)
![CI](https://github.com/AnChanUng/mycookie/actions/workflows/ci.yml/badge.svg)

[![나의쿠키 홈, 전공필기, 웹 개발, AI, 기술블로그 화면](docs/images/site-demo.gif)](https://mycookie.dev)

</div>

## 프로젝트 배경

개발자 취업 준비는 흩어져 있습니다. CS 개념은 블로그에서, 면접 질문은 정리 노트에서, 문제 풀이는 또 다른 사이트에서 따로 공부하고, 무엇을 얼마나 했는지는 남지 않습니다.

### Problem

- 전공지식, 기술면접, 인적성, 기술블로그 자료가 여러 곳에 흩어져 있다.
- 혼자 공부하면 꾸준히 이어 가기 어렵고, 실력이 늘었는지 확인하기 어렵다.
- 모르는 개념이 나오면 다시 검색창으로 돌아가야 한다.

### Solution

> 취업 준비에 필요한 공부를 한 사이트에서, 찾고 묻고 겨루면서 기록이 쌓이게 만들자.

- **한 곳에서 공부:** 전공필기, 웹 개발, AI, 인적성, 기술면접 질문과 꼬리질문, 기업 기술블로그
- **찾고 묻기:** 글자와 뜻으로 함께 찾는 통합 검색, 학습 자료를 근거로 답하는 쿠키 도우미
- **겨루고 기록하기:** 1:1 대결과 단체전, 오답노트, 북마크, 티어와 승급 시험, 기기 간 기록 동기화

## 주요 기능

| 영역 | 내용 |
| --- | --- |
| 학습 | 과목별 전공노트와 문제, 웹 필수지식, AI, 인적성, 오늘의 CS |
| 기술면접 | 면접 질문과 예시 답변, 꼬리질문, AI 면접 피드백 |
| 검색과 AI | 통합 검색(글자 + 의미), 출처를 보여 주는 RAG 챗봇 쿠키 도우미 |
| 실전 | 1:1 대결, 단체전, 기업별 예상문제집, 승급 시험 |
| 기록 | 오답노트, 북마크, 계정 간 기록 동기화, 티어 |
| 읽을거리 | 기업 기술블로그 모음, 개발 소식 |

## 기술 스택

| 영역 | 기술 | 역할 |
| --- | --- | --- |
| 프런트엔드 | React 19, React Router 7, Vite 8 | 학습, 면접 화면, 통합 검색, 기술블로그 |
| 백엔드 | Java 17, Spring Boot 3.5, Spring Data JPA, Gradle | API, 회원과 학습 기록, 검색 색인, 소셜 로그인 |
| 데이터와 이벤트 | PostgreSQL 18, Redis 7.4, Kafka 3.9 | 영속 데이터, 접속자와 요청 제한, 메일과 제보 이벤트 |
| 검색 | `pg_trgm`, pgvector(HNSW), Gemini Embedding, RRF | 글자 검색에 의미 검색을 더한 하이브리드 검색 |
| 쿠키 도우미 | BM25, Gemini Embedding, RRF, Gemini | 공개 학습 자료 검색과 출처를 붙인 답변 |
| 인프라 | 홈서버(WSL2 Ubuntu 24.04), Docker Compose, nginx, Cloudflare Tunnel, Tailscale | 운영과 스테이징을 노트북 한 대에서 |
| 운영 | GitHub Actions, Semgrep, systemd, Prometheus, Grafana, Loki, Alloy | PR 검증, 자동 배포, 지표와 로그, 암호화 백업 |
| 테스트 | JUnit 5, Testcontainers, k6 | 단위, 통합, 부하 테스트 |

## 전체 아키텍처

[![나의쿠키 전체 아키텍처](docs/architecture/architecture.png)](docs/architecture/architecture.png)

노트북 한 대(**홈서버**, 메모리 8GB)에서 운영과 스테이징, 데이터, 모니터링을 모두 돌립니다. 그림은 [`build.py`](docs/architecture/build.py)로 다시 만들 수 있습니다.

### 설계 시 고려한 사항

| 고려 사항 | 이유 |
| --- | --- |
| 서버 자원 | 메모리 8GB 안에서 서비스, DB, Redis, Kafka, 모니터링이 함께 돌아야 합니다. 컨테이너마다 `mem_limit`을 두고, 검색 엔진을 따로 띄우지 않고 PostgreSQL 확장으로 해결했습니다. |
| 장애 대응 | Redis나 Kafka가 멈춰도 사이트는 돌아야 합니다. 메모리 값과 바로 처리로 대신하는 길(`REDIS_ENABLED`, `KAFKA_ENABLED`)을 남겼습니다. |
| 외부 노출 | 공유기 포트를 열지 않고 Cloudflare Tunnel로 요청을 받습니다. 관리 화면은 Cloudflare Access로, 서버 접속은 Tailscale SSH로만 엽니다. |
| API 비용 | Gemini 무료 등급 안에서 쓰도록 임베딩을 캐시하고, 하루 한도를 넘으면 글자 검색으로 돌아갑니다. |
| 클라우드 독립 | 관리형 큐, 메일 API 같은 특정 클라우드 서비스에 묶이지 않고 PostgreSQL, Redis, Kafka, SMTP처럼 직접 띄울 수 있는 것만 씁니다. |

### 구성 요소별 동작

| 단계 | 동작 방식 |
| --- | --- |
| 요청 | 사용자 → Cloudflare(DNS, HTTPS) → Tunnel → cloudflared → nginx. nginx가 React 빌드를 주고 `/api`만 Spring Boot로 넘겨서 CORS가 필요 없습니다. |
| 운영과 스테이징 | `master`는 운영, `dev`는 스테이징으로 같은 모양을 띄웁니다. 같은 PostgreSQL, Redis, Kafka를 쓰되 DB 이름, 키 앞머리, 토픽 이름으로 나눕니다. |
| 데이터 | 사라지면 안 되는 것은 PostgreSQL, 접속자 수와 요청 제한처럼 짧게 사는 것은 Redis, 제보 이슈 만들기와 메일 같은 느린 후속 작업은 Kafka 이벤트로 넘깁니다. |
| 외부 연동 | Gemini(답변, 임베딩, 요약), 소셜 로그인(Google, Kakao, Naver, GitHub, SSAFY), SMTP 메일, 기술블로그 RSS 수집, GitHub 이슈, Mattermost 알림 |
| 배포 | systemd 타이머가 5분마다 `master`와 `dev`를 확인해 바뀐 쪽(화면 또는 백엔드)만 다시 빌드합니다. |
| 백업 | 매일 04:00 `pg_dump`로 덤프해 홈서버에 두고, gpg로 암호화한 사본을 rclone으로 Google Drive에 올립니다. |
| 관측 | 별도 Compose의 Prometheus가 지표를, Alloy가 컨테이너 로그를 개인정보를 가린 뒤 Loki로 모으고 Grafana로 봅니다. 상태 확인 타이머는 이상이 있으면 Mattermost로 알립니다. |

자세한 구성은 [홈서버](docs/homeserver.md), [스테이징](docs/staging.md), [모니터링](docs/monitoring.md), [Compose 파일](deploy/homeserver/docker-compose.yml)에 있습니다.

## 검색과 쿠키 도우미

PostgreSQL을 검색 엔진으로 함께 씁니다. Elasticsearch처럼 1GB 안팎을 쓰는 검색 서버를 따로 띄우지 않아도, 이미 돌고 있는 DB의 확장만으로 문서 수천 개 규모를 수십 ms 안에 찾습니다.

| 기술 | 사용 목적 |
| --- | --- |
| `pg_trgm` + GIN | 글자 단위 유사도 검색과 인덱스 |
| pgvector + HNSW | 768차원 임베딩의 코사인 거리 검색 |
| BM25 | 쿠키 도우미의 키워드 검색(메모리) |
| Gemini Embedding | 문서와 검색어를 같은 공간의 벡터로 바꾸기 |
| RRF(k=60) | 글자 순위와 의미 순위를 `1/(60 + 순위)`로 합치기 |

| 구분 | 통합 검색 | 쿠키 도우미 |
| --- | --- | --- |
| 대상 | 문제, 노트, 기술블로그 | 공개 학습 자료 조각 |
| 키워드 | `pg_trgm` | BM25 |
| 의미 | pgvector HNSW | pgvector HNSW, 없으면 메모리 비교 |
| 결과 | 검색 결과 목록 | 상위 출처를 붙인 Gemini 답변 |

```text
[데이터 준비]  화면 문제 데이터 ─ 추출 스크립트 ─▶ 검색용 JSON ─▶ 백엔드 색인
[색인]         글 해시가 같으면 다시 만들지 않음 → 서버를 다시 켜도 임베딩 요청 없음
[검색]         검색어 ─┬─ pg_trgm 글자 검색 ─────────────┐
                       └─ 임베딩(최근 500개 캐시) ─ HNSW ─┴─ RRF ─▶ 결과
[답변]         RRF 상위 조각 ─▶ Gemini ─▶ 출처를 붙인 답변
```

어느 단계가 멈춰도 검색은 끊기지 않게, 한 단계씩 물러나는 길을 만들었습니다.

```text
하이브리드(글자 + 의미) ─▶ 서버 글자 검색 ─▶ 브라우저 안 검색
   pgvector가 없거나 하루 한도를 넘거나 임베딩이 실패하면 글자 검색만, 서버가 멈추면 브라우저에서 찾습니다.
```

- **Trade-off:** 로컬 임베딩과 재정렬(bge-m3, bge-reranker, ChromaDB)은 정확했지만 메모리 약 14GB, 질문당 중앙값 12.9초가 걸려 8GB 홈서버에 올릴 수 없었습니다. 그래서 무거운 모델은 외부 API(Gemini Embedding)에 맡기고, 홈서버는 BM25와 벡터 비교만 합니다.
- **결과:** 공개 자료 503조각에서 정답 문서가 있는 88문항의 Hit@5가 BM25 85/88에서 하이브리드 88/88로 올랐습니다.

[검색 설계](docs/search.md) | [쿠키 도우미 설계](docs/ai-chatbot.md) | [검색 평가](docs/ai-chatbot-eval.md) | [RAG 구축기](https://cookie.tistory.com/261)

## 핵심 ERD

[![회원, 학습 JPA 관계와 검색, RAG 색인 ERD](docs/architecture/core-erd.svg)](docs/architecture/core-erd.svg)

회원과 학습 영역은 [JPA 엔티티](backend/src/main/java/com/csstudy/backend/entity)의 `@Table`, `@JoinColumn`, 유일 제약을 기준으로 그렸습니다. `user_profiles.user_id`는 유일 제약이 있는 스칼라 컬럼이라 논리 관계로 표시했습니다. `search_documents`, `search_vectors`, `chatbot_chunks`는 각자의 키로 관리하는 색인입니다. [검색 벡터 DDL](backend/src/main/java/com/csstudy/backend/search/SemanticIndex.java) | [챗봇 조각 DDL](backend/src/main/java/com/csstudy/backend/chatbot/ChatbotIndex.java)

## 핵심 기술 이야기

| 주제 | 내용 |
| --- | --- |
| [클라우드에서 홈서버로](docs/homeserver.md) | Vercel, Render, Neon에서 노트북 홈서버로 옮긴 과정(DB 이전, 터널 전환, 백업) |
| [대결 동시성](docs/duel-concurrency.md) | 동시 재대결 100건에서 다음 방이 10개 생기던 문제를 비관적 잠금과 멱등성 키로 1개로 |
| [하이브리드 검색](docs/search.md) | 의미 검색을 쓸 수 없어도 품질과 가용성을 지키는 글자 검색 기본 경로와 RRF |
| [8GB에서 RAG](docs/ai-chatbot-eval.md) | 로컬 실험을 바탕으로 Gemini Embedding과 BM25를 조합해 Hit@5 85/88 → 88/88 |
| [커넥션 풀](docs/hikaricp-pool.md) | 부하 테스트로 HikariCP 풀 크기 정하기 |
| [보안 설계](docs/security.md) | 메일 인증, 요청 제한, 크롤링 대응, 보안 헤더 |
| [검색 노출](docs/seo.md) | SPA를 미리 렌더링해 검색엔진에 노출 |

## 프로젝트 구조

```text
mycookie/
├── backend/src/main/java/com/csstudy/backend/
│   ├── controller/  service/  repository/  entity/
│   ├── search/               통합 검색(pg_trgm, pgvector, RRF)
│   ├── chatbot/              쿠키 도우미(BM25, 임베딩, Gemini)
│   └── rag/                  로컬 RAG 실험
├── frontend/
│   ├── src/                  pages/  components/  hooks/  data/
│   └── scripts/              데이터 검사(check:*)
├── content/                  학습 콘텐츠
├── deploy/
│   ├── homeserver/           Docker Compose, 배포, 백업 스크립트, systemd
│   └── monitoring/           지표, 로그 수집과 대시보드
├── load-tests/               k6 부하 테스트
├── docs/                     기술 문서, 구조도, 데모
└── .github/workflows/        CI, PR 검사, 운영 배포 PR
```

## 개발 흐름

1. 작업마다 GitHub 이슈를 한글로 등록합니다(기능, 버그 템플릿). 사이트에서 보낸 제보도 Kafka를 거쳐 이슈가 됩니다.
2. 최신 `dev`에서 `feature/`, `fix/`, `docs/` 같은 작업 브랜치를 따서 `dev`로 PR을 올립니다.
3. PR마다 **GitHub Actions**가 백엔드 테스트, 화면 린트와 빌드, 데이터 검사, Semgrep 보안 검사를 실행하고, CodeRabbit이 리뷰 댓글을 남깁니다. 바뀐 파일로 위험도를 매겨 승인 규칙을 정합니다.
4. `dev`에 병합되면 스테이징에 자동 배포되어 확인합니다.
5. `dev` → `master` 배포 PR은 자동으로 열리고, 관리자가 병합하면 운영에 배포됩니다. 바뀐 내용은 [패치노트](https://mycookie.dev/changelog)와 GitHub Release에 기록합니다.

자세한 규칙은 [CONTRIBUTING](CONTRIBUTING.md)에 있습니다.

## 로컬에서 실행하기

Node.js 24와 **JDK 17~21**이 필요합니다(Gradle 8.7은 JDK 25에서 실행되지 않습니다).

```bash
cd backend
JDBC_DATABASE_URL=jdbc:postgresql://localhost:5432/cs_study ./gradlew bootRun
```

```bash
cd frontend
npm ci
VITE_API_URL=http://localhost:8080/api/v1 npm run dev
```

| 환경변수 | 용도 |
| --- | --- |
| `JDBC_DATABASE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | PostgreSQL 연결 |
| `ADMIN_KEY` | 32자 이상의 관리자 키. 없으면 관리자 API가 닫힙니다. |
| `REDIS_ENABLED`, `KAFKA_ENABLED` | 끄면 메모리 값과 바로 처리로 대신합니다. |
| `GEMINI_API_KEY` | 없으면 의미 검색과 AI 기능 없이 글자 검색만 합니다. |
| `VITE_API_URL` | 개발 서버에서 쓸 API 주소 |

운영 환경변수 전체는 [deploy/homeserver/.env.example](deploy/homeserver/.env.example)에 있습니다.

## 검증하기

```bash
cd backend && ./gradlew test                 # Docker가 있으면 Testcontainers 테스트도 실행
cd frontend && npm run lint && npm run build
```

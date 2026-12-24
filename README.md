<div align="center">

# 🍪 마이쿠키

### 개발자 올인원 학습 플랫폼

전공필기, 웹 개발, AI, 기술면접까지 한곳에서 공부해요

[사이트](https://mycookie.dev)

[![문제 풀이, 서술형 채점, AI 챗봇, 면접 준비, 학습 메일, 기술블로그를 차례로 보여 주는 시연 영상](docs/images/site-demo.webp)](https://mycookie.dev)

</div>

## 💡 핵심 기술

### AI 챗봇

질문이 들어오면 저장된 답부터 찾고, 없을 때만 자료를 검색해 답을 만듭니다. 인용한 문장이 원문에 있는지 서버가 확인하고, 통과하지 못할 때만 상위 모델로 한 번 더 시도합니다.

![질문 하나가 저장된 답, 하이브리드 검색, 저가 LLM, 고가 LLM 단계를 차례로 지나가는 과정](docs/images/chatbot-flow.webp)

### 문제 해결

| 문제 | 해결 | 결과 |
| --- | --- | --- |
| 키워드 검색만으로는 표현이 다른 질문에 약함 | BM25와 벡터 검색을 RRF로 결합 | 첫 결과 정답률 [**83.0% → 90.9%**](docs/ai-chatbot-eval.md) |
| 기록 저장이 몰리면 관계없는 조회까지 지연 | 푼 문제 수를 컬럼에 저장, 차례가 온 뒤 커넥션 획득 | 일반 조회 p95 [**976ms → 99ms**](docs/hikaricp-pool.md) |
| 두 기기가 동시에 저장하면 기록을 덮어씀 | 사용자 행을 잠그고 문항별 최신 기록으로 병합 | [먼저 저장한 기록도 유지](docs/cross-device-sync.md) |

## 🛠️ 기술 스택

| | |
| --- | --- |
| 🎨 프론트엔드 | ![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript_6-3178C6?logo=typescript&logoColor=white) ![React Router](https://img.shields.io/badge/React_Router_7-CA4245?logo=reactrouter&logoColor=white) ![Vite](https://img.shields.io/badge/Vite_8-646CFF?logo=vite&logoColor=white) |
| ☕ 백엔드 | ![Java](https://img.shields.io/badge/Java_17-007396?logo=openjdk&logoColor=white) ![Spring Boot](https://img.shields.io/badge/Spring_Boot_3.5-6DB33F?logo=springboot&logoColor=white) ![JPA](https://img.shields.io/badge/Spring_Data_JPA-6DB33F?logo=spring&logoColor=white) ![Swagger](https://img.shields.io/badge/springdoc_OpenAPI-85EA2D?logo=swagger&logoColor=black) ![Gradle](https://img.shields.io/badge/Gradle-02303A?logo=gradle&logoColor=white) |
| 🗄️ 데이터 | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL_18-4169E1?logo=postgresql&logoColor=white) ![pgvector](https://img.shields.io/badge/pgvector-4169E1?logo=postgresql&logoColor=white) ![Redis](https://img.shields.io/badge/Redis_7.4-FF4438?logo=redis&logoColor=white) ![Kafka](https://img.shields.io/badge/Kafka_3.9-231F20?logo=apachekafka&logoColor=white) |
| 🤖 AI와 검색 | ![Spring AI](https://img.shields.io/badge/Spring_AI_1.1-6DB33F?logo=spring&logoColor=white) ![Gemini](https://img.shields.io/badge/Gemini_API-8E75B2?logo=googlegemini&logoColor=white) ![pg_trgm](https://img.shields.io/badge/pg__trgm-336791) ![BM25](https://img.shields.io/badge/BM25-555555) ![RRF](https://img.shields.io/badge/RRF-555555) |
| 🏠 인프라 | ![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white) ![nginx](https://img.shields.io/badge/nginx-009639?logo=nginx&logoColor=white) ![Ubuntu](https://img.shields.io/badge/WSL2_Ubuntu-E95420?logo=ubuntu&logoColor=white) ![Cloudflare](https://img.shields.io/badge/Cloudflare_Tunnel-F38020?logo=cloudflare&logoColor=white) ![Tailscale](https://img.shields.io/badge/Tailscale-242424?logo=tailscale&logoColor=white) |
| 📈 운영 | ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white) ![Semgrep](https://img.shields.io/badge/Semgrep-2E7D32?logo=semgrep&logoColor=white) ![Prometheus](https://img.shields.io/badge/Prometheus-E6522C?logo=prometheus&logoColor=white) ![Grafana](https://img.shields.io/badge/Grafana-F46800?logo=grafana&logoColor=white) ![Loki](https://img.shields.io/badge/Loki-F46800?logo=grafana&logoColor=white) ![Alloy](https://img.shields.io/badge/Alloy-F46800?logo=grafana&logoColor=white) |
| 🧪 테스트 | ![JUnit](https://img.shields.io/badge/JUnit_5-25A162?logo=junit5&logoColor=white) ![Testcontainers](https://img.shields.io/badge/Testcontainers-291A3F?logo=testcontainers&logoColor=white) ![k6](https://img.shields.io/badge/k6-7D64FF?logo=k6&logoColor=white) |
| 🧑‍💻 AI 개발 도구 | ![Claude Code](https://img.shields.io/badge/Claude_Code-D97757?logo=claude&logoColor=white) ![Codex](https://img.shields.io/badge/OpenAI_Codex-000000?logo=openai&logoColor=white) |

## 🏗️ 아키텍처

[![마이쿠키 전체 아키텍처](docs/architecture/architecture.png)](docs/architecture/architecture.png)

## 📁 프로젝트 구조

```text
mycookie/
├── backend/      Spring Boot API, 검색, 쿠키 도우미
├── frontend/     React 화면, 데이터 검사 스크립트
├── content/      학습 콘텐츠
├── deploy/       홈서버 Compose, 배포와 백업, 모니터링
├── load-tests/   k6 부하 테스트
└── docs/         기술 문서, 구조도
```

문서는 [문서 목차](docs/README.md)에서 찾을 수 있습니다.

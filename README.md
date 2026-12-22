<div align="center">

# 🍪 마이쿠키

### 개발자 올인원 학습 플랫폼

전공필기, 웹 개발, AI, 기술면접까지 한곳에서 공부해요

[사이트](https://mycookie.dev)

[![마이쿠키 첫 화면, Shorts, 검색, 웹 개발, 기술블로그 화면](docs/images/site-demo.gif)](https://mycookie.dev)

</div>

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

<details>
<summary>핵심 ERD</summary>

JPA 엔티티(`backend/.../entity`)의 `@Table`, `@JoinColumn`, 유일 제약 기준입니다. 엔티티를 고치면 이 글도 같이 고칩니다.

```mermaid
erDiagram
    users ||--o{ social_accounts : "소셜 로그인"
    users ||--o{ exam_progress : "문제집 풀이 기록"
    users ||--o| user_profiles : "프로필"
    users ||--o{ user_question_progress : "문항별 학습"
    users |o--o{ answers : "서술형 답안"
    questions ||--o{ user_question_progress : ""
    questions |o--o{ answers : ""
    categories |o--o{ questions : "분류"

    users {
        bigint id PK
        varchar nickname UK
        varchar email UK "null 허용"
        varchar password
        varchar base_tier
        timestamp created_at
    }
    social_accounts {
        bigint id PK
        bigint user_id FK
        varchar provider "provider + provider_user_id 유일, user_id + provider 유일"
        varchar provider_user_id
        varchar email
        timestamp created_at
    }
    exam_progress {
        bigint id PK
        bigint user_id FK "user_id + company 유일"
        varchar company
        text data "문항별 풀이 JSON"
        int solved_count
        timestamp updated_at
    }
    user_profiles {
        bigint id PK
        bigint user_id UK "users.id, 외래 키 제약 없음"
        varchar avatar
        varchar bio
        varchar theme
    }
    user_question_progress {
        bigint id PK
        bigint user_id FK "user_id + question_id 유일"
        bigint question_id FK
        int study_count
        boolean bookmarked
        timestamp last_studied_at
    }
    answers {
        bigint id PK
        bigint user_id FK "null 허용"
        bigint question_id FK "null 허용"
        text user_answer
        int score
        text feedback
        timestamp created_at
    }
    questions {
        bigint id PK
        bigint category_id FK "null 허용"
        varchar title
        text content
        varchar difficulty
        timestamp created_at
    }
    categories {
        bigint id PK
        varchar name
        varchar slug UK
        int display_order
    }
```

검색과 RAG 색인은 엔티티 관계 없이 자기 키로 관리합니다. `search_vectors`는 pgvector 확장이 있을 때만 만듭니다.

```mermaid
erDiagram
    search_documents {
        bigint id PK
        varchar bank
        varchar ref_id
        varchar title
        text body
        text search_text
    }
    search_vectors {
        varchar kind PK
        varchar ref PK
        varchar content_hash
        vector embedding "vector(768)"
    }
    chatbot_chunks {
        varchar hash PK
        text source
        text title
        text body
        vector embedding "real[] 또는 vector(768)"
    }
```

</details>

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

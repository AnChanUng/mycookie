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

## 핵심 ERD

[![나의쿠키 핵심 ERD](docs/architecture/core-erd.png)](docs/architecture/core-erd.png)

회원과 학습 기록은 [JPA 엔티티](backend/src/main/java/com/csstudy/backend/entity)의 `@Table`, `@JoinColumn`, 유일 제약을 기준으로 그렸습니다. `user_profiles.user_id`는 FK 제약 없이 유일 컬럼으로 잇는 논리 관계입니다. 검색과 RAG 색인은 엔티티 관계 없이 각자의 키로 관리합니다. 그림은 [`erd.py`](docs/architecture/erd.py)로 다시 만들 수 있습니다.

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

## 기술 문제 해결 사례

- [DB 커넥션 풀 병목 분석과 API 개선](docs/hikaricp-pool.md)
- [실시간 대결의 동시성 제어와 결과 정합성](docs/duel-concurrency.md)
- [쿠키 도우미 검색과 재정렬 평가](docs/ai-chatbot-eval.md)

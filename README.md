
### [나의쿠키] IT 취업 준비, 이제 여기서 IT 올인원 취업 준비 플랫폼 나의쿠키

[사이트](https://mycookie.dev)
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

## 핵심 ERD

[![나의쿠키 핵심 ERD](docs/architecture/core-erd.png)](docs/architecture/core-erd.png)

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

<div align="center">

# 🍪 나의쿠키

### IT 취업 준비, 이제 여기서

전공필기, 웹 개발, AI, 인적성, 기술면접 연습부터 기업 기술블로그 읽기까지 한곳에서 하는 개발자 취업 준비 플랫폼입니다.

[사이트](https://mycookie.dev) | [패치노트](https://mycookie.dev/changelog) | [기술 블로그](https://cookie.tistory.com/258) | [RAG 구축기](https://cookie.tistory.com/261)

![CI](https://github.com/AnChanUng/mycookie/actions/workflows/ci.yml/badge.svg)

[![나의쿠키 첫 화면, 숏츠, 검색, 채팅과 친구 추가, 프로필 꾸미기, 기술블로그 화면](docs/images/site-demo.gif)](https://mycookie.dev)

</div>

## 🛠️ 기술 스택

| | |
| --- | --- |
| 🎨 프런트엔드 | ![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB) ![React Router](https://img.shields.io/badge/React_Router_7-CA4245?logo=reactrouter&logoColor=white) ![Vite](https://img.shields.io/badge/Vite_8-646CFF?logo=vite&logoColor=white) |
| ☕ 백엔드 | ![Java](https://img.shields.io/badge/Java_17-007396?logo=openjdk&logoColor=white) ![Spring Boot](https://img.shields.io/badge/Spring_Boot_3.5-6DB33F?logo=springboot&logoColor=white) ![JPA](https://img.shields.io/badge/Spring_Data_JPA-6DB33F?logo=spring&logoColor=white) ![Gradle](https://img.shields.io/badge/Gradle-02303A?logo=gradle&logoColor=white) |
| 🗄️ 데이터 | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL_18-4169E1?logo=postgresql&logoColor=white) ![pgvector](https://img.shields.io/badge/pgvector-4169E1?logo=postgresql&logoColor=white) ![Redis](https://img.shields.io/badge/Redis_7.4-FF4438?logo=redis&logoColor=white) ![Kafka](https://img.shields.io/badge/Kafka_3.9-231F20?logo=apachekafka&logoColor=white) |
| 🤖 AI와 검색 | ![Gemini](https://img.shields.io/badge/Gemini_API-8E75B2?logo=googlegemini&logoColor=white) ![pg_trgm](https://img.shields.io/badge/pg__trgm-336791) ![BM25](https://img.shields.io/badge/BM25-555555) ![RRF](https://img.shields.io/badge/RRF-555555) |
| 🏠 인프라 | ![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white) ![nginx](https://img.shields.io/badge/nginx-009639?logo=nginx&logoColor=white) ![Ubuntu](https://img.shields.io/badge/WSL2_Ubuntu-E95420?logo=ubuntu&logoColor=white) ![Cloudflare](https://img.shields.io/badge/Cloudflare_Tunnel-F38020?logo=cloudflare&logoColor=white) ![Tailscale](https://img.shields.io/badge/Tailscale-242424?logo=tailscale&logoColor=white) |
| 📈 운영 | ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white) ![Semgrep](https://img.shields.io/badge/Semgrep-2E7D32?logo=semgrep&logoColor=white) ![Prometheus](https://img.shields.io/badge/Prometheus-E6522C?logo=prometheus&logoColor=white) ![Grafana](https://img.shields.io/badge/Grafana-F46800?logo=grafana&logoColor=white) ![Loki](https://img.shields.io/badge/Loki-F46800?logo=grafana&logoColor=white) |
| 🧪 테스트 | ![JUnit](https://img.shields.io/badge/JUnit_5-25A162?logo=junit5&logoColor=white) ![Testcontainers](https://img.shields.io/badge/Testcontainers-291A3F?logo=testcontainers&logoColor=white) ![k6](https://img.shields.io/badge/k6-7D64FF?logo=k6&logoColor=white) |

## 🏗️ 아키텍처

[![나의쿠키 전체 아키텍처](docs/architecture/architecture.png)](docs/architecture/architecture.png)

노트북 한 대(**홈서버**, 메모리 8GB)에서 운영, 스테이징, 데이터, 모니터링을 모두 돌립니다.

<details>
<summary>핵심 ERD</summary>

[![나의쿠키 핵심 ERD](docs/architecture/core-erd.png)](docs/architecture/core-erd.png)

</details>

## 🔍 문제 해결 사례

- [DB 커넥션 풀 병목 분석과 API 개선](docs/hikaricp-pool.md)
- [실시간 대결의 동시성 제어와 결과 정합성](docs/duel-concurrency.md)
- [쿠키 도우미 검색과 재정렬 평가](docs/ai-chatbot-eval.md)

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

# 마이쿠키

**개발자 올인원 학습 플랫폼**

전공필기 문제풀이에서 시작해 서술형 채점, 기술면접 연습, AI 학습 도우미까지 한곳에서 이용할 수 있는 서비스입니다. SSAFY 16기 1학기 관통 프로젝트로 만들었습니다.

[서비스 바로가기](https://mycookie.dev)　[인스타그램](https://www.instagram.com/mycookie.dev/)　[발표 자료](#발표-자료)

[![마이쿠키 최종 발표 표지. 전공노트, 문제풀이, 자격증 일정 화면 미리보기](docs/presentations/cover.png)](#발표-자료)

## 주요 기능

| 기능 | 할 수 있는 일 |
| --- | --- |
| 문제풀이 | 전공필기와 웹 개발 문제를 풀고 해설을 읽거나, 오답을 모아 다시 풀 수 있습니다. |
| 기술면접 연습 | 주제별 질문에 말로 답하고, 녹음한 답변을 다시 들을 수 있습니다. |
| 쿠키 도우미 | 학습 내용이나 문제 해설을 질문하고, 답변에 사용된 자료를 확인할 수 있습니다. |
| 학습 메일 | 평일 아침에 학습 자료와 복습 문제를 받아볼 수 있습니다. |

## 시연 영상

[![마이쿠키 서비스 시연](docs/images/site-demo.webp)](https://mycookie.dev)

## 시스템 아키텍처

사용자 요청은 Cloudflare Tunnel과 Nginx를 거쳐 React 화면과 Spring Boot API로 전달됩니다. 8GB 홈서버에서 Docker Compose로 운영 환경과 스테이징 환경을 분리하고, Prometheus·Loki·Grafana로 지표와 로그를 확인합니다.

[![마이쿠키 시스템 아키텍처. 사용자 요청, 운영·스테이징, 외부 연동, 모니터링, 배포, 백업 흐름](docs/architecture/architecture.png)](docs/architecture/architecture.png)

[홈서버 운영 문서](docs/homeserver.md) · [전체 기술 문서](docs/README.md)

## 기술 문제 해결 사례

| 주제 | 개선 내용 |
| --- | --- |
| [DB 커넥션 풀 병목](docs/hikaricp-pool.md) | 풀이 수 집계와 저장 대기 위치를 바꿔 로컬 k6 테스트에서 30명 동시 동기화 시 일반 조회 p95를 976~1,082ms에서 99~111ms로 줄였습니다. |
| [쿠키 도우미 검색 평가](docs/ai-chatbot-eval.md) | 키워드 검색과 벡터 검색을 RRF로 결합해 정답 경로가 있는 88문항에서 첫 검색 결과 적중률을 83.0%에서 90.9%로 높였습니다. |
| [실시간 대결 동시성](docs/duel-concurrency.md) | 대결방 생성과 재대결의 중복 처리를 막고, 서버에서 채점 결과를 확정합니다. |

## 발표 자료

SSAFY 최종 발표 자료에는 프로젝트 기획 배경, 아키텍처, 성능 개선, 홈서버 운영, 서비스 성과를 담았습니다.

[**마이쿠키 최종 발표 PPTX 다운로드**](https://github.com/AnChanUng/mycookie/raw/refs/heads/master/docs/presentations/mycookie-final-project.pptx)

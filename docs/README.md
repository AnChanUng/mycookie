# 문서 목차

브랜치, 커밋, PR 규칙은 [기여 가이드](../CONTRIBUTING.md)에, 서비스 소개는 [저장소 첫 화면](../README.md)에, 전체 구조도는 [아키텍처](architecture/architecture.png)에 있다.

## 운영과 배포

| 문서 | 내용 |
| --- | --- |
| [홈서버 운영 개요](homeserver.md) | 배포와 복구, 메모리 상한, 점검 안내, DB 백업, 디스크 관리 |
| [스테이징과 운영 환경](staging.md) | 환경별 주소와 DB, 배포 흐름 |
| [모니터링](monitoring.md) | Grafana, Loki, Prometheus 구성, 로그 보는 법, 알림 |
| [로그 레벨별 저장](logging.md) | 콘솔 로그와 `file-log` 프로필 |
| [보안과 요청 제한](security.md) | 관리자 접근, 보안 헤더, 요청 제한 |
| [자동 코드 검사](automatic-code-review.md) | PR에서 도는 Semgrep |
| [버그 수정 Agent](bugfix-agent.md) | 오류 감지부터 운영 배포 승인까지의 흐름, 고칠 수 있는 범위, 설정 |
| [검색 노출](seo.md) | 제목과 설명, 사이트맵, 검색 엔진 등록 |

## 기능과 설계

| 문서 | 내용 |
| --- | --- |
| [디자인 시스템](design-system.md) | 토큰과 `ds-` 클래스 |
| [검색](search.md) | PostgreSQL 글자 검색과 의미 검색 |
| [쿠키 도우미](ai-chatbot.md) | 챗봇의 답변 정책, 검색 방식, 한도, 환경변수 |
| [쿠키 도우미 검색 평가](ai-chatbot-eval.md) | 정확도와 지연 측정, 재정렬과 로컬 모델 실험 |
| [등급과 승급](membership.md) | 등급 기준, 교육생 배지, 승급 시험 |
| [기기 간 학습 기록 동기화](cross-device-sync.md) | 저장 실패 복구와 기록 합치기 |
| [실시간 대결 동시성](duel-concurrency.md) | 재대결과 방 만들기 중복 방지, 서버 채점 |
| [첫 화면 Shorts](shorts.md) | 릴스 자동 등록과 토큰 |
| [공통 면접 연습](interview-practice.md) | 질문 구성, 녹음, 출처 |
| [Spring 서술형 재검토](spring-written-review.md) | 보류 항목 AI 재검토의 동작과 점검 순서 |

## 문제와 학습 자료

| 문서 | 내용 |
| --- | --- |
| [문제 출제 원칙](question-authoring.md) | 근거 자료, 출처 표시, 저작권 |
| [Java 17 출제 자료](java-17-question-sources.md) | 주제별 공식 명세와 예시 문항 |
| [백엔드 면접 문제 출제 기준](backend-interview-curriculum.md) | 범위, 통합과 제외, 공식 자료 |
| [전공노트 원문과 보완 기준](cs-notes-review.md) | 원문 이식 범위, 점검 결과, 참고 자료 |
| [웹 필수지식](web-essentials.md) | 주제 구성과 확인한 공식 문서 |
| [노트 문제풀이](note-quiz.md) | 문항 규칙과 검사 |
| [문항별 해설과 펄어비스 예상문제](question-explanations.md) | 해설을 문항에 잇는 방법, 검증 범위 |
| [신협 예상문제 조사 기록](cu-research.md) | 채용 공고 확인 내용과 문제 구성 |

## 성능 측정

| 문서 | 내용 |
| --- | --- |
| [부하 테스트 결과 모음](../load-tests/RESULTS.md) | 지금까지의 결론과 측정 조건 |
| [부하 테스트 실행 방법](../load-tests/README.md) | 로컬에서 k6 돌리기, 그래프 읽기 |
| [홈서버 부하 테스트](../load-tests/HOMESERVER.md) | 스테이징을 홈서버 안에서 재는 방법 |
| [HikariCP 커넥션 풀](hikaricp-pool.md) | 동기화 몰림의 병목 분석과 개선 |

## 그 밖의 폴더

- `architecture/`: 전체 구조도와 만드는 스크립트
- `images/`: 저장소 첫 화면의 로고와 시연 영상, [챗봇 처리 과정](images/chatbot-flow.webp)
- [GitHub Actions 구성](../.github/workflows/README.md): 워크플로 목록과 고칠 때 지킬 것
- `blog/`: 블로그 글 원고와 그림([홈서버 이전](blog/2026-11-gram-onprem/post.md), [개발 흐름](blog/2026-11-dev-workflow/post.md), [모니터링](blog/2026-11-monitoring/post.md), [만든 이유](blog/2026-11-why-mycookie/post.md))
- `third-party/`: 가져온 자료의 라이선스 원문

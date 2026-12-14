# 극한 규모 부하 테스트: 문제 2,000만 개, 사용자 100만 명

지금 사이트의 데이터는 작지만, 데이터가 수천 배로 커졌을 때 어떤 API가 먼저 무너지는지 미리 찾으려고 실행했다. 로컬 PC에서만 돌렸고 운영 홈서버와 운영 DB는 건드리지 않았다.

## 환경과 데이터

| 항목 | 값 |
| --- | --- |
| PC | 논리 코어 8개, 메모리 16GB, Windows 11. k6와 서버, DB가 같은 PC에서 돈다 |
| DB | PostgreSQL 17.7, `127.0.0.1:55432`, `shared_buffers` 1GB, 데이터 11GB |
| 서버 | `loadtest` 프로필, JVM 힙 1GB, 커넥션 풀 10개, Tomcat 기본값(작업 스레드 200, 대기열 100) |
| k6 | v1.3.0 (공식 체크섬 확인) |
| 코드 | `dev` 2c1d8a42 |

`seed-extreme.sql`로 넣은 가상 데이터

| 테이블 | 행 수 | 비고 |
| --- | --- | --- |
| `questions` | 20,000,110 | 과목 11개에 고르게, 한 행 약 400바이트 |
| `users` | 1,000,000 | 로그인할 수 없는 비밀번호 자리 값 |
| `visitor_solved`, `visitor_profiles` | 1,000,000씩 | 순위표용, 계정마다 기기 하나 |
| `exam_progress` | 300,000 | 활동 사용자 10만 명 × 문제집 3개 |
| `usage_events` | 3,000,000 | 30일치 열람과 풀이 |
| `lounge_messages` | 50,000 | |
| `auth_tokens` | 1,000 | 동기화 시나리오용 테스트 토큰(`k6tok-1` ~ `k6tok-1000`) |

비밀번호 가입이 닫혀 있어 k6가 계정을 만들 수 없으므로, 시드가 테스트 토큰을 해시로 직접 넣는다.

## 시나리오 (`extreme.js`)

- `probe`: 엔드포인트마다 한 번씩 불러 데이터가 커졌을 때 한 요청의 시간과 응답 크기를 잰다.
- `ramp`: 방문자(과목, 문제 상세 3개, 순위, 채팅, 공개 통계, 방문 기록)와 로그인 사용자(문제집 10개 동시 저장)를 8 대 2로 섞어 동시 사용자를 단계별로 늘린다. 단계마다 15초 동안 늘리고 45초 유지한다. `SKIP`으로 특정 API를 뺄 수 있다.

## 결과 1: 한 요청씩 (`probe`, 부하 없음)

| API | 결과 | 시간 |
| --- | --- | --- |
| `GET /categories` | 200 | 0.2초 |
| `GET /questions/{id}` | 200 | 0.4초 |
| `GET /lounge/messages` | 200 | 0.9초 |
| `GET /public/metrics` | 200 | 5.2초 |
| `GET /questions/search?q=...` | 200 | 12.2초 |
| `GET /rank/solved` | **409 "이미 사용 중인 닉네임"** | 13.8초 |
| `GET /questions/category/{slug}` | **500, 서버 메모리 부족** | 84.7초 |

## 결과 2: 동시 사용자를 늘릴 때 (`ramp`)

| 실행 | 결과 |
| --- | --- |
| 전체 섞기, 50 → 100 → 200명 | **50명 단계 1분 만에 서버가 메모리 부족(OutOfMemoryError)으로 멈춤.** 이후 요청 99.7% 실패 |
| 순위표 빼고, 30명 | 실패는 없지만 공개 통계 중앙값 20초, 문제 상세 p95 10초. 커넥션 10개가 내내 사용 중, 대기 평균 17개, 획득 최대 28초 |
| 순위표 빼고, 100 → 1,000명 | 초당 11.8건만 처리. 모든 API 중앙값 30~80초, 커넥션 획득 30초 한도에 걸림 |
| 순위표와 공개 통계 빼고, `visitor_solved(user_id)` 인덱스 추가, 100 → 1,000명 | **초당 715건 처리, 커넥션 대기 평균 0개.** 조회 중앙값 0.1초, p95 1.5~1.9초, 동기화 p95 2.2초. 실패 3.8%는 모두 1,000명 단계의 접속 거부 |
| 같은 조건, 1,000명 유지 | 초당 732건, 실패 9.3% 모두 접속 거부(`connection refused`). 서버 오류 로그와 커넥션 대기는 없음 |

## 병목과 원인

느린 쿼리는 PostgreSQL `log_min_duration_statement = 300`으로 모아 확인했다.

1. **순위표(`RankController.board`)가 계정 수에 비례해 메모리를 쓴다.** 캐시가 비면(60초마다, 순위 저장이나 닉네임 변경 때도) `visitor_solved` 전체와 계정 전체를 메모리로 읽는다. 계정이 65,535개를 넘으면 `userRepository.findAllById`가 `IN (...)` 매개변수 한도(65,535개)에 걸려 실패하고, 동시에 여러 요청이 계산하면 1GB 힙을 넘긴다.
2. **그 DB 오류가 "이미 사용 중인 닉네임"으로 나간다.** 닉네임 처리기(`NicknameErrors`)가 `RankController`의 모든 `DataIntegrityViolationException`을 닉네임 중복으로 바꾼다. 매개변수 한도 초과 같은 다른 DB 오류도 409 닉네임 중복으로 보인다.
3. **`visitor_solved.user_id`에 인덱스가 없다.** 등급 계산(문제집 저장, 로그인 정보)이 요청마다 100만 행을 훑는다(평균 0.5초, 최대 2.8초). 이 하나가 커넥션 풀을 막아 관계없는 조회까지 느려졌고, 인덱스만 추가해도 처리량이 약 60배 늘었다.
4. **공개 통계(`/public/metrics`)에 캐시가 없다.** 요청마다 `usage_events` 300만 행을 네 번 집계한다(방문자 수 일별 평균 10초, 최대 18초). 접속자가 늘면 이 요청들이 커넥션을 오래 쥔다.
5. **과목별 문제 목록과 검색이 결과를 끝까지 돌려준다.** `/questions/category/{slug}`는 과목 하나에 180만 개를 한 번에 읽어 메모리 부족이 나고, 검색은 `LIKE '%검색어%'`로 2,000만 행을 훑어 12초가 걸린다. `/questions` 전체 목록도 같은 구조다.
6. **1,000명 동시 연결부터 접속 거부가 난다.** DB가 아니라 Tomcat 작업 스레드 200개와 대기열 100개가 넘친 것이다. 이 PC에서는 k6와 서버가 CPU 8코어를 나눠 쓰므로, 처리량 상한(초당 약 730건)은 PC 사양의 영향도 크다.

## 고칠 순서 제안

| 순서 | 할 일 | 기대 효과 |
| --- | --- | --- |
| 1 | `visitor_solved(user_id)` 인덱스 | 이번 측정에서 처리량 약 60배 |
| 2 | 순위표를 DB에서 정렬해 상위 N명과 내 순위만 구하기(`ORDER BY count DESC LIMIT`, 내 순위는 `count(*) WHERE count > 내 값`), 한 번에 한 요청만 다시 계산 | 메모리 부족과 65,535개 한도 제거 |
| 3 | `NicknameErrors`가 닉네임 유일 제약 위반만 닉네임 중복으로 바꾸게 좁히기 | 엉뚱한 409 문구 제거 |
| 4 | 공개 통계를 수 분 캐시하거나 일별 집계 테이블로 옮기고 `usage_events(event_type, event_day)` 인덱스 | 통계 요청이 커넥션을 쥐는 시간 제거 |
| 5 | 과목별 목록, 전체 목록, 검색에 페이지(`LIMIT`) 두기. 검색은 `pg_trgm` 인덱스나 기존 검색 색인(`search_documents`) 사용 | 메모리 부족과 12초 검색 제거 |
| 6 | 동시 연결이 많아질 때 Tomcat `accept-count`와 앞단 nginx 연결 제한 조정 | 접속 거부 대신 대기 |

지금 운영 데이터는 이보다 훨씬 작아 당장 장애가 나지는 않는다. 다만 3번은 지금도 순위표 DB 오류를 잘못된 문구로 보여 줄 수 있고, 2번의 65,535개 한도는 계정이 6만 5천 개를 넘는 순간 순위표가 멈춘다.

## 다시 실행하기

```bash
# PostgreSQL을 루프백 55432에 띄우고 cs_study_k6 DB를 만든 뒤(README.md 준비 단계와 같다)
cd backend && ./gradlew bootJar
java -Xmx1g -jar build/libs/cs-study-backend-0.0.1-SNAPSHOT.jar --spring.profiles.active=loadtest --app.security.rate-limit-enabled=false
psql -h 127.0.0.1 -p 55432 -U postgres -d cs_study_k6 -f load-tests/seed-extreme.sql   # 이 PC에서 약 15분
k6 run -e PROFILE=probe load-tests/extreme.js
k6 run -e PROFILE=ramp -e STAGES=50,100,200 load-tests/extreme.js
k6 run -e PROFILE=ramp -e SKIP=rank,metrics -e STAGES=100,300,500,1000 load-tests/extreme.js
```

작게 돌려 보려면 `-v questions=200000 -v users=10000 -v active=1000`처럼 시드 규모를 줄인다. 서버가 메모리 부족으로 멈추면 다시 띄운 뒤 다음 실행을 한다.

# 로컬 개발환경 k6 부하테스트

홈서버의 실제 구성에서 재려면 [HOMESERVER.md](HOMESERVER.md)를, 지금까지의 결과는 [RESULTS.md](RESULTS.md)를 본다.

운영, 스테이징과 분리한 로컬 Spring Boot + PostgreSQL에서 실행한다. `dev`라는 브랜치 이름만으로 환경이 분리되는 것은 아니다. 스크립트는 `127.0.0.1` 또는 `localhost`의 명시적인 포트만 허용한다.

## 준비

Java 17 이상, PostgreSQL 17, k6 1.3.0을 사용한다. k6는 공식 릴리스 파일을 받아 공식 체크섬과 대조한다. 테스트는 브라우저 렌더링을 제외한 HTTP API 성능을 측정한다.

별도 로컬 PostgreSQL을 `127.0.0.1:55432`에서 실행하고 `cs_study_k6` DB를 만든다. 아래는 PostgreSQL 도구가 PATH에 있는 경우의 예다. `PGDATA_K6`는 기존 데이터 디렉터리와 달라야 한다. 로컬 전용 클러스터이므로 외부 인터페이스에 노출하지 않는다.

```bash
export PGDATA_K6=/tmp/cs-study-k6-postgres
initdb -D "$PGDATA_K6" --locale=C.UTF-8 --auth-local=trust --auth-host=trust -U postgres
pg_ctl -D "$PGDATA_K6" -l /tmp/cs-study-k6-postgres.log -o '-h 127.0.0.1 -p 55432 -k /tmp' -w start
createdb -h 127.0.0.1 -p 55432 -U postgres cs_study_k6
```

앱을 빌드하고 별도 터미널에서 실행한다. 이 프로필은 JDBC 환경변수 대신 위 로컬 DB를 사용하고, 서버도 루프백에만 바인딩한다. 관리자 키, Slack, Gemini 호출을 비활성화한다. JVM 힙은 1 GiB, DB 커넥션 풀은 10개다.

```bash
cd backend
bash gradlew test bootJar
java -Xms256m -Xmx1g -jar build/libs/cs-study-backend-0.0.1-SNAPSHOT.jar \
  --spring.profiles.active=loadtest \
  --app.security.rate-limit-enabled=false
```

앱 초기화가 끝나 `/api/v1/categories`가 정상 응답하면 저장소 루트에서 가상 데이터를 넣는다. `seed.sql`은 로컬 `cs_study_k6` DB인지 확인하며, `k6-` 접두사의 테스트 이벤트만 초기화한다. 200명의 가상 풀이 사용자와 30일간의 이용 이벤트 8,000건(열람 6,000건, 풀이 완료 2,000건)을 만든다. 실제 계정이나 운영 데이터는 가져오지 않는다.

```bash
psql -h 127.0.0.1 -p 55432 -U postgres -d cs_study_k6 -f load-tests/seed.sql
k6 run -e PROFILE=smoke load-tests/study-api.js
k6 run -e PROFILE=load load-tests/study-api.js
```

## 시나리오와 판정

| 실행 | 부하 | 판정 |
| --- | --- | --- |
| smoke | 1 VU, 3회 반복 | 상태 코드와 JSON 구조, 오류율, 지연 시간 |
| load | 120초 동안 10 → 30 → 60 → 100 VU, 100 VU 유지 후 종료 | 오류율 1% 미만, p95 500ms 미만, p99 1초 미만, 각 API p95 500ms 미만 |
| rate-limit | 같은 IP에서 문제 상세 200회 요청 | 정상 응답 후 429 차단, Retry-After, 5xx 없음 |

VU는 가상 사용자다. 한 VU는 카테고리 목록, DB 과목 문제 목록, 문제 상세, 순위, 채팅 목록, 등급, 공개 이용 통계를 조회하고 가상 방문 기록을 저장한 뒤 1초 쉰다. 방문자 ID는 VU별로 분리한다. 각 응답의 구조도 검사하므로 HTTP 200만 반환하는 잘못된 응답을 성공으로 세지 않는다.

성능 실행에서는 요청 제한을 로컬 실행 인자로만 끈다. 모든 VU가 같은 루프백 IP를 사용하므로, 분당 180회인 문제 조회 제한에 걸리는 결과와 서버 처리 능력을 구분하기 위해서다. 운영 설정은 바꾸지 않는다.

요청 제한 검증은 앞선 로컬 서버를 종료하고 **다시 시작한 서버**에서 실행한다. 요청 제한이 기본 활성화된 `loadtest` 프로필을 그대로 사용한다. 다른 클라이언트가 이 서버를 호출하지 않아야 한다.

```bash
cd backend
java -Xms256m -Xmx1g -jar build/libs/cs-study-backend-0.0.1-SNAPSHOT.jar \
  --spring.profiles.active=loadtest
```

저장소 루트에서 실행한다.

```bash
k6 run -e PROFILE=rate-limit load-tests/study-api.js
```

준비 요청이 문제 조회 제한 1회를 사용하므로, 새 서버에서 본문 200회는 179회 성공과 21회 429가 기대된다. 이 실행에서 429는 의도한 차단이며 오류율과 별개로 검증한다. 각 실행의 요약 JSON은 `load-tests/results/`에 저장한다. `BASE_URL`과 `REPORT_PATH` 환경변수로 로컬 포트와 결과 파일을 지정할 수 있다.

## 해석 범위

결과는 실행한 PC의 PostgreSQL 가상 데이터와 API 요청 조합에만 해당한다. 홈서버의 사양과 네트워크 지연, 장기간 증가한 데이터, 비밀번호 해싱, 코드 실행, SSE 장기 연결과 채팅 전송 성능은 별도 측정해야 한다. 100 VU 통과를 운영 서비스가 100명의 모든 행동을 항상 감당한다는 의미로 해석하지 않는다. VU는 DAU나 MAU도 아니다.

## 그래프로 확인하기

k6 기본 웹 대시보드를 켜고 실행하면 사용자 수, 처리량, 응답시간과 실패율의 시간 변화를 볼 수 있다. 실행이 끝나면 HTML 보고서가 생성된다.

```bash
mkdir -p load-tests/results
K6_WEB_DASHBOARD=true \
K6_WEB_DASHBOARD_EXPORT=load-tests/results/dashboard.html \
k6 run -e PROFILE=load load-tests/study-api.js
```

생성한 `dashboard.html`을 다운로드한 뒤 브라우저에서 연다. GitHub 파일 페이지는 HTML을 실행하지 않고 소스만 보여주므로 파일을 내려받아 열어야 한다. 실행 중 대시보드는 실행한 머신 안에서만 볼 수 있다.

생성된 HTML을 한국어로 바꾸려면 다음 명령을 실행한다. 그래프 제목과 설명, 표의 표시만 번역하며 측정 이벤트가 유지되는지 검사한다.

```bash
python3 load-tests/tools/localize-report.py load-tests/results/dashboard.html
```

### 읽는 순서

1. VU가 계획대로 늘었는지 본다.
2. 요청/초가 함께 늘어나는지 본다. 사용자만 늘고 처리량이 그대로면 포화를 의심한다.
3. 같은 시간에 p95, p99가 오르는지 본다. p95가 500ms라는 것은 요청의 95%가 500ms 안에 끝났다는 뜻이다. 평균만 보면 느린 응답을 놓친다.
4. HTTP 실패와 응답 검사 실패를 본다. 429는 요청 제한에 따른 차단인지 서버 오류와 구분한다.
5. 느려진 시간대를 서버와 DB 지표(CPU, 메모리와 GC, 스레드, 커넥션 풀 대기, 느린 쿼리)와 대조한다. k6 그래프만으로 DB 병목을 확정하지 않는다.

VU 방식은 응답이 느려지면 다음 요청도 늦어져 요청/초가 줄어든다. 정해진 초당 요청량을 견디는지 보려면 `constant-arrival-rate`나 `ramping-arrival-rate`를 쓴다. 개선한 뒤에는 같은 조건에서 다시 재고 코드 버전, 데이터, 부하 조건을 [RESULTS.md](RESULTS.md)에 함께 적는다.

## 극한 규모

문제 2,000만 개, 사용자 100만 명을 넣고 어떤 API가 먼저 무너지는지 본다. 비밀번호 가입이 닫혀 있어 k6가 계정을 만들 수 없으므로, 시드가 테스트 토큰(`k6tok-1` ~ `k6tok-1000`)을 해시로 넣는다.

- `probe`: 엔드포인트마다 한 번씩 불러 시간과 응답 크기를 잰다.
- `ramp`: 방문자와 로그인 사용자(문제집 10개 동시 저장)를 8 대 2로 섞어 단계마다 15초 동안 늘리고 45초 유지한다. `SKIP`으로 특정 API를 뺀다.

```bash
# 위 준비 단계처럼 PostgreSQL과 cs_study_k6 DB를 만들고, 요청 제한을 끈 loadtest 서버를 띄운 뒤
psql -h 127.0.0.1 -p 55432 -U postgres -d cs_study_k6 -f load-tests/seed-extreme.sql   # 측정한 PC에서 약 15분
k6 run -e PROFILE=probe load-tests/extreme.js
k6 run -e PROFILE=ramp -e STAGES=50,100,200 load-tests/extreme.js
k6 run -e PROFILE=ramp -e SKIP=rank,metrics -e STAGES=100,300,500,1000 load-tests/extreme.js
```

작게 돌려 보려면 `-v questions=200000 -v users=10000 -v active=1000`처럼 시드 규모를 줄인다. 서버가 메모리 부족으로 멈추면 다시 띄운 뒤 다음 실행을 한다.

## 다른 시나리오

| 파일 | 재는 것 |
| --- | --- |
| `progress-sync.js` | 로그인 직후 기록 동기화가 몰릴 때의 커넥션 풀([실행 방법](../docs/hikaricp-pool.md#다시-실행하기)) |
| `lounge-sse.mjs` | 라운지 채팅(SSE) 몰림 |
| `lounge-threads.sh` | `lounge-threads-plan.txt`의 조건마다 서버를 새로 띄워 전송 스레드 수를 비교. 결과는 `tools/summarize-lounge-threads.py`로 표와 그래프로 만든다 |

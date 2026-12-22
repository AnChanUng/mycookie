#!/usr/bin/env bash
# 라운지 SSE 전송 스레드 수 실험 실행기. 조건마다 서버를 새로 띄워(스레드 수 적용, 메모리 상태 초기화)
# 워밍업 1번, 측정 1번을 하고 서버를 끈다. 로컬 루프백 서버와 로컬 PostgreSQL에만 붙는다.
#
#   JAR=backend/build/libs/cs-study-backend-0.0.1-SNAPSHOT.jar DB=cs_study_sse \
#   OUT_DIR=load-tests/results/lounge-threads/raw bash load-tests/lounge-threads.sh load-tests/lounge-threads-plan.txt
#
# 계획 파일 한 줄: 이름 스레드 느린접속자 접속자 보내는사람 보내는간격ms 시간s [추가 환경변수...]
#   예) A-t4-r1 4 15 300 25 2500 60
#       D-t4-stall 4 15 300 25 2500 60 SLOW_MODE=stall
set -euo pipefail
PLAN=${1:?plan file}
JAR=${JAR:-backend/build/libs/cs-study-backend-0.0.1-SNAPSHOT.jar}
DB=${DB:-cs_study_sse}
OUT_DIR=${OUT_DIR:-load-tests/results/lounge-threads/raw}
JAVA=${JAVA:-java}
JCMD=${JCMD:-jcmd}
PSQL=${PSQL:-psql}
HEAP=${HEAP:-512m}
LOG_DIR=${LOG_DIR:-$OUT_DIR/../logs}
STARTUP_TIMEOUT_S=${STARTUP_TIMEOUT_S:-180}
mkdir -p "$OUT_DIR" "$LOG_DIR"

port_pid() { netstat -ano | awk '$2 ~ /127\.0\.0\.1:18080$/ && $4 == "LISTENING" {print $5; exit}'; }

if [ -n "$(port_pid)" ]; then echo "18080 포트를 이미 다른 프로세스가 쓰고 있어요. 그 프로세스를 먼저 확인하세요." >&2; exit 1; fi

# 이 실행기가 띄운 서버만 끈다. java_pid는 셸이 띄운 프로세스, win_pid는 그 서버가 연 18080 포트의 Windows PID
java_pid=""; win_pid=""
stop_server() {
  if [ -n "$java_pid" ] && kill -0 "$java_pid" 2>/dev/null; then
    if [ -n "$win_pid" ]; then taskkill //PID "$win_pid" //F > /dev/null 2>&1 || kill "$java_pid" 2>/dev/null || true
    else kill "$java_pid" 2>/dev/null || true; fi
    wait "$java_pid" 2>/dev/null || true
  fi
  java_pid=""; win_pid=""
}
# 중간에 실패하거나 Ctrl+C로 멈춰도 띄운 서버가 남지 않게 한다
trap stop_server EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

while read -r name threads slow clients senders every duration extra; do
  [ -z "${name:-}" ] && continue
  case "$name" in \#*) continue ;; esac
  [ -f "$OUT_DIR/$name.json" ] && { echo "skip $name"; continue; }
  log="$LOG_DIR/$name.log"
  "$JAVA" -Djdk.net.unixdomain.tmpdir="${UD_TMP:-C:/t/ud}" -Xms$HEAP -Xmx$HEAP -jar "$JAR" \
    --spring.profiles.active=loadtest \
    --spring.datasource.url="jdbc:postgresql://127.0.0.1:55432/$DB" \
    --app.security.trust-forwarded-for=true \
    --app.lounge.delivery-threads="$threads" < /dev/null > "$log" 2>&1 &
  java_pid=$!
  started=$SECONDS
  # 연결만 받고 응답을 안 주는 경우에도 멈추지 않게, 요청 한 번에도 남은 시작 시간까지만 기다린다
  until left=$(( STARTUP_TIMEOUT_S - (SECONDS - started) )); (( left < 1 )) && left=1
        # 200 헤더를 받은 뒤 본문 전송이 멈춰도 준비로 보지 않게, curl 종료 코드가 0이고 응답 코드가 200일 때만 통과
        code=$(curl -s -o /dev/null --max-time "$left" -w '%{http_code}' http://127.0.0.1:18080/api/v1/categories) && [ "$code" = 200 ]; do
    kill -0 "$java_pid" 2>/dev/null || { echo "서버가 뜨기 전에 꺼졌어요. 로그: $log" >&2; exit 1; }
    grep -q "Application run failed" "$log" && { echo "서버 시작 실패. 로그: $log" >&2; exit 1; }
    (( SECONDS - started < STARTUP_TIMEOUT_S )) || { echo "서버가 ${STARTUP_TIMEOUT_S}초 안에 뜨지 않았어요. 로그: $log" >&2; exit 1; }
    sleep 2
  done
  pid=$(port_pid)
  win_pid=$pid
  # 접속 대상 확인: 서버의 DB 연결이 모두 지정한 로컬 DB에 붙었는지
  dbs=$("$PSQL" -h 127.0.0.1 -p 55432 -U postgres -Atc "select string_agg(distinct datname, ',') from pg_stat_activity where application_name = 'PostgreSQL JDBC Driver'")
  [ "$dbs" = "$DB" ] || { echo "DB 연결 대상이 예상과 달라요: $dbs" >&2; exit 1; }
  # 워밍업(JIT, 커넥션 풀). 측정과 같은 서버에서 짧게 한 번
  CLIENTS=50 SLOW=0 SENDERS=5 SEND_EVERY_MS=2000 DURATION_S=15 RAMP_S=5 LABEL=warmup node load-tests/lounge-sse.mjs < /dev/null > /dev/null
  sleep 3
  env $extra CLIENTS="$clients" SLOW="$slow" SENDERS="$senders" SEND_EVERY_MS="$every" DURATION_S="$duration" RAMP_S=10 \
    SERVER_PID="$pid" JCMD="$JCMD" LABEL="$name threads=$threads" OUT="$OUT_DIR/$name.json" node load-tests/lounge-sse.mjs < /dev/null > /dev/null
  echo "$name threads=$threads $(node -e "const r=require(require('path').resolve(process.argv[1]));console.log('conn',r.connected,'loss',r.lossRate,'strict',r.lossRateStrict,'p95',r.latencyMs.p95,'p99',r.latencyMs.p99,'cpu',r.server?.cpuPercentOfMachine.avg)" "$OUT_DIR/$name.json")"
  stop_server
  while [ -n "$(port_pid)" ]; do sleep 1; done
  sleep 3
done < "$PLAN"

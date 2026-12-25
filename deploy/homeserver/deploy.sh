#!/usr/bin/env bash
# master → 운영, dev → 스테이징. 원격 브랜치에 새 커밋이 있을 때만 백엔드 · 화면 이미지를 다시 빌드하고 그쪽만 바꾼다.
# systemd 타이머(devcookie-deploy.timer)가 5분마다 실행한다. 강제로 다시 빌드하려면: deploy.sh --force
# 운영과 스테이징은 한쪽이 실패해도 다른 쪽을 계속하고, 실패한 일을 .deploy-status에 적은 뒤 1로 끝낸다. healthcheck.py가 이 파일을 보고 알린다
set -euo pipefail

ROOT=${DEVCOOKIE_ROOT:-/srv/devcookie}  # 테스트에서만 바꾼다
# 어느 폴더에서 실행해도 되게 작업 폴더를 옮긴다(다른 계정의 집 폴더에서 sudo -u로 실행하면 docker compose가 실패한다)
cd "$ROOT"
# 읽기 전용 배포 키로 SSH로 받는다
REPO=git@github.com:AnChanUng/mycookie.git
# 배포할 브랜치. 바꾸려면 .env에 PROD_BRANCH · STAGING_BRANCH를 넣는다(처음 시험할 때 등)
PROD_BRANCH=$(grep -E '^PROD_BRANCH=' "$ROOT/.env" 2>/dev/null | cut -d= -f2- || true); PROD_BRANCH=${PROD_BRANCH:-master}
STAGING_BRANCH=$(grep -E '^STAGING_BRANCH=' "$ROOT/.env" 2>/dev/null | cut -d= -f2- || true); STAGING_BRANCH=${STAGING_BRANCH:-dev}
# 빌드를 시작할 때 필요한 최소 남은 메모리(MB). .env의 MIN_BUILD_MEM_MB로 바꾼다
MIN_BUILD_MEM_MB=$(grep -E '^MIN_BUILD_MEM_MB=' "$ROOT/.env" 2>/dev/null | cut -d= -f2- | tr -d '"\047[:space:]' || true)
# .env 값에 따옴표가 있어도 숫자만 남기고, 숫자가 아니면 기본값을 쓴다(비교 오류로 검사가 빠지지 않게)
[[ "$MIN_BUILD_MEM_MB" =~ ^[0-9]+$ ]] || MIN_BUILD_MEM_MB=1536
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/app/deploy/homeserver/docker-compose.yml" --env-file "$ROOT/.env")
FORCE=${1:-}

exec 9>"$ROOT/.deploy.lock"
flock -n 9 || { echo "다른 배포가 진행 중입니다"; exit 0; }

STATUS="$ROOT/.deploy-status"
failures=()
finished=0

# 끝날 때 쓰지 않는 이미지와 사흘 지난 빌드 캐시를 지우고, 남은 캐시도 10GB까지만 둔다(하루에 여러 번 배포하면 사흘 치도 커진다). 빌드 캐시는 이미지 정리로 지워지지 않아 배포마다 쌓이고,
# 쌓인 캐시가 WSL 디스크(C:)를 다 채워 홈서버가 멈춘 적이 있다(2026-12-16~19 장애). 디스크가 차서 빌드가 실패해도 정리가 돌도록
# 맨 끝이 아니라 종료 시(trap)에 실행한다. 최근 캐시는 남겨 다음 빌드가 라이브러리를 다시 받지 않게 하고, 정리 결과는 배포 성공 여부를 바꾸지 않는다
cleanup() {
  local status=$?
  docker image prune -f >/dev/null || echo "이미지 정리 실패. 다음 배포 때 다시 시도합니다" >&2
  docker builder prune -f --filter until=72h >/dev/null || echo "빌드 캐시 정리 실패. 다음 배포 때 다시 시도합니다" >&2
  docker builder prune -f --keep-storage "${BUILD_CACHE_MAX:-10GB}" >/dev/null || echo "빌드 캐시 용량 정리 실패. 다음 배포 때 다시 시도합니다" >&2
  # 한 줄에 하나씩(prod, staging, tunnel, other). 비어 있으면 모두 성공. 디스크가 찼을 수 있어 정리한 뒤에 적는다
  [ "$finished" = 1 ] || failures+=(other)
  { { [ ${#failures[@]} -eq 0 ] || printf '%s\n' "${failures[@]}"; } > "$STATUS.part" && mv "$STATUS.part" "$STATUS"; } \
    || echo "배포 결과 기록 저장 실패" >&2
  exit "$status"
}
trap cleanup EXIT

# 작업 폴더: app(master, 공용 인프라 설정), staging(dev)
checkout() {
  local dir=$1 branch=$2
  [ -d "$ROOT/$dir/.git" ] || git clone --branch "$branch" "$REPO" "$ROOT/$dir"
  git -C "$ROOT/$dir" fetch --quiet origin "$branch"
}

record_deployment() {
  local tag=$1 service=$2 commit=$3
  if [ "$tag" = prod ]; then
    printf '%s\t%s\t%s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$service" "$commit" >> "$ROOT/prod-deployments.tsv" ||
      echo "운영 배포 기록 저장 실패: $service" >&2
  fi
}

deploy() {
  local dir=$1 branch=$2 tag=$3 env=$4
  checkout "$dir" "$branch"
  local -a service_compose=(docker compose --project-directory "$ROOT" -f "$ROOT/$dir/deploy/homeserver/docker-compose.yml" --env-file "$ROOT/.env")
  local current target changed
  # 마지막으로 배포에 성공한 커밋과 비교한다. 빌드가 실패하면 기록이 안 바뀌어 다음 실행(5분 뒤)에 다시 빌드한다
  local done_file="$ROOT/.deployed-$tag"
  current=$(cat "$done_file" 2>/dev/null || git -C "$ROOT/$dir" rev-parse HEAD)
  target=$(git -C "$ROOT/$dir" rev-parse "origin/$branch")
  changed=$(git -C "$ROOT/$dir" diff --name-only "$current" "$target" 2>/dev/null) || changed=$'backend/\nfrontend/'
  # 완료 기록이 없으면 지금 비교 기준(이전 커밋)을 남긴다. 안 남기면 빌드를 미루거나 실패했을 때 다음 회차가 HEAD를 기준으로 삼아 빌드 없이 완료 처리한다
  [ -f "$done_file" ] || echo "$current" > "$done_file"
  git -C "$ROOT/$dir" reset --quiet --hard "$target"
  # 바뀐 쪽만 다시 빌드한다. 문서만 바뀐 커밋으로 사이트를 재시작하지 않게
  local need_backend=0 need_frontend=0
  if [ "$FORCE" = "--force" ] || ! docker image inspect "devcookie-backend:$tag" >/dev/null 2>&1 || grep -q '^backend/' <<<"$changed"; then need_backend=1; fi
  if [ "$FORCE" = "--force" ] || ! docker image inspect "devcookie-frontend:$tag" >/dev/null 2>&1 || grep -q '^frontend/' <<<"$changed"; then need_frontend=1; fi
  if [ "$need_backend$need_frontend" = "00" ]; then echo "$target" > "$done_file"; return; fi
  # 빌드(Gradle, Vite)는 mem_limit 밖에서 1GB 넘게 쓴다. 남은 메모리가 적을 때 빌드하면 운영 컨테이너와 터널까지
  # 메모리 부족으로 멈출 수 있어(2026-12-16 장애), 이번 회차는 건너뛰고 5분 뒤 다시 본다(완료 기록을 남기지 않음)
  local avail_mb
  avail_mb=$(awk '/^MemAvailable:/ {print int($2/1024)}' /proc/meminfo)
  # 값을 못 읽으면(MemAvailable이 없는 커널) 막지 않고 빌드한다
  if [ "$FORCE" != "--force" ] && [[ "$avail_mb" =~ ^[0-9]+$ ]] && [ "$avail_mb" -lt "$MIN_BUILD_MEM_MB" ]; then
    echo "[$(date '+%F %T')] $tag: 남은 메모리 ${avail_mb}MB < ${MIN_BUILD_MEM_MB}MB라 빌드를 미룹니다" >&2
    # 앞 회차가 실패했다면 아직 고쳐진 것이 아니므로 실패로 남긴다(복구 알림이 잘못 가지 않게)
    if grep -qsx "$tag" "$STATUS"; then return 1; fi
    return
  fi
  echo "[$(date '+%F %T')] $tag: ${current:0:7} → ${target:0:7} (백엔드 $need_backend, 화면 $need_frontend, 남은 메모리 ${avail_mb}MB)"
  # 빌드가 실패하면 set -e로 이쪽 배포만 멈추고, 돌던 컨테이너는 이전 이미지로 계속 돈다
  if [ "$need_backend" = 1 ]; then
    docker build --quiet -t "devcookie-backend:$tag" "$ROOT/$dir/backend"
    "${service_compose[@]}" up -d --no-deps "backend-$tag"
    record_deployment "$tag" backend "$target"
  fi
  if [ "$need_frontend" = 1 ]; then
    docker build --quiet -t "devcookie-frontend:$tag" \
      --build-arg VITE_DEPLOY_ENV="$env" --build-arg GIT_COMMIT="$target" "$ROOT/$dir/frontend"
    "${service_compose[@]}" up -d --no-deps "frontend-$tag"
    record_deployment "$tag" frontend "$target"
  fi
  echo "$target" > "$done_file"
}

# 한쪽 배포가 실패해도 다른 쪽으로 넘어간다. if나 ||에 붙이면 deploy 안에서 set -e가 꺼지므로 따로 실행하고 결과를 본다
try_deploy() {
  local tag=$3 status
  set +e
  (set -e; deploy "$@")
  status=$?
  set -e
  [ "$status" -eq 0 ] || { failures+=("$tag"); echo "$tag 배포 실패. 떠 있던 컨테이너는 그대로 두고 다음 회차에 다시 시도합니다" >&2; }
}

mkdir -p "$ROOT/pgdata18" "$ROOT/backups"
# DB, Redis, Kafka가 먼저 떠 있어야 백엔드가 붙는다(처음 한 번은 postgres-init.sh가 운영 · 스테이징 DB를 만든다)
# 여기서 실패해도(DB 이미지 문제 등) 이미 떠 있는 DB로 화면, 백엔드 배포는 이어 간다
"${COMPOSE[@]}" up -d postgres redis kafka || echo "DB, Redis, Kafka 띄우기 실패. 떠 있는 것으로 배포를 이어 갑니다" >&2
try_deploy app "$PROD_BRANCH" prod production
try_deploy staging "$STAGING_BRANCH" staging preview
# 터널 토큰을 넣기 전에는 그램 안(localhost:8080)에서만 확인한다
if grep -qE '^TUNNEL_TOKEN=.+' "$ROOT/.env"; then
  # 화면과 백엔드는 각 브랜치 설정으로 이미 배포했다.
  "${COMPOSE[@]}" up -d --no-deps cloudflared || { failures+=(tunnel); echo "터널 띄우기 실패" >&2; }
else
  echo "TUNNEL_TOKEN이 비어 있어 터널은 띄우지 않았습니다. 확인: http://localhost:8080"
fi
finished=1
[ ${#failures[@]} -eq 0 ] || { echo "배포가 일부 실패했습니다: ${failures[*]}" >&2; exit 1; }

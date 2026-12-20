#!/usr/bin/env bash
# master → 운영, dev → 스테이징. 원격 브랜치에 새 커밋이 있을 때만 백엔드 · 화면 이미지를 다시 빌드하고 그쪽만 바꾼다.
# systemd 타이머(devcookie-deploy.timer)가 5분마다 실행한다. 강제로 다시 빌드하려면: deploy.sh --force
set -euo pipefail

ROOT=/srv/devcookie
# 어느 폴더에서 실행해도 되게 작업 폴더를 옮긴다(다른 계정의 집 폴더에서 sudo -u로 실행하면 docker compose가 실패한다)
cd "$ROOT"
# 저장소가 비공개라 그램 전용 읽기 키(GitHub Deploy key, ~devcookie/.ssh/id_ed25519)로 SSH로 받는다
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

# 끝날 때 쓰지 않는 이미지와 사흘 지난 빌드 캐시를 지우고, 남은 캐시도 10GB까지만 둔다(하루에 여러 번 배포하면 사흘 치도 커진다). 빌드 캐시는 이미지 정리로 지워지지 않아 배포마다 쌓이고,
# 쌓인 캐시가 WSL 디스크(C:)를 다 채워 홈서버가 멈춘 적이 있다(2026-12-16~19 장애). 디스크가 차서 빌드가 실패해도 정리가 돌도록
# 맨 끝이 아니라 종료 시(trap)에 실행한다. 최근 캐시는 남겨 다음 빌드가 라이브러리를 다시 받지 않게 하고, 정리 결과는 배포 성공 여부를 바꾸지 않는다
cleanup() {
  local status=$?
  docker image prune -f >/dev/null || echo "이미지 정리 실패. 다음 배포 때 다시 시도합니다" >&2
  docker builder prune -f --filter until=72h >/dev/null || echo "빌드 캐시 정리 실패. 다음 배포 때 다시 시도합니다" >&2
  docker builder prune -f --keep-storage "${BUILD_CACHE_MAX:-10GB}" >/dev/null || echo "빌드 캐시 용량 정리 실패. 다음 배포 때 다시 시도합니다" >&2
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
    # 완료 기록이 없으면 지금 비교 기준(이전 커밋)을 남긴다. 안 남기면 다음 회차가 HEAD를 기준으로 삼아 빌드 없이 완료 처리한다
    [ -f "$done_file" ] || echo "$current" > "$done_file"
    return
  fi
  echo "[$(date '+%F %T')] $tag: ${current:0:7} → ${target:0:7} (백엔드 $need_backend, 화면 $need_frontend, 남은 메모리 ${avail_mb}MB)"
  # 빌드가 실패하면 set -e로 여기서 멈추고, 돌던 컨테이너는 이전 이미지로 계속 돈다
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

mkdir -p "$ROOT/pgdata18" "$ROOT/backups"
# DB, Redis, Kafka가 먼저 떠 있어야 백엔드가 붙는다(처음 한 번은 postgres-init.sh가 운영 · 스테이징 DB를 만든다)
# 여기서 실패해도(DB 이미지 문제 등) 이미 떠 있는 DB로 화면, 백엔드 배포는 이어 간다
"${COMPOSE[@]}" up -d postgres redis kafka || echo "DB, Redis, Kafka 띄우기 실패. 떠 있는 것으로 배포를 이어 갑니다" >&2
deploy app "$PROD_BRANCH" prod production
deploy staging "$STAGING_BRANCH" staging preview
# 터널 토큰을 넣기 전에는 그램 안(localhost:8080)에서만 확인한다
if grep -qE '^TUNNEL_TOKEN=.+' "$ROOT/.env"; then
  # 화면과 백엔드는 각 브랜치 설정으로 이미 배포했다.
  "${COMPOSE[@]}" up -d --no-deps cloudflared
else
  echo "TUNNEL_TOKEN이 비어 있어 터널은 띄우지 않았습니다. 확인: http://localhost:8080"
fi

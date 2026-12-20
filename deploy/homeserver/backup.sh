#!/usr/bin/env bash
# 운영, 스테이징 DB를 매일 덤프한다(systemd 타이머 devcookie-backup.timer, 새벽 4시).
# /srv/devcookie/backups에 14일치를 두고, BACKUP_COPY_DIR(외장 디스크나 NAS 마운트 경로)이 있으면 같은 파일을 복사한다.
# 노트북 디스크가 망가지면 pgdata도 같이 사라지므로, 복사본은 반드시 다른 디스크에 둔다.
# RCLONE_REMOTE(예: gdrive:mycookie-backups)가 있으면 덤프를 비밀번호(/srv/devcookie/.backup-passphrase)로 암호화해서
# 클라우드에도 올리고, 30일 지난 것은 지운다(3-2-1 원칙의 "집 밖 사본"). 설정: setup-offsite-backup.sh
# 하나가 실패해도 나머지는 계속하고, 실패한 일을 .backup-status에 적은 뒤 1로 끝낸다. healthcheck.py가 이 파일을 보고 알린다.
# 되살리기: restore.sh <덤프 파일> <cookie_prod|cookie_staging>
#   클라우드 사본: rclone copy <원격>/<파일>.gpg . → gpg -d --passphrase-file <비밀번호 파일> <파일>.gpg > <파일>
set -euo pipefail

ROOT=${DEVCOOKIE_ROOT:-/srv/devcookie}  # 테스트에서만 바꾼다
# 어느 폴더에서 실행해도 되게 작업 폴더를 옮긴다(다른 계정의 집 폴더에서 sudo -u로 실행하면 docker compose가 실패한다)
cd "$ROOT"
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/app/deploy/homeserver/docker-compose.yml" --env-file "$ROOT/.env")
KEEP_DAYS=${KEEP_DAYS:-14}
COPY_DIR=$(grep -E '^BACKUP_COPY_DIR=' "$ROOT/.env" | cut -d= -f2- || true)
REMOTE=$(grep -E '^RCLONE_REMOTE=' "$ROOT/.env" | cut -d= -f2- || true)
PASSFILE="$ROOT/.backup-passphrase"
REMOTE_KEEP=${REMOTE_KEEP:-30d}
STATUS="$ROOT/.backup-status"
LIMIT=${BACKUP_STEP_LIMIT:-30m}  # 한 단계가 멈춰 서면 끊고 실패로 친다
STAMP=$(date '+%Y%m%d-%H%M')
mkdir -p "$ROOT/backups"

part=""; encrypted=""
trap 'rm -f ${part:+"$part"} ${encrypted:+"$encrypted"}' EXIT
# 전원이 꺼져 trap이 돌지 못한 예전 실행의 조각
find "$ROOT/backups" \( -name '*.part' -o -name '*.dump.gpg' \) -mtime +0 -delete || true

failures=()
fail() { failures+=("$1"); echo "실패: $2" >&2; }

upload() {
  encrypted="$file.gpg"
  timeout "$LIMIT" gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASSFILE" \
    --symmetric --cipher-algo AES256 -o "$encrypted" "$file" \
    && timeout "$LIMIT" rclone copy --quiet "$encrypted" "$REMOTE"
}

# 오래된 백업은 같은 곳에 새 백업을 둔 뒤에만 지운다. 실패가 이어질 때 남은 정상 백업까지 지우지 않기 위해서다
for db in cookie_prod cookie_staging; do
  file="$ROOT/backups/$db-$STAMP.dump"
  part="$file.part"
  # -Fc: 압축된 사용자 정의 형식. pg_restore로 표 하나만 되살릴 수도 있다
  if timeout "$LIMIT" "${COMPOSE[@]}" exec -T postgres pg_dump -U postgres -Fc "$db" > "$part" \
      && [ -s "$part" ] && mv "$part" "$file"; then
    echo "[$(date '+%F %T')] $db → $file ($(du -h "$file" | cut -f1))"
    find "$ROOT/backups" -name "$db-*.dump" -mtime +"$KEEP_DAYS" -delete || fail "$db:cleanup" "$db 오래된 백업 정리"
  else
    rm -f "$part"
    fail "$db:dump" "$db 덤프"
    continue
  fi
  # 집 밖 사본: 암호화해서 올린다. 실패해도 홈서버 안의 백업은 남긴다
  if [ -n "$REMOTE" ]; then
    if [ ! -s "$PASSFILE" ]; then
      fail "$db:upload" "$PASSFILE이 없어 클라우드에 올리지 않았습니다(setup-offsite-backup.sh)"
    elif upload; then
      echo "    → $REMOTE/$(basename "$file").gpg"
      timeout "$LIMIT" rclone delete --quiet --min-age "$REMOTE_KEEP" --include "$db-*.dump.gpg" "$REMOTE" \
        || fail "$db:cleanup" "$db 클라우드의 오래된 백업 정리"
    else
      fail "$db:upload" "$db 클라우드 업로드($REMOTE)"
    fi
    rm -f "$file.gpg"
  fi
  if [ -n "$COPY_DIR" ]; then
    copy="$COPY_DIR/$(basename "$file")"
    if [ -d "$COPY_DIR" ] && timeout "$LIMIT" cp "$file" "$copy.part" && mv "$copy.part" "$copy"; then
      find "$COPY_DIR" -name "$db-*.dump" -mtime +"$KEEP_DAYS" -delete || fail "$db:cleanup" "$db 외장 디스크의 오래된 백업 정리"
    else
      rm -f "$copy.part" 2> /dev/null || true
      fail "$db:copy" "$db 사본 복사($COPY_DIR). 외장 디스크가 연결됐는지 확인하세요"
    fi
  fi
done
# 옮겨 올 때 만든 덤프처럼 매일 백업이 아닌 파일
find "$ROOT/backups" -name '*.dump' ! -name 'cookie_prod-*' ! -name 'cookie_staging-*' -mtime +"$KEEP_DAYS" -delete \
  || fail "other:cleanup" "그 밖의 오래된 덤프 정리"

# 한 줄에 하나씩(대상:단계). 비어 있으면 모두 성공
{ [ ${#failures[@]} -eq 0 ] || printf '%s\n' "${failures[@]}"; } > "$STATUS.part"
mv "$STATUS.part" "$STATUS"
[ ${#failures[@]} -eq 0 ] || { echo "백업이 일부 실패했습니다: ${failures[*]}" >&2; exit 1; }

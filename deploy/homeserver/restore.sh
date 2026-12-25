#!/usr/bin/env bash
# 백업 덤프로 DB를 되살린다. 그 DB의 지금 데이터는 덤프 내용으로 바뀐다.
#   restore.sh /srv/devcookie/backups/cookie_prod-20261120-0400.dump cookie_prod [--yes]
set -euo pipefail
FILE=${1:?덤프 파일 경로}; DB=${2:?cookie_prod 또는 cookie_staging}
case "$DB" in cookie_prod|cookie_staging) ;; *) echo "DB 이름은 cookie_prod 또는 cookie_staging"; exit 1;; esac
# 작업 폴더를 옮기기 전에 절대 경로로 바꾼다. 없는 파일이면 여기서 멈춘다
FILE=$(realpath -e -- "$FILE")
[ -s "$FILE" ] || { echo "덤프 파일이 비어 있습니다: $FILE" >&2; exit 1; }
ROOT=${DEVCOOKIE_ROOT:-/srv/devcookie}  # 테스트에서만 바꾼다
# 어느 폴더에서 실행해도 되게 작업 폴더를 옮긴다(다른 계정의 집 폴더에서 sudo -u로 실행하면 docker compose가 실패한다)
cd "$ROOT"
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/app/deploy/homeserver/docker-compose.yml" --env-file "$ROOT/.env")
# 백엔드를 멈추고 DB를 지우기 전에 덤프를 확인한다. 목록만 읽으면 뒤쪽이 잘린 파일을 놓치므로 끝까지 한 번 읽어 본다
toc=$("${COMPOSE[@]}" exec -T postgres pg_restore --list < "$FILE") \
  && "${COMPOSE[@]}" exec -T postgres pg_restore -f /dev/null < "$FILE" \
  || { echo "읽을 수 없거나 잘린 덤프입니다. DB는 그대로입니다: $FILE" >&2; exit 1; }
if grep -q ' EXTENSION - vector' <<<"$toc"; then
  has_vector=$("${COMPOSE[@]}" exec -T postgres psql -U postgres -tAc "SELECT 1 FROM pg_available_extensions WHERE name = 'vector'" < /dev/null)
  [ "$has_vector" = 1 ] || { echo "vector 확장이 든 덤프인데 지금 DB 이미지에는 없습니다. DB는 그대로입니다(docs/search.md \"3단계\")" >&2; exit 1; }
fi
# 세 번째 인자로 --yes를 주면 묻지 않는다(restore-test.sh가 쓴다)
if [ "${3:-}" != "--yes" ]; then
  read -r -p "$DB의 데이터를 $FILE 내용으로 바꿉니다. 계속할까요? (yes) " ok
  [ "$ok" = "yes" ] || exit 1
fi
svc=backend-${DB#cookie_}
"${COMPOSE[@]}" stop "$svc"
# 복원 전에 DB를 통째로 비운다. 백엔드(JPA)가 먼저 만든 표가 남아 있으면 --clean이 identity 열에서 실패한다
# vector 확장은 슈퍼유저만 만들 수 있어, 일반 계정 권한으로 도는 pg_restore보다 먼저 만든다(이미지에 없으면 건너뛴다)
"${COMPOSE[@]}" exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -q <<SQL
DROP DATABASE IF EXISTS $DB WITH (FORCE);
CREATE DATABASE $DB OWNER $DB ENCODING 'UTF8' TEMPLATE template0;
REVOKE ALL ON DATABASE $DB FROM PUBLIC;
\connect $DB
SELECT 'CREATE EXTENSION vector' WHERE EXISTS (SELECT FROM pg_available_extensions WHERE name = 'vector') \gexec
SQL
# 확장 설명(COMMENT ON EXTENSION)은 확장을 만든 슈퍼유저만 달 수 있어 --no-comments로 뺀다
"${COMPOSE[@]}" exec -T postgres pg_restore -U postgres -d "$DB" --no-owner --no-comments --role="$DB" --exit-on-error < "$FILE"
"${COMPOSE[@]}" start "$svc"
echo "되살리기 완료: $DB"

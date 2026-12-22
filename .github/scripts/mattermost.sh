#!/usr/bin/env bash
# TEXT를 Mattermost 수신 웹훅(WEBHOOK)으로 보낸다. 보내는 이름은 SENDER.
# 웹훅이 없으면 알림만 남기고 성공으로 끝낸다. 전송이 실패하면 0이 아닌 값으로 끝난다.
# 제목 같은 사용자 입력은 환경변수로만 받아 jq로 JSON을 만든다(명령 주입 방지)
set -euo pipefail
if [ -z "${WEBHOOK:-}" ]; then
  echo "::notice::MATTERMOST_WEBHOOK_URL 시크릿이 없어 보내지 않았습니다"
  exit 0
fi
jq -n --arg text "$TEXT" --arg sender "$SENDER" '{username: $sender, text: $text}' \
  | curl -sS --fail-with-body --max-time 20 -H 'Content-Type: application/json' -d @- "$WEBHOOK"

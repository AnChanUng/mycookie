#!/usr/bin/env bash
# PR이 바꾼 파일 중 정규식($1)에 맞는 것이 있으면 run=true, 없으면 run=false를 GITHUB_OUTPUT에 적는다.
# PR이 아니면(dev, master 푸시, 수동 실행) 항상 true다. PR은 병합 커밋으로 받으므로 첫 부모와 비교한다.
# 비교에 실패하면 검사를 빠뜨리지 않게 true로 둔다. 쓰는 곳: ci.yml
set -euo pipefail
run=true
if [ "$GITHUB_EVENT_NAME" = pull_request ] && files=$(git diff --name-only --no-renames HEAD^1 HEAD); then
  grep -qE "$1" <<< "$files" || run=false
fi
echo "run=$run" >> "$GITHUB_OUTPUT"
[ "$run" = true ] || echo "$2" >> "$GITHUB_STEP_SUMMARY"

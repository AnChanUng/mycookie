#!/usr/bin/env bash
# dev → master 운영 배포 PR을 열거나 본문의 변경 목록을 갱신한다. release-pr.yml이 부른다(환경변수 GH_TOKEN, REPO 등은 워크플로가 넘긴다).
# 긴 셸 스크립트를 워크플로 파일 안에 두면 Semgrep이 분석하다 내부 오류를 내서 따로 뺐다
set -euo pipefail
# CI가 끝난 직후에는 자동 병합이 아직 안 끝났을 수 있어 잠깐(최대 2분) 기다린다
if [ "$GITHUB_EVENT_NAME" = workflow_run ]; then
  pr_num="$RUN_PR"
  if [ -z "$pr_num" ]; then
    # 이미 병합돼 알림에 PR이 빠진 경우: 같은 커밋으로 dev에 병합된 PR을 찾는다
    pr_num=$(gh pr list --repo "$REPO" --base dev --head "$RUN_BRANCH" --state merged --limit 5 \
      --json number,headRefOid --jq "[.[] | select(.headRefOid == \"$RUN_SHA\")][0].number // empty")
    [ -n "$pr_num" ] || { echo "dev로 병합된 PR이 아니에요. 할 일 없음"; exit 0; }
  fi
  for _ in $(seq 1 8); do
    state=$(gh pr view "$pr_num" --repo "$REPO" --json state --jq .state 2>/dev/null || echo UNKNOWN)
    [ "$state" = MERGED ] && break
    [ "$state" = OPEN ] || { echo "PR #$pr_num 상태 $state, 할 일 없음"; exit 0; }
    sleep 15
  done
  [ "$state" = MERGED ] || { echo "PR #$pr_num 아직 병합 전(승인 대기 등). 매일 아침 실행이 챙겨요"; exit 0; }
fi
git fetch -q origin master dev
ahead=$(git rev-list --count origin/master..origin/dev)
if [ "$ahead" = 0 ]; then echo "master와 dev가 같아요. 할 일 없음"; exit 0; fi

# dev에 들어왔지만 master에는 없는 PR 번호(병합 커밋 "Merge pull request #N", 스쿼시 커밋 "… (#N)")
nums=$(git log --first-parent --format=%s origin/master..origin/dev \
  | sed -nE 's/^Merge pull request #([0-9]+).*/\1/p; s/.*\(#([0-9]+)\)$/\1/p' | awk '!seen[$0]++')

list=""
for n in $nums; do
  info=$(gh pr view "$n" --repo "$REPO" --json title,labels,baseRefName \
    --jq '[.baseRefName, .title, ([.labels[].name | select(startswith("위험도"))] | join(", "))] | @tsv' 2>/dev/null || true)
  [ -n "$info" ] || continue
  base=$(printf '%s' "$info" | cut -f1); title=$(printf '%s' "$info" | cut -f2); risk=$(printf '%s' "$info" | cut -f3)
  [ "$base" = dev ] || continue   # 예전 운영 배포 PR 등은 뺀다
  list+="- #$n $title${risk:+ ($risk)}"$'\n'
done
[ -n "$list" ] || list="- (PR 없이 들어온 커밋 ${ahead}개)"$'\n'

# 새 환경변수: master에 없고 dev에 새로 생긴 이름
envs=$(git diff origin/master origin/dev -- deploy/homeserver/.env.example \
  | sed -nE 's/^\+([A-Z][A-Z0-9_]*)=.*/\1/p' | sort -u || true)
caution=""
if [ -n "$envs" ]; then
  caution=$'\n'"### 배포 주의: 새 환경변수"$'\n'"병합 전에 홈서버 /srv/devcookie/.env에 넣어 주세요(비우면 그 기능만 꺼지는지 PR에서 확인)."$'\n'
  for e in $envs; do caution+="- \`$e\`"$'\n'; done
fi

section="<!-- release-list:start -->"$'\n'"### 포함된 변경 (dev에만 있는 커밋 ${ahead}개)"$'\n'"$list$caution"$'\n'"_dev에 새 커밋이 들어오면 이 칸은 자동으로 갱신돼요. 병합은 관리자만 할 수 있어요._"$'\n'"<!-- release-list:end -->"

pr=$(gh pr list --repo "$REPO" --base master --head dev --state open --json number --jq '.[0].number // empty')
if [ -z "$pr" ]; then
  body=$'## 요약\n\ndev에서 확인한 변경을 운영(master)에 배포합니다. 병합하면 5분 안에 홈서버가 운영에 자동 배포합니다.\n\n## 관련 이슈\n\n위 PR들의 이슈를 따릅니다.\n\n## 확인 결과\n\n스테이징(staging.mycookie.dev)에서 확인 후 병합해 주세요.\n\n'"$section"
  gh pr create --repo "$REPO" --base master --head dev \
    --title "release: 운영 배포 $(TZ=Asia/Seoul date +%Y-%m-%d)" --body "$body"
else
  old=$(gh pr view "$pr" --repo "$REPO" --json body --jq .body)
  if printf '%s' "$old" | grep -q '<!-- release-list:start -->'; then
    new=$(OLD="$old" SECTION="$section" python3 -c 'import os,re; print(re.sub(r"<!-- release-list:start -->.*?<!-- release-list:end -->", lambda m: os.environ["SECTION"], os.environ["OLD"], flags=re.S))')
  else
    new="$old"$'\n\n'"$section"
  fi
  # 바뀐 게 없으면 고치지 않는다(매일 아침 실행이 같은 내용으로 PR을 건드리지 않게)
  if [ "$new" = "$old" ]; then echo "운영 배포 PR #$pr 목록 그대로"; exit 0; fi
  gh pr edit "$pr" --repo "$REPO" --body "$new"
  echo "운영 배포 PR #$pr 목록 갱신"
fi

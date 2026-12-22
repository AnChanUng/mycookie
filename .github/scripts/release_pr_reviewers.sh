#!/usr/bin/env bash
# 열린 운영 배포 PR에 담당자와 리뷰어를 채운다. release-pr.yml이 부른다(GH_TOKEN, REPO, OWNER는 워크플로가 넘기고, 리뷰어는 .github/reviewers.txt에서 읽는다).
# 봇이 연 PR은 담당자, 리뷰어 자동 지정 워크플로를 깨우지 않아서 여기서 직접 채운다.
# 이미 요청했거나 리뷰를 남긴 사람은 다시 요청하지 않는다(매일 아침 실행이 승인을 되돌리거나 알림을 다시 보내지 않게).
# 사람이 직접 연 PR이면 작성자도 뺀다(GitHub은 작성자를 리뷰어로 받지 않아 요청 전체가 거부된다).
# 긴 셸 스크립트를 워크플로 파일 안에 두면 Semgrep이 분석하다 내부 오류를 내서 따로 뺐다
set -euo pipefail

pr=$(gh pr list --repo "$REPO" --base master --head dev --state open --json number --jq '.[0].number // empty')
[ -n "$pr" ] || { echo "열린 운영 배포 PR이 없어요"; exit 0; }

info=$(gh pr view "$pr" --repo "$REPO" --json author,assignees,reviewRequests,latestReviews \
  --jq '[([.assignees[].login] | join(" ")), ([.author.login, .reviewRequests[].login, .latestReviews[].author.login] | join(" "))] | @tsv')
assigned=$(printf '%s' "$info" | cut -f1)
seen=" $(printf '%s' "$info" | cut -f2) "

case " $assigned " in
  *" $OWNER "*) ;;
  *) gh api -X POST "repos/$REPO/issues/$pr/assignees" -f "assignees[]=$OWNER" --silent \
       || echo "::warning::운영 배포 PR #$pr 담당자를 지정하지 못했어요" ;;
esac

# GitHub 아이디는 대소문자가 정해진 그대로 오므로 reviewers.txt도 같은 표기로 적는다
args=()
while read -r r; do
  case "$seen" in
    *" $r "*) ;;
    *) args+=(-f "reviewers[]=$r") ;;
  esac
done < <(grep -v '^#' .github/reviewers.txt)
[ ${#args[@]} -gt 0 ] || { echo "운영 배포 PR #$pr 리뷰어 그대로"; exit 0; }
gh api -X POST "repos/$REPO/pulls/$pr/requested_reviewers" "${args[@]}" --silent \
  || echo "::warning::운영 배포 PR #$pr 리뷰어를 요청하지 못했어요"

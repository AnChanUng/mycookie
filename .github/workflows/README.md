# GitHub Actions 구성

유료 AI API는 [버그 수정 Agent](bugfix-agent.yml)만 쓴다. 판정 규칙과 여러 곳에서 쓰는 셸 코드는 `.github/scripts/`에 두고, 워크플로에는 언제 무엇을 부르는지만 적는다.

| 파일 | 언제 | 하는 일 |
|---|---|---|
| [ci.yml](ci.yml) | PR, `dev`·`master` 푸시 | 필수 검사 `백엔드 테스트`, `화면 린트, 빌드, 데이터 검사`. PR에서는 관련 파일이 바뀐 쪽만 돌린다 |
| [pr-convention.yml](pr-convention.yml) | PR, 제목 수정 | 필수 검사 `PR 규칙 검사`. 제목, 브랜치 이름, 병합 방향 |
| [pr-risk.yml](pr-risk.yml) | PR | 필수 검사 `위험도 검사`. 위험도 라벨, 승인 조건 확인, `dev` 자동 병합 |
| [pr-risk-recheck.yml](pr-risk-recheck.yml) | 승인, 승인 취소 | 위험도 검사를 다시 실행해 승인을 반영 |
| [release-pr.yml](release-pr.yml) | `dev` 푸시, PR의 CI 완료, 매일 9시 | `dev` → `master` 운영 배포 PR을 열고 목록 갱신 |
| [triage.yml](triage.yml) | 새 이슈, PR | 담당자와 리뷰어 지정, 이슈 제목에 순번 붙이기 |
| [mattermost-notify.yml](mattermost-notify.yml) | 새 이슈, 리뷰할 PR, `dev`·`master` CI 실패 | Mattermost 알림 |
| [bugfix-agent.yml](bugfix-agent.yml) | 저장소 주인이 이슈에 `agent 수정` 라벨을 붙일 때, 수동 실행 | 버그를 고쳐 `dev`로 PR. 검사를 통과하면 `dev`에 자동 병합, 운영 배포는 사람이 승인([문서](../../docs/bugfix-agent.md)) |
| [site-uptime.yml](site-uptime.yml) | 5분마다 예약(실제로는 몇 시간에 한 번) | 홈서버 밖에서 사이트 확인. 보조 감시 |

## 고칠 때

- **위험도 경로 추가:** [pr_risk.py](../scripts/pr_risk.py)의 `RULES`에 넣고 [test_pr_risk.py](../scripts/test_pr_risk.py)에 예를 적는다.
- **판정 규칙 변경:** 위험도 검사는 `dev`에 있는 규칙으로 판정하므로, 규칙을 고친 PR에는 새 규칙이 적용되지 않고 병합된 뒤부터 적용된다.
- **리뷰어 변경:** [reviewers.txt](../reviewers.txt)만 고친다.
- **Java, Node 버전:** `ci.yml` 맨 위 `env`에 있다. Java는 운영 이미지(`backend/Dockerfile`)와 같게 둔다.
- **외부 액션:** 태그는 나중에 다른 코드로 바뀔 수 있어 커밋 값으로 고정하고 버전은 주석으로 적는다. 태그로 쓰면 Semgrep 검사가 막는다.
- **필수 검사 이름:** 바꾸면 [브랜치 규칙](../rulesets/README.md)과 저장소 설정도 함께 고친다. 이름이 다르면 모든 PR의 병합이 막힌다.
- **PR 규칙, 위험도, 재검사를 합치지 않는 이유:** 한 파일로 합치면 제목 수정이나 리뷰 때 다른 잡이 "건너뜀"으로 남는다. GitHub은 건너뛴 필수 검사를 통과로 보므로 승인 없이 병합될 수 있다.
- 이슈, 예약, `workflow_run` 이벤트는 `master`의 파일로 돈다. `dev`에 병합한 뒤 운영 배포까지 끝나야 바뀐다.

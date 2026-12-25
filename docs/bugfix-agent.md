# 버그 수정 Agent

버그 이슈 하나를 받아 원인을 찾고, 재현 테스트와 수정을 만들어 `dev`로 PR을 올린다. 기능 추가나 리팩터링은 하지 않는다. `dev`까지는 자동이고, 운영(`master`) 배포는 저장소 주인이 승인해야 나간다.

## 흐름

1. **감지**: 백엔드가 고위험 오류 알림을 보낼 때 GitHub 이슈도 만든다(`ErrorIssueReporter`). 같은 오류의 이슈가 열려 있으면 만들지 않고, 알림 기준 횟수를 넘은 다음 오류를 올린다.
2. **시작**: 이슈에 `agent 수정` 라벨이 붙으면 [bugfix-agent.yml](../.github/workflows/bugfix-agent.yml)이 돈다. 우리 코드에서 난 오류에는 서버가 라벨을 붙이고, 사람이 올린 이슈에는 저장소 주인이 붙인다.
3. **수정**: Codex가 [지시문](../.github/prompts/bugfix.md)대로 재현 테스트를 만들고 원인을 고친다. 저장소 쓰기 권한은 없고 결과를 패치 파일로만 넘긴다.
4. **검사**: 새 컴퓨터에서 `dev`의 [검사 스크립트](../.github/scripts/bugfix_guard.py)로 패치를 본다. 재현 테스트가 고치기 전에는 실패하고, 고친 뒤에는 전체 테스트와 함께 통과해야 한다.
5. **PR**: 통과한 패치만 `fix/agent-이슈번호` 브랜치로 올리고 `dev`로 PR을 연다. 실패하면 이유를 이슈에 댓글로 남긴다.
6. **dev 병합**: CI, 위험도 검사, PR 규칙 검사를 통과하면 자동으로 병합된다.
7. **승인 대기**: [release-pr.yml](../.github/workflows/release-pr.yml)이 `dev` → `master` PR을 열거나 갱신한다. 저장소 주인이 수정 내용을 보고 병합해야 운영에 배포된다.

## 바꿀 수 있는 것

- `backend/src/main/java`에 이미 있는 파일 5개, 150줄까지
- `backend/src/test/java`의 새 테스트 300줄까지. 기존 테스트의 줄은 지우지 못한다

로그인, 보안, 결제, 권한, 엔티티, 설정, 배포처럼 [PR 위험도](../.github/scripts/pr_risk.py)가 높은 파일은 고치지 못한다. 로그인, 권한 확인이나 권한이 없을 때 거절하는 줄을 지우거나 바꾸는 수정, 새 API, 예약 작업, 건너뛰는 테스트, 외부 명령 실행도 막는다. 화면(프런트엔드) 버그는 아직 다루지 않는다.

## 설정

| 어디에 | 이름 | 값 |
| --- | --- | --- |
| GitHub Actions 시크릿 | `OPENAI_API_KEY` | OpenAI API 키 |
| GitHub Actions 시크릿 | `BUGFIX_AGENT_TOKEN` | 저장소 주인의 fine-grained 토큰. 이 저장소만 고르고 Contents, Pull requests에 읽기와 쓰기 권한을 준다 |
| GitHub Actions 변수(선택) | `BUGFIX_AGENT_MODEL` | 모델 이름. 없으면 `gpt-6-astra` |
| GitHub 라벨 | `agent 수정`, `운영 오류` | 처음 한 번 만든다 |
| 홈서버 `.env` | `ALERT_ISSUE_ENABLED` | `true`면 고위험 오류를 이슈로 올린다 |
| 홈서버 `.env` | `ALERT_ISSUE_AGENT` | `true`면 우리 코드의 오류에 `agent 수정` 라벨도 붙인다 |

이슈는 사이트 제보와 같은 `FEEDBACK_GITHUB_TOKEN`으로 만든다. 저장소 주인의 토큰이어야 라벨로 Agent가 시작된다. 홈서버 값은 둘 다 기본이 `false`다. 손으로 라벨을 붙여 몇 번 돌려 본 뒤 켠다.

이슈 이벤트와 수동 실행은 기본 브랜치에 있는 파일로 돌기 때문에 워크플로가 `master`에 배포된 뒤부터 쓸 수 있다.

## 비용과 안전

- 유료 API를 쓰므로 24시간에 5번까지만 돌고 한 번에 하나씩 처리한다. 대기는 하나만 남으므로 여러 이슈에 한꺼번에 라벨을 붙이면 먼저 기다리던 실행이 취소된다. Actions 화면에서 취소된 실행을 확인하고 그 이슈 번호로 "버그 수정 Agent"를 손으로 실행한다. 금액 상한은 OpenAI 프로젝트 설정에서 따로 정한다.
- 저장소가 공개이므로 서버가 만드는 이슈에는 오류 메시지를 싣지 않는다. 오류 이름, 코드 위치, 횟수, 시각만 적는다.
- 이슈 글은 믿지 않는 자료로 다룬다. OpenAI 키는 Codex를 실행하는 단계에만, 토큰은 PR을 올리는 잡에만 넘긴다. PR을 올리는 잡은 패치의 코드를 실행하지 않는다.

## 멈추는 법

홈서버 `.env`의 `ALERT_ISSUE_AGENT`를 `false`로 바꾸면 자동 시작이 멈춘다. 전체를 멈추려면 GitHub Actions 화면에서 "버그 수정 Agent" 워크플로를 끄거나 `OPENAI_API_KEY` 시크릿을 지운다.

# 스테이징 주관식 채점 독립 검수

진행자 한 명이 같은 스테이징 빌드에서 답안을 모으고, 제출자를 제외한 검수자 두 명이 각각 채점한다. 모델과 사람이 같은 항목을 다르게 본 이유를 문항별로 확인하는 절차다. 명령은 저장소 루트에서 PowerShell로 실행한다.

## 답안 수집

```powershell
$tool = 'rag/architecture-grading/human-review.mjs'
$pilot = Join-Path $HOME 'mycookie-review-round1'
New-Item -ItemType Directory -Path $pilot
node $tool form "$pilot/form.json"
```

팀원에게 form.json만 배포한다. 팀원은 예시 정답을 열기 전에 선정한 문항의 답을 작성한다. answer에 스테이징에 제출할 원문을 넣고 다른 이름으로 저장한다. 빈 문항은 건너뛴다. 이름, 이메일, 계정 정보는 적지 않는다. 진행자는 제출 당시 문항 버전, 스테이징 빌드와 채점 설정을 기록하고, 실제 채점 화면의 항목별 충족 여부를 보관한다. 검수자에게 결과를 공유하는 시점은 사람의 합의가 끝난 뒤다.

```powershell
$round = Join-Path $pilot 'round'
node $tool prepare $round "$pilot/team1.json" "$pilot/team2.json"
```

같은 문항·버전의 동일 답안은 한 번만 집계한다. 진행자는 cases.json에서 원문과 ID를 대조해 model.json의 met 배열에 화면의 항목 순서대로 true 또는 false를 입력한다. 결과를 받지 못한 답안은 전체 null로 둔다. 실제 답안과 검수 파일은 저장소 밖에서 보관한다.

## 두 사람이 독립 채점

검수자 A에게 review-a.json만, B에게 review-b.json만 전달한다. 각자 답안에 실제로 적힌 내용과 각 기준을 읽고 labels의 null을 아래 네 값 중 하나로 바꾼다.

| 값 | 판단 |
| --- | --- |
| met | 답안이 항목의 요구를 충족한다. |
| alternative | 다른 설계로 같은 요구를 충족한다. 답안 안에 그 근거가 있다. |
| absent | 항목에 해당하는 설명이 없다. |
| incorrect | 설명은 있지만 사실·논리가 틀리거나 요구를 충족하지 못한다. |

두 파일을 회수한 뒤 실행한다.

```powershell
node $tool reconcile $round
```

consensus.json에는 두 판정이 같은 항목만 자동으로 채워진다. 검수자들은 모델 결과를 열기 전에 의견이 갈린 항목의 답안 문장을 대조하고 null에 최종 합의값을 입력한다. 합의 전에 모델 결과를 보거나 기준을 변경했다면 해당 답안은 독립 평가용으로 재사용하지 않는다.

## 결과 읽기

```powershell
node $tool report $round
```

total은 전체, byQuestion은 문항별 집계다. 먼저 scored/cases로 모델 결과가 확보된 비율을 본다. humanAgreed/humanItems는 합의 전 두 사람이 네 분류까지 일치한 비율이다. correctItems/assessedItems는 합의값과 모델의 충족 여부가 일치한 비율, exactCases/scored는 모든 항목이 일치한 답안 비율이다.

- rejectedAlternatives/alternatives가 높으면 검수자가 인정한 다른 설계를 모델이 놓치고 있다.
- unsupportedGrants/absent가 높으면 답안에 쓰지 않은 설명까지 모델이 인정하고 있다.
- 분모가 0이면 해당 유형을 평가할 사례가 아직 없다. 항상 건수와 분모를 함께 기록한다.
- 이번 답안으로 기준을 고친 뒤에는 새 팀원 답안으로 다시 검증한다. RAG 비교 대상은 독립 검수에서 같은 오판이 반복된 문항부터 선정한다.

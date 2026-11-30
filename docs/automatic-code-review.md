# 자동 코드 검사

PR마다 기존 ESLint, 빌드, 기능 검사, 백엔드 테스트와 함께 Semgrep Community Edition을 실행한다. AI 모델 호출, 유료 API, Semgrep 계정이나 API 키는 사용하지 않는다. 공개 저장소의 표준 GitHub Actions 실행기를 사용하며 별도 서버는 필요 없다.

## 동작

- PR에서는 대상 브랜치의 기준 커밋과 비교해 새로 생긴 문제를 검사한다. 발견하면 기존 필수 검사인 `화면 린트, 빌드, 데이터 검사`를 실패시키므로 자동 병합도 멈춘다.
- dev, master 푸시와 수동 CI 실행은 전체 코드를 검사한다. 기존 문제와 일부 구문을 분석하지 못한 경고는 참고용으로 표시한다. PR의 분석 경고는 실패로 처리하며, 실행 오류와 규칙 다운로드 실패는 어떤 실행에서도 실패로 처리한다.
- 결과는 GitHub Actions의 Semgrep 단계와 실행 요약, 해당 파일의 검사 주석에서 확인한다. 자동 PR 댓글이나 코드 수정은 하지 않는다.
- 공식 `p/ci` 규칙 묶음을 내려받아 검사한다. 엔진은 1.187.0으로 고정하고 규칙은 실행 시점의 공식 묶음을 사용한다. 규칙 업데이트로 발견 항목이 달라질 수 있다.
- 사용 통계와 버전 확인을 끈다. Semgrep 서비스에 로그인하거나 검사 결과를 전송하지 않는다. GitHub 검사 주석에는 위치와 규칙 ID만 적고 소스와 발견 메시지의 원문을 복사하지 않는다.

## 문제를 발견했을 때

표시된 줄과 규칙 ID를 확인하고 수정한다. 오탐이면 먼저 규칙의 적용 조건을 확인한다. 광범위하게 검사를 끄지 말고, 꼭 필요한 경우에만 근거와 함께 해당 규칙과 줄을 한정해 예외를 검토한다. 전체 검사에 분석 경고가 있으면 깨끗한 검사 결과로 취급하지 않는다. PR에서는 해당 경고까지 해결해야 통과한다.

## 로컬 실행

Python 3.12 환경에서 저장소 루트 기준으로 실행한다.

```sh
python -m pip install semgrep==1.187.0
python .github/scripts/test_semgrep_review.py
python .github/scripts/semgrep_review.py
```

전체 검사는 기존 문제를 경고로 보여 준다. PR과 같은 차단 검사는 깨끗한 Git 작업 트리에서 `REVIEW_BASE_SHA` 환경변수에 대상 브랜치 기준 커밋의 전체 SHA를 지정한다. Windows에서 엔진 실행 문제가 있으면 GitHub Actions의 Ubuntu 실행 결과를 확인한다.

정적 검사는 알려진 위험 패턴을 찾는다. 기능 요구사항, 설계 의도, UI 품질이나 모든 보안 문제를 판단하지는 못하므로 기존 테스트와 사람의 검토를 함께 유지한다. 패치노트에는 비기능 변경인 이 설정을 추가하지 않는다.

참고: [Semgrep CE CI 설정](https://docs.semgrep.dev/semgrep-ci/sample-ci-configs), [CLI 옵션](https://docs.semgrep.dev/cli-reference), [사용 통계 안내](https://github.com/semgrep/semgrep/blob/develop/metrics.md).

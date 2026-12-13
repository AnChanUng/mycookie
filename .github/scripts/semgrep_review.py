"""Run token-free static review and publish annotations without source excerpts."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile


def escape(value):
    return str(value).replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A').replace(',', '%2C').replace(':', '%3A')


def report(data, status, blocking, emit=print):
    findings = data.get('results', [])
    errors = data.get('errors', [])
    failed = (status not in (0, 1) or any(e.get('level') != 'warn' for e in errors)
              or (blocking and bool(errors)) or (status == 1 and not findings))
    # 검사 오류는 종류, 파일, 줄만 알린다(오류 문구에 코드가 섞일 수 있어 문구는 내보내지 않는다).
    # 단계마다 warning 표시는 10개까지만 보이므로 발견 항목보다 먼저 내보낸다
    for error in errors[:10]:
        kind = error.get('type', 'unknown')
        kind = kind[0] if isinstance(kind, list) and kind else kind
        spans = error.get('spans') or [{}]
        line = (spans[0].get('start') or {}).get('line', '')
        path = spans[0].get('file') or error.get('path', '')
        emit(f"::warning title=Semgrep 검사 오류::{escape(kind)} {escape(error.get('level', ''))} {escape(path)} {escape(line)} {escape(error.get('rule_id', ''))}")
    for finding in findings[:50]:
        level = 'error' if blocking else 'warning'
        path = escape(finding['path'])
        line = max(1, int(finding['start']['line']))
        rule = escape(finding['check_id'])
        emit(f'::{level} file={path},line={line},title=Semgrep::{rule} 규칙에 해당합니다. 코드와 규칙을 확인해 주세요.')
    if failed:
        emit('::error title=Semgrep::검사를 완료하지 못했습니다. 검사 오류나 규칙 다운로드 상태를 확인해 주세요.')
    elif errors:
        emit('::warning title=Semgrep::일부 기존 코드에 분석 경고가 있어 전체 검사가 불완전합니다. 실행 요약을 확인해 주세요.')
    mode = 'PR에서 새로 발견한 항목' if blocking else '전체 코드 참고 항목'
    summary = f'### Semgrep 자동 코드 검사\n\n{mode}: {len(findings)}개\n\n검사 오류: {len(errors)}개, 종료 코드: {status}\n'
    if len(findings) > 50:
        summary += '\n표시는 처음 50개로 제한합니다. 로컬 전체 검사로 나머지를 확인하세요.\n'
    if not blocking:
        summary += '\n기존 항목은 참고용이며 새 PR에서 추가된 항목은 병합 전 수정해야 합니다.\n'
    summary_path = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary_path:
        with open(summary_path, 'a', encoding='utf-8') as out:
            out.write(summary)
    emit(f'Semgrep: findings={len(findings)}, scan_errors={len(errors)}, exit={status}')
    return 2 if failed else (1 if blocking and findings else 0)


def main():
    baseline = os.environ.get('REVIEW_BASE_SHA', '')
    if baseline and not re.fullmatch(r'[0-9a-f]{40}', baseline):
        raise ValueError('Invalid baseline SHA')
    with tempfile.TemporaryDirectory(prefix='semgrep-review-') as folder:
        output = Path(folder) / 'report.json'
        command = ['semgrep', 'scan', '--config', 'p/ci', '--metrics=off',
                   '--disable-version-check', '--oss-only', '--error',
                   '--json', '--output', str(output)]
        if baseline:
            command += ['--strict', '--baseline-commit', baseline]
        command += ['.']
        result = subprocess.run(command, check=False, env={**os.environ, 'PYTHONUTF8': '1', 'PYTHONIOENCODING': 'utf-8'})
        if not output.exists():
            print('::error title=Semgrep::검사 보고서가 생성되지 않았습니다.')
            return 2
        return report(json.loads(output.read_text(encoding='utf-8')), result.returncode, bool(baseline))


if __name__ == '__main__':
    raise SystemExit(main())

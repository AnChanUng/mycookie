"""Verify real engine findings, clean scans and baseline suppression in a disposable repo."""
import json
import os
from pathlib import Path
import subprocess
import tempfile


def check_engine():
    with tempfile.TemporaryDirectory(prefix='semgrep-smoke-') as folder:
        root = Path(folder)
        env = {**os.environ, 'PYTHONUTF8': '1', 'PYTHONIOENCODING': 'utf-8', 'GIT_AUTHOR_NAME': 'CI', 'GIT_COMMITTER_NAME': 'CI',
               'GIT_AUTHOR_EMAIL': 'ci@example.invalid', 'GIT_COMMITTER_EMAIL': 'ci@example.invalid'}

        def git(*args):
            return subprocess.check_output(['git', '-c', 'commit.gpgsign=false', *args], cwd=root, env=env, text=True).strip()

        def commit():
            git('add', '.')
            git('commit', '-qm', 'test fixture')
            return git('rev-parse', 'HEAD')

        def scan(baseline=None):
            args = ['semgrep', 'scan', '--config', 'rule.yml', '--metrics=off',
                    '--disable-version-check', '--oss-only', '--strict', '--error', '--json']
            if baseline:
                args += ['--baseline-commit', baseline]
            result = subprocess.run([*args, '.'], cwd=root, env=env, capture_output=True, text=True, encoding='utf-8')
            data = json.loads(result.stdout)
            assert not data.get('errors'), 'Engine reported scan errors'
            return result.returncode, data['results']

        git('init', '-q')
        (root / 'rule.yml').write_text('rules:\n- id: unsafe-eval\n  languages: [javascript]\n  severity: ERROR\n  message: Avoid dynamic evaluation\n  pattern: eval(...)\n', encoding='utf-8')
        (root / 'sample.js').write_text('eval(input);\n', encoding='utf-8')
        baseline = commit()
        status, findings = scan()
        assert status == 1 and len(findings) == 1, 'Unsafe fixture must fail'
        (root / 'added.js').write_text('eval(otherInput);\n', encoding='utf-8')
        commit()
        status, findings = scan(baseline)
        assert status == 1 and len(findings) == 1 and findings[0]['path'] == 'added.js', 'Only new findings must block'
        (root / 'sample.js').write_text('JSON.parse(input);\n', encoding='utf-8')
        (root / 'added.js').write_text('JSON.parse(otherInput);\n', encoding='utf-8')
        commit()
        status, findings = scan()
        assert status == 0 and not findings, 'Safe fixture must pass'
        print('PASS: real engine blocks unsafe code, suppresses baseline findings and accepts safe code.')


if __name__ == '__main__':
    check_engine()

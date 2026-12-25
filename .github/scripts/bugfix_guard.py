"""버그 수정 Agent가 만든 변경을 검사한다. bugfix-agent.yml이 dev에 있는 이 파일로 부른다(Agent가 고친 것을 쓰지 않는다).

  diff <패치 파일>            버그 수정으로 볼 수 있는 변경인지 정하고, 바뀐 테스트 클래스를 GITHUB_OUTPUT에 적는다
  results red|green <폴더>    JUnit 결과로 재현 테스트가 고치기 전에는 실패하고 고친 뒤에는 통과했는지 본다

허용한 경로만 통과시킨다. 막을 것을 늘어놓는 방식은 새 경로가 생기면 빠지기 때문이다.
"""
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from pr_risk import classify_path

MAIN = 'backend/src/main/java/'
TEST = 'backend/src/test/java/'
MAX_MAIN_FILES, MAX_MAIN_LINES, MAX_TEST_LINES = 5, 150, 300

# 버그 수정에 필요하지 않은 줄. 새 API, 꺼진 테스트, 외부 명령
FORBIDDEN = [
    (re.compile(r'@(Get|Post|Put|Patch|Delete|Request)Mapping\b'), '새 API 주소'),
    (re.compile(r'@Scheduled\b'), '새 예약 작업'),
    (re.compile(r'@(Disabled|Ignore)\b|\bAssumptions?\.'), '건너뛰는 테스트'),
    (re.compile(r'\bProcessBuilder\b|\bRuntime\.getRuntime\b|\bSystem\.exit\b'), '외부 명령, 서버 종료'),
]
# 로그인, 권한 확인 호출(auth.requireUser, roles.require 등)과 권한이 없을 때 거절하는 줄. 이 줄을 지우거나 바꾸는 수정은 사람이 본다
PERMISSION = re.compile(
    r'(?<!\bObjects)\.require(?!d\b)\w*\(|\bisAdmin\(|\brolesOf\(|\baccess\.allows\(|\bRole\.[A-Z]'
    r'|\b(FORBIDDEN|UNAUTHORIZED|ADMIN_REQUIRED|ROLE_REQUIRED)\b')
HEADER = re.compile(r'^diff --git a/(\S+) b/(\S+)$')


def parse(patch):
    """git diff(--no-renames) 결과를 파일별로 나눈다. 알 수 없는 모양이면 멈춘다"""
    files, current, in_hunk = [], None, False
    for line in patch.split('\n'):
        if line.startswith('diff --git '):
            match = HEADER.match(line)
            if not match or match[1] != match[2]:
                raise ValueError('파일 이름을 읽을 수 없는 변경이 있어요.')
            current = {'path': match[1], 'status': 'modified', 'mode': None, 'added': [], 'removed': [], 'binary': False}
            files.append(current)
            in_hunk = False
        elif current is None:
            if line.strip():
                raise ValueError('패치 앞에 알 수 없는 내용이 있어요.')
        elif line.startswith('@@'):
            in_hunk = True
        elif in_hunk:
            if line.startswith('+'):
                current['added'].append(line[1:])
            elif line.startswith('-'):
                current['removed'].append(line[1:])
        elif line.startswith('new file mode '):
            current['status'], current['mode'] = 'added', line.split()[-1]
        elif line.startswith('deleted file mode '):
            current['status'] = 'deleted'
        elif line.startswith(('old mode ', 'new mode ')):
            current['mode'] = 'changed'
        elif line.startswith(('Binary files ', 'GIT binary patch')):
            current['binary'] = True
    return files


def problems(files):
    found = []
    main = [f for f in files if f['path'].startswith(MAIN)]
    test = [f for f in files if f['path'].startswith(TEST)]
    for file in files:
        path = file['path']
        if '..' in path.split('/') or not path.endswith('.java') or (file not in main and file not in test):
            found.append(f'`{path}`: 백엔드 Java 코드와 테스트만 고칠 수 있어요.')
            continue
        if file['binary'] or file['mode'] not in (None, '100644'):
            found.append(f'`{path}`: 파일 형식이나 권한을 바꿀 수 없어요.')
        if file['status'] == 'deleted':
            found.append(f'`{path}`: 파일을 지울 수 없어요.')
        if file in main:
            if file['status'] == 'added':
                found.append(f'`{path}`: 새 클래스는 기능 추가라 만들 수 없어요.')
            level, reason = classify_path(path, file['status'], None)
            if level == 'high':
                found.append(f'`{path}`: {reason}이라 사람이 직접 고쳐야 해요.')
            if any(PERMISSION.search(line) for line in file['removed']):
                found.append(f'`{path}`: 로그인, 권한 확인을 지우거나 바꾸는 수정은 사람이 직접 해야 해요.')
        elif any(line.strip() for line in file['removed']):
            found.append(f'`{path}`: 기존 테스트를 고치거나 지울 수 없어요. 새 테스트만 더할 수 있어요.')
        for line in file['added']:
            for pattern, why in FORBIDDEN:
                if pattern.search(line):
                    found.append(f'`{path}`: 버그 수정에 필요 없는 내용이 있어요({why}).')
    size = lambda group: sum(len(f['added']) + len(f['removed']) for f in group)
    if not main:
        found.append('고친 코드가 없어요.')
    if not test:
        found.append('버그를 재현하는 테스트가 없어요.')
    if len(main) > MAX_MAIN_FILES or size(main) > MAX_MAIN_LINES:
        found.append(f'코드 변경이 커요({len(main)}개 파일, {size(main)}줄). {MAX_MAIN_FILES}개 파일, {MAX_MAIN_LINES}줄까지예요.')
    if size(test) > MAX_TEST_LINES:
        found.append(f'테스트 변경이 커요({size(test)}줄). {MAX_TEST_LINES}줄까지예요.')
    return list(dict.fromkeys(found))


def test_classes(files):
    return [f['path'][len(TEST):-len('.java')].replace('/', '.') for f in files if f['path'].startswith(TEST)]


def read_results(folder, classes):
    """바뀐 테스트 클래스의 결과. 통과, 실패한 테스트 이름"""
    passed, failed = set(), set()
    for file in Path(folder).glob('TEST-*.xml'):
        for case in ET.parse(file).getroot().iter('testcase'):
            owner = case.get('classname', '')
            if not any(owner == c or owner.startswith(c + '$') for c in classes):
                continue
            name = f"{owner}.{case.get('name')}"
            if case.find('failure') is not None or case.find('error') is not None:
                failed.add(name)
            elif case.find('skipped') is None:
                passed.add(name)
    return passed, failed


def check_results(step, passed, failed, reproduced):
    if step == 'red':
        return None if failed else '고치기 전 코드에서도 새 테스트가 모두 통과해요. 버그를 재현하지 못했어요.'
    if failed:
        return '고친 뒤에도 실패하는 테스트가 있어요: ' + ', '.join(sorted(failed)[:5])
    missing = set(reproduced) - passed
    return '재현 테스트가 고친 뒤에 실행되지 않았어요: ' + ', '.join(sorted(missing)[:5]) if missing else None


def fail(messages):
    text = '\n'.join(f'- {m}' for m in messages)
    print(text)
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as out:
        out.write('### 버그 수정으로 볼 수 없는 변경\n' + text + '\n')
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as out:
        out.write('reason<<GUARD_END\n' + text + '\nGUARD_END\n')
    return 1


def main(args):
    if args[0] == 'diff':
        try:
            files = parse(Path(args[1]).read_text(encoding='utf-8'))
        except ValueError as error:
            return fail([str(error)])
        found = problems(files)
        if found:
            return fail(found)
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as out:
            out.write('classes=' + ' '.join(test_classes(files)) + '\n')
        return 0
    step, folder = args[1], args[2]
    passed, failed = read_results(folder, os.environ['CLASSES'].split())
    state = Path(os.environ['RUNNER_TEMP']) / 'reproduced.json'
    reproduced = json.loads(state.read_text(encoding='utf-8')) if step == 'green' else []
    problem = check_results(step, passed, failed, reproduced)
    if problem:
        return fail([problem])
    if step == 'red':
        state.write_text(json.dumps(sorted(failed)), encoding='utf-8')
    print(f'{step}: 통과 {len(passed)}개, 실패 {len(failed)}개')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

"""PR 위험도 판정. pr-risk.yml이 부른다.

  classify  바뀐 파일(표준 입력, 한 줄에 JSON 하나)로 위험도와 이유를 정한다
  gate      위험도와 승인(표준 입력, 리뷰 한 줄에 JSON 하나)으로 병합해도 되는지 정한다

새 보안, 결제, 스키마, 배포 경로는 아래 RULES에 추가하고 test_pr_risk.py에 예를 적는다.
"""
import json
import os
import re
import sys
from fnmatch import fnmatchcase

LEVELS = ['low', 'medium', 'high']
JAVA = 'backend/src/main/java/*'

# 위에서부터 처음 맞는 줄을 쓴다. *는 /도 포함한다. 어디에도 맞지 않으면 중간(코드)
RULES = [
    ('high', '로그인, 보안, 결제', [
        f'{JAVA}/security/*', '*Auth*.java', '*OAuth*.java', '*Password*.java', '*Payment*.java',
        '*Toss*.java', '*Credential*.java', '*RoleService.java']),
    ('high', '스터디 쓰기 권한', [f'{JAVA}/algorithm/AlgorithmStudyController.java',
                              f'{JAVA}/algorithm/StudyEditors.java']),
    ('high', '관리자 기능', [f'{JAVA}/controller/*Admin*.java']),
    ('high', '권한으로만 내려 주는 비공개 자료', ['*OwnerDocument*.java', '*PrivateBank*.java']),
    ('entity', '', [f'{JAVA}/entity/*', f'{JAVA}/practice/SpringAttempt.java']),
    ('high', '설계 답안의 DB 스키마와 보관 처리', [f'{JAVA}/chatbot/ArchitectureSubmissions.java']),
    ('high', '서버 시작 때 DB 제약을 고침(스키마)', [f'{JAVA}/config/EnumCheckConstraintSync.java']),
    ('high', '백엔드 설정, 의존성, 이미지', [
        'backend/src/main/resources/application*.yml', 'backend/build.gradle.kts',
        'backend/Dockerfile', 'backend/entrypoint.sh']),
    ('high', '배포, 서버 설정', [
        'deploy/*', 'docker-compose.yml', 'frontend/Dockerfile', 'frontend/nginx/*', 'frontend/vercel.json']),
    ('high', 'CI, 저장소 규칙', ['.github/*']),
    ('high', '화면 의존성', ['frontend/package-lock.json']),
    ('package', '', ['frontend/package.json']),
    ('low', '', [
        '*.md', 'docs/*', 'content/*', 'frontend/src/data/*', 'backend/src/main/resources/content/*',
        'backend/src/main/resources/*-bank.json', 'backend/src/main/resources/newsletter/*',
        'backend/src/test/*', 'frontend/public/*']),
    ('low', '', ['frontend/src/*.css']),  # 화면 모양만. 동작은 그대로고 CI가 빌드를 확인한다
]

# package.json에서 "이름": "node ..." 같은 명령 줄. 라이브러리 버전 줄은 맞지 않는다
SCRIPT_LINE = re.compile(r'^[+-]\s*"[a-z][a-z0-9:-]*":\s*"(node|npm|vite|eslint|npx) [^"]*",?\s*$')


def scripts_only(patch):
    """package.json에서 검사, 빌드 명령만 바뀌었는지. 내용을 받지 못했으면 아니라고 본다"""
    changed = [line for line in (patch or '').splitlines()
               if line[:1] in '+-' and line and not line.startswith(('+++', '---'))]
    return bool(changed) and all(SCRIPT_LINE.match(line) for line in changed)


def classify_path(path, status, patch):
    for level, reason, patterns in RULES:
        if not any(fnmatchcase(path, pattern) for pattern in patterns):
            continue
        if level == 'entity':
            # 새 엔티티는 새 표만 생기고 기존 데이터를 건드리지 않는다
            if status == 'added':
                return 'medium', '새 DB 엔티티(새 표만 생김)'
            return 'high', '기존 DB 엔티티 변경(스키마가 자동으로 바뀜)'
        if level == 'package':
            return ('medium', '검사, 빌드 명령(scripts)만') if scripts_only(patch) else ('high', '화면 의존성')
        return level, reason
    return 'medium', '코드'


def classify(files):
    level, reasons = 'low', []
    for file in files:
        # 이름을 바꾼 파일은 옛 경로도 본다. 보안 파일을 다른 이름으로 옮겨도 위험도가 낮아지지 않게
        paths = [file['filename']] + ([file['previous_filename']] if file.get('previous_filename') else [])
        for path in paths:
            found, reason = classify_path(path, file['status'], file.get('patch'))
            if found != 'low':
                reasons.append(f'- `{path}` {reason}')
            level = max(level, found, key=LEVELS.index)
    return level, reasons


def approvers(reviews, author):
    """사람별 마지막 리뷰(댓글만 단 리뷰는 뺌)가 승인인 사람. 작성자 자신은 뺀다"""
    last = {}
    for review in reviews:
        if review['state'] != 'COMMENTED' and review['login'] != author:
            last[review['login']] = review['state']
    return sorted(login for login, state in last.items() if state == 'APPROVED')


def gate(base, head, author, owner, level, approved):
    if base == 'master':
        if head == 'dev':
            return True, f'dev → master 운영 배포 PR이에요. 병합은 관리자({owner})만 할 수 있어요.'
        return False, 'master에는 dev에서 오는 PR만 받아요. 작업 브랜치는 dev로 PR을 올려 주세요.'
    if level == 'low':
        return True, '낮은 위험도라 CI가 통과하면 자동 병합돼요.'
    if level == 'medium':
        if author == owner:
            return True, '저장소 주인이 올린 중간 위험도 PR이라 CI가 통과하면 dev로 자동 병합돼요.'
        if owner in approved:
            return True, f'{owner} 님이 승인해서 병합할 수 있어요.'
        return False, f'중간 위험도라 {owner} 님의 승인이 필요해요.'
    # dev는 스테이징이고 운영(master) 병합은 관리자만 하므로, 주인의 PR은 CI를 믿고 먼저 병합한 뒤 팀원이 읽고 질문한다
    if author == owner:
        return True, "저장소 주인이 올린 높은 위험도 PR이라 CI가 통과하면 dev로 자동 병합돼요. 병합 뒤 팀원이 읽어 보는 '사후 리뷰' 대상이에요."
    if approved:
        return True, f'작성자가 아닌 승인 {len(approved)}명이 있어 병합할 수 있어요.'
    return False, '높은 위험도라 작성자가 아닌 사람 1명의 승인이 반드시 필요해요.'


def append(name, text):
    with open(os.environ[name], 'a', encoding='utf-8') as out:
        out.write(text + '\n')


def main(command):
    env = os.environ
    rows = [json.loads(line) for line in sys.stdin if line.strip()]
    if command == 'classify':
        if not rows:
            print('::error::바뀐 파일 목록을 받지 못해 위험도를 정할 수 없어요.')
            return 1
        level, reasons = classify(rows)
        if env['BASE'] == 'master':
            level = 'high'
            reasons.insert(0, f"- 운영 배포(`{env['HEAD']}` → `master`)")
        append('GITHUB_OUTPUT', f'level={level}')
        listed = reasons[:20] + ([f'- 그 밖에 {len(reasons) - 20}개'] if len(reasons) > 20 else [])
        append('GITHUB_STEP_SUMMARY', '\n'.join(
            [f'## PR 위험도: {level}', '', '**판정 이유**', *(listed or ['- 문서, 데이터, 테스트만 바뀜']), '']))
        print(f'위험도: {level}', *reasons, sep='\n')
        return 0
    approved = approvers(rows, env['AUTHOR'])
    ok, why = gate(env['BASE'], env['HEAD'], env['AUTHOR'], env['OWNER'], env['LEVEL'], approved)
    append('GITHUB_OUTPUT', f'ok={str(ok).lower()}')
    append('GITHUB_STEP_SUMMARY', f"{why}\n\n승인한 사람: {', '.join(approved) or '없음'}")
    print(why)
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))

// 알고리즘 스터디를 주차별, 사람별로 나누는 규칙과 숨긴 주소를 확인한다(이름은 예시 값, 네트워크는 쓰지 않는다)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { everyoneSolved, defaultStudyWeek, fromCode, groupByWeek, dropCode, keepSharedCode, peopleOf, problemWeeks, semesterOf, studySemesterProgress, progressOf, safeUrl, sharedCode, shortCode, solvedCount, startLanguage, storeCode, storedCode, studyLink, studyMarkdown, weekLabel, STUDY_PATH } from '../src/algorithmStudy.ts';
import { seoFor, sitemapPaths } from '../src/seo.ts';
import { visibleStudyCodes } from '../src/algorithmStudy.ts';

const problem = (id, weeks, solved = []) => ({ id, title: id, url: null, level: null, weeks, solved, written: solved });
const problems = [
  problem('p1', ['week3'], ['가', '나', '전']),
  problem('p2', ['WEEK 10', '라이브코테'], ['가']),
  problem('p3', []),
  problem('p4', ['Week 3', '3주차', 'week2'], ['전']),
];
assert.deepEqual(groupByWeek(problems).map(g => [g.week, g.problems.map(p => p.id)]),
  [['10주차', ['p2']], ['3주차', ['p1', 'p4']], ['2주차', ['p4']], ['라이브코테', ['p2']], ['기타', ['p3']]], '최근 주차부터, 이름만 있는 묶음과 기타는 뒤');
assert.deepEqual(['week3', 'WEEK5', 'week 07', '2주차', '라이브코테', '2차 week'].map(weekLabel), ['3주차', '5주차', '7주차', '2주차', '라이브코테', '2차 week']);
assert.deepEqual(problemWeeks({ weeks: ['week3', 'WEEK 3', ' '] }), ['3주차'], '같은 주차를 두 번 세지 않는다');
assert.deepEqual(problemWeeks({ weeks: [] }), ['기타']);

const scheduled = [problem('last', ['week17']), problem('current', ['week18']), problem('next', ['week19']), problem('later', ['week25'])];
assert.equal(defaultStudyWeek(scheduled, Date.parse('2027-01-04T23:59:59+09:00')), '18주차');
assert.equal(defaultStudyWeek(scheduled, Date.parse('2027-01-05T00:00:00+09:00')), '19주차');
assert.equal(defaultStudyWeek(scheduled, Date.parse('2027-01-12T00:00:00+09:00')), '19주차');
assert.equal(defaultStudyWeek(scheduled.slice(2), Date.parse('2027-01-04T23:59:59+09:00')), undefined);

const members = ['가', '나'];
assert.deepEqual(problems.map(p => solvedCount(p, members)), [2, 1, 0, 0], '그만둔 사람은 세지 않는다');
assert.deepEqual(problems.map(p => everyoneSolved(p, members)), [true, false, false, false]);
assert.equal(everyoneSolved(problems[0], []), false);
assert.deepEqual(peopleOf(members, problems[0].solved), ['가', '나', '전'], '그만둔 사람은 뒤에 보인다');

assert.deepEqual(progressOf({ problems, starts: { 가: 3 } }, '가'), { start: 3, total: 4, solved: 2, before: 0, rate: 50 });
assert.deepEqual(progressOf({ problems, starts: { 나: 5 } }, '나'), { start: 5, total: 2, solved: 0, before: 1, rate: 0 }, '시작 전 주차를 나중에 푼 것은 비율에 넣지 않는다');
assert.deepEqual(progressOf({ problems }, '전'), { start: 2, total: 4, solved: 2, before: 0, rate: 50 }, '적혀 있지 않으면 처음 푼 주차부터');
assert.equal(progressOf({ problems }, '새 사람').start, null);
assert.deepEqual([[], ['17주차'], ['Week 18'], ['19주차'], ['17주차', '18주차']].map(weeks => semesterOf({ weeks })), [1, 1, 2, 2, 2]);
assert.deepEqual(studySemesterProgress([problem('a', ['18주차']), problem('b', ['18주차'], ['가'])], '가'), { solved: 1, total: 2, rate: 50 });
assert.deepEqual(studySemesterProgress([problem('a', ['18주차'])], '새 사람'), { solved: 0, total: 1, rate: 0 });
assert.equal(new URLSearchParams(studyLink({ semester: 1 }).split('?')[1]).get('s'), '1');

const code = (language, text) => ({ id: 'c', language, text, label: '' });
const codeBlocks = ['', '예제 입력 1', '예제 출력', 'Sample Output 2:', '입출력 처리'].map(label => ({ ...code('java', '내용'), label }));
assert.deepEqual(visibleStudyCodes(codeBlocks).map(block => block.label), ['', '입출력 처리']);
assert.equal(codeBlocks.length, 5);
const solutionBody = 'class Solution {\r\n    // 실제 풀이\r\n}';
const generated = code('java', solutionBody + '\r\n\r\n// ---- 입출력 코드 ----\r\nclass Main { int __cib_n; }');
const handwritten = code('java', solutionBody + '\n// ---- 입출력 코드 ----\nclass Main { int n; }');
assert.deepEqual(visibleStudyCodes([generated, handwritten]), [{ ...generated, text: solutionBody }, handwritten]);
assert.match(generated.text, /__cib_n/);
assert.deepEqual([undefined, code('javascript', ' \n'), code('javascript', 'x'), code('python', '')].map(startLanguage), ['java', 'java', 'javascript', 'python']);
assert.equal(studyMarkdown('a\n---\n```\n---\nb\n```'), 'a  \n\n---\n```\n---\nb\n```', '코드 칸 안은 그대로 둔다');
assert.equal(safeUrl('javascript:alert(1)'), null);
assert.equal(safeUrl('https://example.com/1'), 'https://example.com/1');

// 숨긴 주소
assert.match(STUDY_PATH, /^\/x\/[0-9a-f]{32}$/);
assert.deepEqual(['#1234', '#a%21b-c', '', '#', '#12', '#한글코드', '#%'].map(sharedCode), ['1234', 'a!b-c', '', '', '', '', '']);
for (const path of ['/algorithm', '/x/a83d5e07c1', studyLink({})]) assert.equal(seoFor(path).index, false);
const link = studyLink({ week: '3주차', who: 'member-name', problem: 'problem-1' });
assert.doesNotMatch(decodeURIComponent(link), /algorithm|member|problem|week|who|주차/, '주소에 화면 이름, 회원, 문제가 드러난다');
const query = new URLSearchParams(link.split('?')[1]);
assert.deepEqual([...query.keys()], ['p', 'w', 'm']);
assert.equal(fromCode(query.get('m'), ['x', 'member-name']), 'member-name');
assert.equal(fromCode('nope', ['x']), '');
const codes = Array.from({ length: 3000 }, (_, i) => shortCode(`problem/${i + 40000}`));
assert.equal(new Set(codes).size, codes.length, '짧은 코드가 겹친다');
assert.equal(seoFor('/algo').index, true, '기존 /algo는 그대로 검색에 연다');
for (const path of ['/algorithm', '/x/a83d5e07c1', STUDY_PATH]) assert.ok(!sitemapPaths().includes(path));
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(!app.includes('path="algorithm"') && ['rhino', 'x/a83d5e07c1'].every(path => app.includes(`path="${path}" element={<AlgorithmStudyRedirect />}`)) && app.includes("path={STUDY_PATH.slice(1)}") && app.includes("to={STUDY_PATH + search + hash} replace"), '공유 링크만 기존 주소에서 연결한다');
// 링크로 온 코드는 쓰던 코드를 덮지 않고, 쓰던 코드가 틀렸을 때만 쓴다
const kept = new Map();
globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) };
keepSharedCode('first');
assert.equal(storedCode(), 'first');
storeCode('first');
keepSharedCode('other');
assert.equal(storedCode(), 'first', '링크를 열어도 쓰던 코드가 남는다');
dropCode('first');
assert.equal(storedCode(), 'other');
storeCode('other');
assert.equal(kept.size, 1);
dropCode('other');
assert.equal(storedCode(), '');

console.log('Algorithm study passed: weeks, counts, languages, markdown, hidden links, noindex.');

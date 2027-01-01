// 알고리즘 스터디 화면의 규칙. 원본은 노션이고, 서버(/algorithm)가 읽어 둔 내용을 받아 주차별, 사람별로 나눈다.
export interface StudyProblem {
  id: string; title: string; url: string | null; level: string | null;
  weeks: string[]; solved: string[]; written: string[];
}
export interface Study { version: number; editable: boolean; solutionEditable?: boolean; members: string[]; problems: StudyProblem[]; starts?: Record<string, number> }
export interface StudyCode { id: string; language: string; text: string; label: string }

export function visibleStudyCodes(codes: StudyCode[] = []) {
  const example = /^(?:(?:예제|예시)\s*(?:입력|출력|입출력)|(?:입력|출력|입출력)\s*(?:예제|예시|예)|(?:sample|example)\s+(?:input|output))(?:\s*\d+)?\s*[:：]?$/iu;
  return codes.filter(code => !example.test(code.label.trim())).map(code => {
    const marker = /^[\t ]*\/\/[\t ]*----[\t ]+입출력 코드[\t ]+----[\t ]*\r?$/m.exec(code.text);
    if (!marker || !/\b__cib_\w+/.test(code.text.slice(marker.index + marker[0].length))) return code;
    return { ...code, text: code.text.slice(0, marker.index).trimEnd() };
  }).filter(code => code.text.trim());
}
export interface StudySolution {
  member: string; solved: boolean; base: string; strategy: string; codes: StudyCode[]; retro: string; retroEditable: boolean;
  syncState?: "synced" | "local";
  result: string | null; timeSpent: string | null; complexity: string | null;
}
export interface StudyDetail { version: number; id: string; title: string; url: string | null; solutions: StudySolution[] }
// 저장할 때 보내는 내용. base는 고치기 시작한 내용의 표시라, 그사이 노션이 바뀌었으면 서버가 알려 준다
export interface StudyEdit { member: string; codeId: string | null; code: string; language: string; retro: string | null; base: string | null }

// 코드에 달린 리뷰. line과 quote는 고른 줄과 그때의 내용이고, stale은 AI가 본 뒤 코드가 바뀌었다는 뜻
export interface StudyReview {
  id: number; member: string; codeId: string; line: number | null; quote: string | null; author: string | null; ai: boolean; stale: boolean;
  removable: boolean; body: string; createdAt: string;
}

export const NO_WEEK = '기타';
export const LANGUAGES = ['java', 'python', 'javascript', 'typescript', 'c++', 'c', 'c#', 'kotlin', 'sql', 'plain text'];

const weekNumber = (label: string) => Number(label.match(/^(\d+)주차$/)?.[1] ?? -1);
// 노션에는 "week3", "WEEK 5", "3주차"처럼 섞여 있다. 숫자가 있는 주차만 한 모양으로 맞춘다
export function weekLabel(raw: string) {
  const found = raw.trim().match(/^(?:week[\s_-]*(\d+)|(\d+)\s*주차)$/i);
  return found ? `${Number(found[1] ?? found[2])}주차` : raw.trim();
}
export function problemWeeks(problem: Pick<StudyProblem, 'weeks'>): string[] {
  const weeks = [...new Set(problem.weeks.map(weekLabel).filter(Boolean))];
  return weeks.length ? weeks : [NO_WEEK];
}
// 최근 주차부터, 숫자가 없는 이름은 그 뒤, 주차가 없는 문제는 맨 끝
export type StudySemester = 1 | 2;
export const SECOND_SEMESTER_WEEK = 18;

export function semesterOf(problem: Pick<StudyProblem, 'weeks'>): StudySemester {
  return problemWeeks(problem).some(week => weekNumber(week) >= SECOND_SEMESTER_WEEK) ? 2 : 1;
}

export function attendsWeek(week: string, start = 1) {
  const number = weekNumber(week);
  return number < 0 || number >= start;
}

export function attendsProblem(problem: StudyProblem, start = 1) {
  return problemWeeks(problem).some(week => attendsWeek(week, start));
}

export function studySemesterProgress(problems: StudyProblem[], member: string) {
  const solved = problems.filter(problem => problem.solved.includes(member)).length;
  return { solved, total: problems.length, rate: percentSolved(solved, problems.length) };
}

export const percentSolved = (solved: number, total: number) => total ? Math.round(solved / total * 100) : 0;

export function compareWeeks(a: string, b: string) {
  return Number(a === NO_WEEK) - Number(b === NO_WEEK) || weekNumber(b) - weekNumber(a) || a.localeCompare(b, 'ko');
}
export function groupByWeek(problems: StudyProblem[]) {
  const groups = new Map<string, StudyProblem[]>();
  for (const problem of problems) for (const week of problemWeeks(problem)) groups.set(week, [...(groups.get(week) || []), problem]);
  return [...groups].sort(([a], [b]) => compareWeeks(a, b)).map(([week, list]) => ({ week, problems: list }));
}

// 주차는 한국 시간 화요일 자정에 바뀐다. 주차가 비어 있으면 바로 앞의 등록 주차를 보여 준다.
const WEEK_LENGTH_MS = 7 * 24 * 60 * 60 * 1000;
const SEMESTER_START = Date.parse('2026-12-29T00:00:00+09:00');

export function defaultStudyWeek(problems: StudyProblem[], now = Date.now()) {
  const current = SECOND_SEMESTER_WEEK + Math.floor((now - SEMESTER_START) / WEEK_LENGTH_MS);
  return groupByWeek(problems).find(({ week }) => {
    const number = weekNumber(week);
    return number > 0 && number <= current;
  })?.week;
}

// 사람마다 시작한 주차가 달라서, 그 주차부터 나온 문제로만 비율을 센다. 앞 주차를 나중에 푼 것은 before로 따로 센다.
// 시작한 주차가 적혀 있지 않은 사람은 처음 푼 주차로 본다. 주차가 없는 문제는 모두에게 넣는다
export function progressOf({ problems, starts }: Pick<Study, 'problems' | 'starts'>, name: string) {
  const numbers = (p: StudyProblem) => problemWeeks(p).map(weekNumber).filter(n => n >= 0);
  const mine = problems.filter(p => p.solved.includes(name));
  const start = starts?.[name] ?? mine.flatMap(numbers).reduce((a, b) => Math.min(a, b), Infinity);
  const since = problems.filter(p => { const own = numbers(p); return !own.length || Math.max(...own) >= start; });
  const solved = since.filter(p => p.solved.includes(name)).length;
  return { start: Number.isFinite(start) ? start : null, total: since.length, solved, before: mine.length - solved, rate: since.length ? Math.round(solved / since.length * 100) : 0 };
}

// 지금 하는 사람만 센다. 그만둔 사람의 풀이는 보여 주되 "4/6명"에는 넣지 않는다
export const solvedCount = (problem: StudyProblem, members: string[]) => members.filter(m => problem.solved.includes(m)).length;
export const everyoneSolved = (problem: StudyProblem, members: string[]) => members.length > 0 && solvedCount(problem, members) === members.length;
export const peopleOf = (members: string[], others: string[]) => [...new Set([...members, ...others])];

// 노션 템플릿의 빈 코드 칸은 언어가 javascript로 적혀 있어서, 비어 있으면 java로 시작한다
export const startLanguage = (code?: StudyCode) => (!code || (!code.text.trim() && code.language === 'javascript') ? 'java' : code.language);

// 노션은 줄마다 다른 문단이라 줄바꿈을 그대로 살린다. 글 바로 밑의 ---가 제목으로 바뀌지 않게 한 줄 띄운다
export function studyMarkdown(text: string) {
  let fenced = false;
  return text.split('\n').map(line => {
    if (/^\s*```/.test(line)) { fenced = !fenced; return line; }
    if (fenced) return line;
    return line.trim() === '---' ? `\n${line}` : `${line}  `;
  }).join('\n');
}

const PLATFORMS: [string, RegExp, RegExp, RegExp][] = [
  ['programmers', /programmers\.co\.kr/, /lessons\/(\d+)/, /^(?:\[[^\]]*\]\s*)?(?:PG|프로그래머스)[\s_]/i],
  ['swea', /swexpertacademy\.com/, /$^/, /^(?:\[[^\]]*\]\s*)?(?:SWEA)[\s_]/i],
  ['boj', /acmicpc\.net/, /problem\/(\d+)/, /^(?:BOJ|백준)[\s_]/i],
  ['codetree', /codetree\.ai/, /$^/, /$^/],
];
// 문제 링크로 플랫폼과 번호를 알아낸다. 링크가 없으면 제목 앞의 이름을 본다. SWEA는 번호가 제목에만 있다
export function platformOf({ url, title }: Pick<StudyProblem, 'url' | 'title'>) {
  const found = PLATFORMS.find(([, , , name]) => name.test(title)) || PLATFORMS.find(([, host]) => host.test(url || ''));
  if (!found) return { name: '', number: '' };
  return { name: found[0], number: url?.match(found[2])?.[1] || (found[0] === 'swea' || found[0] === 'boj' ? title.match(/\d{4,5}/)?.[0] : '') || '' };
}
// 표에서는 플랫폼과 번호 칸이 따로 있으니 제목에서 겹치는 앞머리를 뺀다
export function cleanTitle(problem: Pick<StudyProblem, 'url' | 'title'>) {
  const { number } = platformOf(problem);
  let title = problem.title.trim().replace(/^\[DAY\s*\d+\]\s*/i, '').replace(/^(?:PG|SWEA|BOJ|백준|프로그래머스)[\s_]+/i, '');
  if (number) title = title.replace(new RegExp(`^${number}[\\s._]*`), '').replace(new RegExp(`\\s+${number}$`), '');
  return title.replace(/_/g, ' ').trim() || problem.title;
}
// 동그라미 안에 들어갈 이름. 세 글자 이름은 성을 뺀다
export const shortName = (name: string) => (/^[가-힣]{3,4}$/.test(name) ? name.slice(1) : name).slice(0, 3);

export const safeUrl = (url?: string | null) => (url && /^https?:\/\//.test(url) ? url : null);

// 주소창에 문제 이름, 회원 이름이 드러나지 않게 짧은 코드로 바꿔 쿼리에 넣는다(숨기는 용도일 뿐 접근을 막지는 않는다)
export const STUDY_PATH = '/x/66ccd2c40969bf0844c626856f3f1d26';
export function shortCode(value: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
export function studyLink({ week = '', who = '', problem = '', people = false, semester }: { week?: string; who?: string; problem?: string; people?: boolean; semester?: StudySemester }) {
  const q = new URLSearchParams();
  if (problem) q.set('p', shortCode(problem));
  if (week) q.set('w', shortCode(week));
  if (who) q.set('m', shortCode(who));
  if (people) q.set('v', '1');
  if (semester) q.set('s', String(semester));
  return q.size ? `${STUDY_PATH}?${q}` : STUDY_PATH;
}
export const fromCode = (code: string | null, values: string[]) => (code && values.find(v => shortCode(v) === code)) || '';

// 스터디원이 편집 코드를 치지 않게 주는 링크의 # 뒤. 이 부분은 서버로 가지 않아 접속 기록에 남지 않는다
export function sharedCode(hash: string) {
  try {
    const code = decodeURIComponent(hash.slice(1));
    return /^[\x21-\x7e]{4,64}$/.test(code) ? code : '';
  } catch { return ''; }
}

// 맞게 넣은 편집 코드는 이 기기에 기억한다. 링크로 온 코드는 아직 맞는지 몰라서, 쓰던 코드가 있으면 따로 두었다가 쓰던 것이 틀렸을 때만 쓴다
const CODE_KEY = 'study-edit-code', LINK_KEY = 'study-link-code';
export const storedCode = () => { try { return localStorage.getItem(CODE_KEY) || localStorage.getItem(LINK_KEY) || ''; } catch { return ''; } };
export function storeCode(code: string) {
  try {
    localStorage.setItem(CODE_KEY, code);
    if (localStorage.getItem(LINK_KEY) === code) localStorage.removeItem(LINK_KEY);
  } catch { /* 저장이 막힌 브라우저에서는 매번 묻는다 */ }
}
export function keepSharedCode(code: string) {
  try { if (localStorage.getItem(CODE_KEY) !== code) localStorage.setItem(LINK_KEY, code); } catch { /* 위와 같다 */ }
}
/** 틀린 코드만 지운다 */
export function dropCode(code: string) {
  try { for (const key of [CODE_KEY, LINK_KEY]) if (localStorage.getItem(key) === code) localStorage.removeItem(key); } catch { /* 위와 같다 */ }
}

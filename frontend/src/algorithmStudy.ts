// 알고리즘 스터디 저장소가 만들어 둔 공개 묶음을 화면에서 바로 읽는다.
// 풀이와 이름을 이 저장소에 복사하지 않아서, 스터디 저장소가 새로 묶으면 여기에도 그대로 보인다(GitHub 캐시 5분).
export const STUDY_REPO = 'https://github.com/AnChanUng/SSAFY_16th_Algorithm';
export const STUDY_BUNDLE = 'https://raw.githubusercontent.com/AnChanUng/SSAFY_16th_Algorithm/main/site/data/bundle.js';

export interface StudyReview { verdict?: string; tags?: string[]; complexity?: { time?: string; space?: string }; body?: string }
export interface StudyEntry {
  author: string; authorName: string; week: number | null; variant: string | null;
  source: string; lines: number; code: string; review: StudyReview | null; committedAt: string; alts?: StudyEntry[];
}
export interface StudyReference { refId: string; sourceTitle: string; url: string; note: string; code: string }
export interface StudyProblem {
  key: string; platform: string; problemId: string; title: string; url: string | null;
  weeks: number[]; entries: StudyEntry[]; references?: StudyReference[];
}
export interface Study {
  generatedAt: string;
  authors: { id: string; displayName: string; active: boolean }[];
  tags: { id: string; label: string }[];
  problems: StudyProblem[];
}

// 회차 폴더가 아니라 PCCP 폴더에 올린 풀이는 week가 비어 있다
export const NO_WEEK = 'pccp';
export const PLATFORMS: Record<string, string> = { programmers: '프로그래머스', swea: 'SWEA', boj: '백준' };
export const VERDICTS: Record<string, string> = { good: '좋아요', 'needs-fix': '고칠 점 있음', wrong: '오답', unattempted: '미완성' };

// 파일은 `window.STUDY_DATA = {...};` 한 줄이다. 실행하지 않고 JSON만 떼어 읽는다
export function parseStudy(text: string): Study {
  const from = text.indexOf('{'), to = text.lastIndexOf('}');
  if (!/^\s*window\.STUDY_DATA\s*=/.test(text) || from < 0 || to < from) throw new Error('study bundle');
  const data = JSON.parse(text.slice(from, to + 1));
  if (!Array.isArray(data?.problems) || !Array.isArray(data?.authors)) throw new Error('study bundle');
  return data;
}

let cached: Promise<Study> | null = null;
export function loadStudy(): Promise<Study> {
  cached ??= fetch(STUDY_BUNDLE, { credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then(res => (res.ok ? res.text() : Promise.reject(new Error('load'))))
    .then(parseStudy)
    .catch(error => { cached = null; throw error; });
  return cached;
}

const weekOf = (entry: StudyEntry) => (entry.week == null ? NO_WEEK : String(entry.week));

// 그 문제를 푼 회차. 사람마다 회차가 다를 수 있고, 다시 푼 파일(alts)의 회차도 센다
export function problemWeeks(problem: StudyProblem): string[] {
  return [...new Set(problem.entries.flatMap(e => [e, ...(e.alts || [])]).map(weekOf))].sort(compareWeeks);
}
export function compareWeeks(a: string, b: string) {
  return (a === NO_WEEK ? Infinity : Number(a)) - (b === NO_WEEK ? Infinity : Number(b)) || 0;
}
export const weekLabel = (week: string) => (week === NO_WEEK ? 'PCCP' : `${week}주차`);

// 주차별 묶음. who를 고르면 그 사람이 그 주차에 푼 문제만 남긴다
export function groupByWeek(study: Study, who = '') {
  const groups = new Map<string, StudyProblem[]>();
  for (const problem of study.problems) {
    const scope = who ? { ...problem, entries: problem.entries.filter(e => e.author === who) } : problem;
    for (const week of problemWeeks(scope)) groups.set(week, [...(groups.get(week) || []), problem]);
  }
  return [...groups].sort(([a], [b]) => compareWeeks(a, b)).map(([week, problems]) => ({ week, problems }));
}

export const safeUrl = (url?: string | null) => (url && /^https:\/\//.test(url) ? url : null);
export const sourceUrl = (source: string) => `${STUDY_REPO}/blob/main/${source.split('/').map(encodeURIComponent).join('/')}`;

// 주소창에 문제 이름, 회원 이름이 드러나지 않게 짧은 코드로 바꿔 쿼리에 넣는다(숨기는 용도일 뿐 접근을 막지는 않는다)
export const STUDY_PATH = '/x/a83d5e07c1';
export function shortCode(value: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
export function studyLink({ week = '', who = '', problem = '' }: { week?: string; who?: string; problem?: string }) {
  const q = new URLSearchParams();
  if (problem) q.set('p', shortCode(problem));
  if (week) q.set('w', shortCode(week));
  if (who) q.set('m', shortCode(who));
  return q.size ? `${STUDY_PATH}?${q}` : STUDY_PATH;
}
export const fromCode = (code: string | null, values: string[]) => (code && values.find(v => shortCode(v) === code)) || '';

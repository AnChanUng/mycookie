import { COMPANIES, EXAM_CATEGORIES, companyPath } from '../../data/examQuestions';

// 관리자 탭이 함께 쓰는 이름표와 글자 모양
export const MODES: Record<string, string> = { exam: '모의고사', set: '회차별 모의고사', unit: '단원별 문제집', practice: '영역별 연습', wrong: '오답 다시 풀기', marked: '북마크 다시 풀기', cpp: 'C++ 문제집', recall: '응시 후기 복원 문제' };

const PAGE_NAMES: Record<string, string> = {
  '/': '홈', '/exam': '기업별 기출문제', '/computer-general': '컴퓨터일반', '/topics': '주제별 통합', '/algo': '코테 풀이', '/duel': '대결', '/calc': '계산 문제 무한 연습', '/major': '필기이론',
  '/major-exam': '필기이론 문제', '/stats': '통계', '/search': '문제 검색', '/ncs': 'NCS', '/interview': '면접 연습', '/technical-interview': '기술면접 준비', '/ssafy': 'SSAFY',
  ...Object.fromEntries(EXAM_CATEGORIES.map(c => [`/exam/category/${c.key}`, `기업별 기출, ${c.name}`])),
  ...Object.fromEntries(COMPANIES.map(c => [companyPath(c), c.name])),
};
// 내린 홈 코너(멘탈 기르기 · 오늘의 운세)의 예전 클릭 기록을 "최근 활동"에서 이름으로 보여 준다
export const CORNERS: Record<string, string> = { '/fun/mental': '🧘 멘탈 기르기', '/fun/fortune': '🔮 오늘의 운세' };
const CORNER_BUTTONS: Record<string, Record<string, string>> = {
  '/fun/mental': { open: '열기', pass: '합격 맛보기', fail: '탈락 맛보기', comfort: '떨어졌을 때 보시오' },
  '/fun/fortune': { open: '열기', view: '생일 넣고 운세 보기' },
};
export const cornerButton = (path: string, detail: string | null) => CORNER_BUTTONS[path]?.[detail] || detail || '';

export const pageName = (path: string) => PAGE_NAMES[path] || path;
export const companyName = (key: string) => COMPANIES.find(c => c.key === key)?.name || key;

const p2 = (n: number) => String(n).padStart(2, '0');
export const fmtAt = (iso: string | null) => {
  if (!iso) return '–';
  const d = new Date(iso);
  return `${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
export const fmtClock = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;

export const fmtDur = (s: number | null) => (s == null ? '–' : s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`);
export const fmtUptime = (s: number) => {
  if (s >= 86400) return `${Math.floor(s / 86400)}일 ${Math.floor(s % 86400 / 3600)}시간`;
  if (s >= 3600) return `${Math.floor(s / 3600)}시간 ${Math.floor(s % 3600 / 60)}분`;
  return fmtDur(s);
};
export const count = (n: number | null) => Number(n || 0).toLocaleString('ko-KR');
export const pct = (score: number, total: number) => (total ? Math.round(score / total * 100) : null);

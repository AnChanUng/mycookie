// 메뉴 첫 화면 표가 읽는 문제은행 기록. 각 문제은행이 이 브라우저에 쓰는 exam-progress:키를 읽기만 한다
// 문제은행 하나의 풀이 기록. 이 화면이 읽는 칸만 적는다
export interface ProgressHistory { mode?: string; sec?: string; score: number; total: number }
export interface BankProgress { history?: ProgressHistory[] }

export function readProgress(bank: string): BankProgress | null {
  try { return JSON.parse(localStorage.getItem(`exam-progress:${bank}`) || 'null'); } catch { return null; }
}

// 최근 모의고사 점수와 응시 횟수. 모의고사를 본 적이 없으면 null
export function recentScore(bank: string): { pct: number; tries: number } | null {
  const exams = (readProgress(bank)?.history || []).filter(h => (h.mode === 'exam' || h.mode === 'set') && h.total > 0);
  const last = exams.at(-1);
  return last ? { pct: Math.round(last.score / last.total * 100), tries: exams.length } : null;
}

// 한 번이라도 풀어 본 문제집인지(연습만 했어도 센다)
export const touched = (bank: string): boolean => (readProgress(bank)?.history || []).length > 0;

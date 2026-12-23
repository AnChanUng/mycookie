// 메뉴 첫 화면 표가 읽는 문제은행 기록. 각 문제은행이 이 브라우저에 쓰는 exam-progress:키를 읽기만 한다
// 문제은행 하나의 풀이 기록. 이 화면이 읽는 칸만 적는다
export interface ProgressHistory { mode?: string; sec?: string; score: number; total: number }
export interface BankProgress { history?: ProgressHistory[] }

export function readProgress(bank: string): BankProgress | null {
  try { return JSON.parse(localStorage.getItem(`exam-progress:${bank}`) || 'null'); } catch { return null; }
}

// 문제집에서 시험 한 번에 나오는 문제 수. 회차 시험은 그 회차, 모의고사는 뽑는 수(없으면 전체)다
type ExamBank = { questions?: { set?: string }[]; draw?: Record<string, number> };
export function examSize(bank: ExamBank, h: { mode?: string; sec?: string }): number {
  if (h.mode === 'set') return (bank.questions || []).filter(q => q.set === h.sec).length;
  if (h.mode !== 'exam') return 0;
  return bank.draw ? Object.values(bank.draw).reduce((n, c) => n + c, 0) : (bank.questions || []).length;
}

// 점수(%). 예전에는 중간에 그만두면 답한 문제만 세어 저장했으므로, 시험의 문제 수보다 적으면 시험의 문제 수로 나눈다
export const scorePct = (h: ProgressHistory, size = 0): number => Math.round(h.score / Math.max(h.total, size) * 100);

// 최근 모의고사 점수와 응시 횟수. 모의고사를 본 적이 없으면 null. sizeOf는 그 시험의 문제 수
export function recentScore(bank: string, sizeOf: (h: ProgressHistory) => number): { pct: number; tries: number } | null {
  const exams = (readProgress(bank)?.history || []).filter(h => (h.mode === 'exam' || h.mode === 'set') && h.total > 0);
  const last = exams.at(-1);
  return last ? { pct: scorePct(last, sizeOf(last)), tries: exams.length } : null;
}

// 한 번이라도 풀어 본 문제집인지(연습만 했어도 센다)
export const touched = (bank: string): boolean => (readProgress(bank)?.history || []).length > 0;

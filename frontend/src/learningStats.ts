import type { Account, ProgressRecord, QuestionStat } from './types/account';
import type { ExamQuestion, QuestionBank } from './types/question';
import { ACCOUNT_BANKS } from './accountRecords';
import { allQuestions } from './data/examQuestions';
import { CS_NOTES } from './data/csNotes';
import { firstTryRight } from './firstTry';
import { DAILY_BANK } from './dailyPracticeRecords';

// 이 브라우저에 쌓인 학습 기록(문제은행 · 학습 메일 문제 · 전공노트)을 한 번에 요약한다. 내 학습 · 메인 화면이 같이 쓴다.
// 저장 형식은 바꾸지 않고 읽기만 한다(이용자 데이터 보존)

const DAY = 24 * 60 * 60 * 1000;
const kstDay = (t: number) => Math.floor((t + 9 * 60 * 60 * 1000) / DAY); // 한국 날짜 번호

export function readJson<T>(key: string, fallback: T): T {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}

// 내 학습 요약. 내 학습 화면, 헤더의 내 계정 메뉴, 첫 화면이 같이 쓴다
export type LearningSummary = ReturnType<typeof collectLearning>;

export function collectLearning(user?: Account | null) {
  const areas = new Map<string, { name: string; c: number; w: number }>();
  const days = new Set<number>();
  const recent: { id: string; title: string; bank: string; ok: boolean; at: number }[] = [];
  let correct = 0, solved = 0, wrongOpen = 0, week = 0;
  const now = Date.now();
  const add = (key: string, id: string, s: QuestionStat, title: string, bankName: string, areaName: string) => {
    const c = Math.max(0, Number(s?.c) || 0), w = Math.max(0, Number(s?.w) || 0);
    if (!(c + w)) return;
    const right = firstTryRight(s);
    solved++; if (right) correct++;
    if (s.last === 'w') wrongOpen++;
    if (s.at) {
      days.add(kstDay(s.at));
      if (now - s.at < 7 * DAY) week++;
      recent.push({ id: `${key}:${id}`, title, bank: bankName, ok: s.last !== 'w', at: s.at });
    }
    const a = areas.get(areaName) || { name: areaName, c: 0, w: 0 };
    if (right) a.c++; else a.w++;
    areas.set(areaName, a);
  };
  for (const bank of ACCOUNT_BANKS as QuestionBank[]) {
    const stats = readJson<ProgressRecord>(`exam-progress:${bank.key}`, {})?.stats || {};
    if (!Object.keys(stats).length) continue;
    const byId = new Map(allQuestions(bank).map((q: ExamQuestion): [string, ExamQuestion] => [String(q.id), q]));
    for (const [id, s] of Object.entries(stats)) {
      const q = byId.get(id);
      add(bank.key, id, s, q?.q || `문항 ${id}`, bank.name, bank.sections?.[q?.sec]?.name || q?.topic || '기타');
    }
  }
  // 학습 메일 "오늘 주제 5문제"(/daily/:day)와 첫 화면 복습: 문제가 서버에 있어 기록에 적어 둔 제목과 주제를 쓴다
  for (const [id, s] of Object.entries(readJson<ProgressRecord>(`exam-progress:${DAILY_BANK}`, {})?.stats || {})) {
    add(DAILY_BANK, id, s, s?.title || `학습 메일 문항 ${id}`, '학습 메일', s?.theme || '학습 메일');
  }
  // 오늘(또는 어제)까지 하루도 빠지지 않고 이어진 날 수
  let streak = 0;
  const today = kstDay(now);
  let d = days.has(today) ? today : today - 1;
  while (days.has(d)) { streak++; d--; }

  const weak = [...areas.values()]
    .filter(a => a.c + a.w >= 3)
    .map(a => ({ ...a, rate: Math.round(a.c / (a.c + a.w) * 100) }))
    .sort((x, y) => x.rate - y.rate)
    .slice(0, 4);

  const notes = user ? readJson<Record<string, { done?: boolean }>>(`cs-notes:v1:${user.nickname}`, {}) : {};
  const notesDone = Object.values(notes || {}).filter(v => v?.done).length;

  recent.sort((a, b) => b.at - a.at);
  return {
    correct, solved, wrongOpen, week, streak,
    rate: solved ? Math.round(correct / solved * 100) : null,
    weak, recent: recent.slice(0, 5), notesDone,
  };
}


export const NOTES_TOTAL = CS_NOTES.reduce((n, s) => n + (s.items?.length || 0), 0);

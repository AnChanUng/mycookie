import type { AccountRecords } from './accountRecords';
import type { HistoryRow, Marks, ProgressData, ProgressRecord, Stats } from './types/account';
import type { ExamQuestion, QuestionBank, Sections } from './types/question';
import { ACCOUNT_BANKS } from './accountRecords';
import { allQuestions } from './data/examQuestions';

// 문제집마다 다른 영역 키를 과목 이름으로 맞춰 묶는다(오답노트와 같은 기준)
export const areaName = (bank: Pick<QuestionBank, 'sections'>, q: ExamQuestion): string => bank.sections?.[q.sec]?.name || q.sec || '기타';

// 모아 푸는 문제 번호 → 원래 문제집과 문제 번호
export type RetrySources = Record<string, { bank: string; id: string }>;

// IDs are only unique inside a bank. Keep the original bank/id when combining them.
// 오답노트의 거르기: area(과목 이름)만, open이면 마지막에 틀린 상태인 문제만, limit이면 그만큼 무작위로 뽑는다
export function buildAccountRetry(records: AccountRecords, { area = '', open = false, limit = 0 }: { area?: string; open?: boolean; limit?: number } = {}) {
  let questions: ExamQuestion[] = [];
  const sections: Sections = {}, sources: RetrySources = {}, stats: Stats = {}, marks: Marks = {};
  for (const bank of ACCOUNT_BANKS) {
    const record = records[bank.key] || {};
    for (const q of allQuestions(bank) as ExamQuestion[]) {
      const st = record.stats?.[q.id];
      if (!(Number(st?.w) > 0)) continue;
      if (open && st.last !== 'w') continue;
      if (area && areaName(bank, q) !== area) continue;
      const id = `${bank.key}:${q.id}`;
      if (sources[id]) continue;
      sources[id] = { bank: bank.key, id: q.id };
      questions.push({ ...q, id, sec: bank.key });
      sections[bank.key] = { name: bank.name, short: bank.name, sub: '틀렸던 문제 전체' };
      stats[id] = record.stats[q.id];
      if (record.marks?.[q.id]) marks[id] = record.marks[q.id];
    }
  }
  if (limit > 0 && questions.length > limit) {
    for (let i = questions.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [questions[i], questions[j]] = [questions[j], questions[i]]; }
    questions = questions.slice(0, limit);
  }
  return {
    company: { key: 'account-retry', name: '전체 오답 다시 풀기', questions, sections },
    sources,
    data: { stats, marks, history: [] as HistoryRow[], updatedAt: 0 },
  };
}

// Only write changed answers/bookmarks back; retain unrelated progress and history.
export function updateRetryRecords(records: AccountRecords, sources: RetrySources, previous: ProgressData, next: ProgressData, at: number) {
  const changed: AccountRecords = {};
  for (const [key, source] of Object.entries(sources)) {
    const statChanged = next.stats[key] !== previous.stats[key];
    const markChanged = next.marks[key] !== previous.marks[key];
    if (!statChanged && !markChanged) continue;
    const record = changed[source.bank] || records[source.bank] || {};
    changed[source.bank] = {
      ...record,
      stats: statChanged ? { ...record.stats, [source.id]: next.stats[key] } : record.stats,
      marks: markChanged ? { ...record.marks, [source.id]: next.marks[key] } : record.marks,
      updatedAt: at,
    };
  }
  return changed;
}

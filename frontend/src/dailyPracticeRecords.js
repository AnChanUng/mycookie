// 학습 메일 "오늘 주제 5문제"의 풀이 기록. 오답노트에서 틀린 문제를 다시 보려고 문제 본문까지 이 브라우저에 저장한다.
// 문제는 150개뿐이라 작고, 같은 문제를 다시 맞히면 오답에서 빠진다
const KEY = 'daily-practice:v1';

// '내 학습'과 계정 동기화가 읽는 문제집 기록(exam-progress:daily)의 이름. 위 기록은 오답노트용 문제 본문을 이 브라우저에만 두고,
// 풀이 횟수는 여기에도 남겨 다른 문제집처럼 로그인한 계정에 올라가게 한다
export const DAILY_BANK = 'daily';

// 문제집 기록의 stats에 한 번 푼 결과를 더한다. 문제 본문은 서버 데이터라 화면에 보일 제목과 주제만 같이 적는다
export function recordDailyStat(stats, day, index, theme, title, correct, at = Date.now()) {
  const id = `${day}.${index}`;
  const prev = stats?.[id] || {};
  return {
    ...(stats || {}),
    [id]: {
      c: (Number(prev.c) || 0) + (correct ? 1 : 0),
      w: (Number(prev.w) || 0) + (correct ? 0 : 1),
      last: correct ? 'r' : 'w',
      at,
      theme,
      title,
    },
  };
}

function read(storage) {
  try {
    const parsed = JSON.parse(storage.getItem(KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const store = () => (typeof localStorage === 'undefined' ? null : localStorage);

export function recordDailyAnswer(day, index, theme, question, correct, at = Date.now(), storage = store()) {
  if (!storage) return;
  const rows = read(storage);
  const id = `${day}.${index}`;
  const prev = rows[id] || {};
  rows[id] = {
    day: Number(day), index, theme,
    question: { title: question.title, context: question.context, code: question.code, prompt: question.prompt, options: question.options, answer: question.answer, explanation: question.explanation },
    c: (prev.c || 0) + (correct ? 1 : 0),
    w: (prev.w || 0) + (correct ? 0 : 1),
    last: correct ? 'c' : 'w',
    at,
  };
  try { storage.setItem(KEY, JSON.stringify(rows)); } catch { /* 저장 공간이 없으면 기록만 건너뛴다 */ }
}

// 화면에서 풀 문제 목록. 기록 번호(index)는 오늘의 문제가 0, 연습 문제가 1~5다(예전 기록 번호와 같다)
export function dailyItems(body) {
  const practice = (body?.practice || []).map((q, i) => ({ q, index: i + 1, mail: false }));
  return body?.question ? [{ q: body.question, index: 0, mail: true }, ...practice] : practice;
}

// 메일 보기 링크의 pick 값(1부터)을 보기 번호(0부터)로. 범위를 벗어나거나 숫자가 아니면 null
export function mailPick(value, item) {
  if (!item?.mail || !/^[1-9]$/.test(String(value ?? ''))) return null;
  const n = Number(value) - 1;
  return n < item.q.options.length ? n : null;
}
// 마지막 풀이에서 틀린 문제(최근에 틀린 순)
export function dailyWrongRows(storage = store()) {
  if (!storage) return [];
  return Object.entries(read(storage))
    .filter(([, row]) => row?.last === 'w' && row.question)
    .map(([id, row]) => ({ id, ...row }))
    .sort((a, b) => (b.at || 0) - (a.at || 0));
}

export function dailySummary(storage = store()) {
  const rows = Object.values(read(storage || { getItem: () => null }));
  return { seen: rows.length, open: rows.filter(r => r?.last === 'w').length };
}

// 오늘의 복습: 틀린 문제 중 하루 n개. 날짜마다 시작 위치를 돌려서 매일 다른 문제가 나온다
export function pickReview(rows, dayNumber, n = 3) {
  if (!rows.length) return [];
  const count = Math.min(n, rows.length);
  const start = ((dayNumber % rows.length) + rows.length) % rows.length;
  return Array.from({ length: count }, (_, i) => rows[(start + i) % rows.length]);
}

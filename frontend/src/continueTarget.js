// 하던 공부로 돌아갈 곳. 풀다 만 문제가 있으면 그 문제로, 없으면 마지막으로 연 문제집으로.
// 문제은행이 저장하는 기록(exam-resume:*, exam:last)을 읽기만 한다. 둘 다 없으면 null
const isVisibleBank = to => typeof to === 'string' && !/^\/(ssafy(?:\/|$)|exam\/ssafy)/.test(to);

function latestUnfinished() {
  let best = null;
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith('exam-resume:')) continue;
      try {
        const r = JSON.parse(localStorage.getItem(key));
        if (isVisibleBank(r?.to) && Array.isArray(r.ids) && (!best || (r.at || 0) > (best.at || 0))) best = r;
      } catch { /* 깨진 항목은 건너뛴다 */ }
    }
  } catch { /* storage unavailable */ }
  return best;
}

function lastBank() {
  try {
    const r = JSON.parse(localStorage.getItem('exam:last'));
    return isVisibleBank(r?.to) && r?.name ? r : null;
  } catch {
    return null;
  }
}

/** { to, kind, name, done, total } 또는 null */
export function continueTarget() {
  const quiz = latestUnfinished();
  if (quiz) {
    return { to: `${quiz.to}?resume=1`, kind: '풀던 문제 이어서', name: quiz.name, done: Object.keys(quiz.answers || {}).length, total: quiz.ids.length };
  }
  const bank = lastBank();
  return bank ? { to: bank.to, kind: '최근에 본 문제집', name: bank.name, done: null, total: null } : null;
}

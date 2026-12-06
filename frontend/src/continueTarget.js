// 하던 공부로 돌아갈 곳. 풀다 만 문제가 있으면 그 문제로, 없으면 마지막으로 연 문제집으로.
// 문제은행이 저장하는 기록(exam-resume:*, exam:last)을 읽기만 한다. 둘 다 없으면 null
const isVisibleBank = to => typeof to === 'string' && !/^\/(ssafy(?:\/|$)|exam\/ssafy)/.test(to);

function latestUnfinished(ok) {
  let best = null;
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith('exam-resume:')) continue;
      try {
        const r = JSON.parse(localStorage.getItem(key));
        if (isVisibleBank(r?.to) && ok(r.to) && Array.isArray(r.ids) && (!best || (r.at || 0) > (best.at || 0))) best = r;
      } catch { /* 깨진 항목은 건너뛴다 */ }
    }
  } catch { /* storage unavailable */ }
  return best;
}

function lastBank(ok) {
  try {
    const r = JSON.parse(localStorage.getItem('exam:last'));
    return isVisibleBank(r?.to) && ok(r.to) && r?.name ? r : null;
  } catch {
    return null;
  }
}

/** { to, kind, name, done, total } 또는 null. within(주소 앞부분 목록)을 주면 그 메뉴 안의 문제집만 본다 */
export function continueTarget(within) {
  // useState(continueTarget)처럼 인자 없이 불리는 곳도 있어 배열일 때만 거른다
  const ok = to => !Array.isArray(within) || within.some(p => to.startsWith(p));
  const quiz = latestUnfinished(ok);
  if (quiz) {
    return { to: `${quiz.to}?resume=1`, kind: '풀던 문제 이어서', name: quiz.name, done: Object.keys(quiz.answers || {}).length, total: quiz.ids.length };
  }
  const bank = lastBank(ok);
  return bank ? { to: bank.to, kind: '최근에 본 문제집', name: bank.name, done: null, total: null } : null;
}

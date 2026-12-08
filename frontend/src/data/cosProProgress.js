const resultKey = (set, problem) => `cos-pro-java:result:${set}:${problem}`;
export const cosCompletionKey = (set, problem) => `cos-pro-java:done:${set}:${problem}`;

export function readCosCompletion(set, problem, result = readCosResult(set, problem)) {
  try {
    const checked = localStorage.getItem(cosCompletionKey(set, problem));
    if (checked === 'true' || checked === 'false') return checked === 'true';
  } catch { /* storage unavailable */ }
  return result?.status === 'passed';
}

export function saveCosCompletion(set, problem, checked) {
  try {
    localStorage.setItem(cosCompletionKey(set, problem), String(checked));
  } catch { /* storage unavailable */ }
}

export function readCosResult(set, problem) {
  try {
    const result = JSON.parse(localStorage.getItem(resultKey(set, problem)));
    return typeof result?.status === 'string' && Array.isArray(result.cases) ? result : null;
  } catch {
    return null;
  }
}

export function needsCosRetry(result) {
  return Boolean(result && (
    ['failed', 'compile', 'runtime'].includes(result.status) ||
    result.cases.some(item => item?.passed === false)
  ));
}

export function saveCosResult(set, problem, result) {
  // 출력이 모자라서 결과를 판정할 수 없으면 이전에 확인한 결과를 보존한다.
  if (result.status !== 'passed' && !needsCosRetry(result)) return;
  try {
    localStorage.setItem(resultKey(set, problem), JSON.stringify({ status: result.status, cases: result.cases }));
  } catch { /* storage unavailable */ }
}

export function cosProblemLink(set, problem, retry = false) {
  return `?set=${set + 1}&problem=${problem + 1}${retry ? '&retry=1' : ''}`;
}

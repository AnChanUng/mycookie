import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Account, Marks, ProgressData, ProgressRecord, Stats } from '../types/account';
import { firstTryOf } from '../firstTry';
import { account, deviceRecords, fetchAllRemote, fetchRemote, onAccountChange, pushRemote, pushRemoteNow } from '../sync';

// marks: 북마크. 오답 기록(stats)과 별도로 저장해 한쪽이 유실돼도 다시 풀 문제를 찾을 수 있게 한다
const EMPTY: ProgressData = { stats: {}, history: [], marks: {}, updatedAt: 0 };
// 기록은 이 브라우저의 로컬 저장소에 두고, 동기화 계정에 로그인했으면 서버에도 함께 올린다.
// 예전 계정별 키(`:userId` 접미사)는 첫 로드 때 흡수한다
const localKey = (company: string, userId: string | null) => (userId ? `exam-progress:${company}:${userId}` : `exam-progress:${company}`);

function readLocal(company: string, userId: string | null): ProgressData {
  try {
    const raw = localStorage.getItem(localKey(company, userId));
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : { ...EMPTY };
  } catch {
    return { ...EMPTY };
  }
}

// 저장했으면 true. 저장 공간이 없거나 꽉 차서 못 썼으면 false
function writeLocal(company: string, userId: string | null, data: ProgressRecord): boolean {
  try {
    localStorage.setItem(localKey(company, userId), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

// 두 기기의 기록을 합친다: 문제별로는 더 최근 풀이를, 응시 이력은 합집합을 남긴다
export function mergeProgress(a: ProgressData | null, b: ProgressData | null): ProgressData | null {
  if (!a) return b;
  if (!b) return a;
  const stats = { ...a.stats };
  for (const [qid, s] of Object.entries(b.stats || {})) {
    if (!stats[qid] || (s.at || 0) > (stats[qid].at || 0)) stats[qid] = s;
  }
  const marks = { ...(a.marks || {}) };
  for (const [qid, m] of Object.entries(b.marks || {})) {
    if (!marks[qid] || (m.at || 0) > (marks[qid].at || 0)) marks[qid] = m;
  }
  const seen = new Set();
  const history = [...(a.history || []), ...(b.history || [])]
    .filter(h => {
      const key = `${h.at}:${h.mode}:${h.sec ?? ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((x, y) => x.at - y.at)
    .slice(-200);
  return { stats, history, marks, updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0) };
}

// 예전에 로그인 상태로 저장된 계정별 기록이 남아 있으면 브라우저 기록과 합쳐서 가져온다
function absorbAccountRecords(company: string) {
  const prefix = `${localKey(company, null)}:`;
  let merged = readLocal(company, null);
  let found = false;
  try {
    for (const k of Object.keys(localStorage)) {
      if (!account()?.id || k !== `${prefix}${account().id}`) continue;
      try { merged = mergeProgress(merged, { ...EMPTY, ...JSON.parse(localStorage.getItem(k)) }); } catch { /* skip */ }
      localStorage.removeItem(k);
      found = true;
    }
  } catch {
    /* storage unavailable */
  }
  if (found) writeLocal(company, null, merged);
  return merged;
}

const hasRecords = (d: ProgressRecord | null) => !!d && (Object.keys(d.stats || {}).length > 0 || (d.history || []).length > 0 || Object.keys(d.marks || {}).length > 0);
const sameRecords = (a: ProgressRecord | null, b: ProgressRecord | null) => JSON.stringify([a?.stats || {}, a?.history || [], a?.marks || {}]) === JSON.stringify([b?.stats || {}, b?.history || [], b?.marks || {}]);

// 서버 기록을 받아 이 브라우저 기록과 합치고, 합친 결과가 서버와 다르면 다시 올린다. 합친 기록을 돌려준다
export async function syncProgress(company: string, { wait = false } = {}) {
  const user = account();
  if (!user) return null;
  const remote = await fetchRemote(company, user);
  if (account()?.token !== user.token) return null;
  const local = readLocal(company, null);
  const merged = remote ? mergeProgress(local, { ...EMPTY, ...remote }) : local;
  if (!sameRecords(merged, local)) writeLocal(company, null, merged);
  if (hasRecords(merged) && !sameRecords(merged, remote)) {
    if (wait && !await pushRemoteNow(company, merged)) throw new Error('기록이 기기에 보관되어 있습니다. 연결 후 다시 동기화해 주세요.');
    if (!wait) pushRemote(company, merged, 0);
  }
  return account()?.token === user.token ? merged : null;
}

// ===== 다른 기기 기록을 한 번에 이어 받기 =====
// 로그인하면 문제집을 하나씩 열지 않아도 계정의 모든 문제집 기록을 한 번의 요청으로 받아 이 기기 기록과 합친다.
// 첫 화면, 내 계정, 오답노트처럼 이 기기 기록을 읽는 화면이 다른 기기에서 푼 것까지 보여 주게 하려는 것이다.
// 합치는 규칙은 문제집을 열었을 때(syncProgress)와 같고, 받은 직후에는 한동안 다시 받지 않는다
const RECORDS_EVENT = 'records:change';
const RECORD_PREFIX = 'exam-progress:';
const PULL_AT = 'sync:all-at';
const PULL_EVERY_MS = 10 * 60 * 1000;
const PULL_RETRY_MS = 30 * 1000;
// 같은 서버 저장소를 쓰지만 풀이 기록 모양이 아닌 것(전공노트 읽음 표시)
const NOT_PROGRESS = new Set(['cs-notes-v1']);
const plainKey = (key: string) => !!key && !key.includes(':') && !NOT_PROGRESS.has(key);
const pullStamp = (user: Account) => `${PULL_AT}:${user.id || user.nickname}`;
let pulling: { token: string; promise: Promise<{ changed: boolean } | null> } | null = null;
let pullFailedAt = 0;

async function pullAll(user: Account) {
  const remote = await fetchAllRemote(user);
  // 받는 사이 로그아웃했거나 다른 계정으로 바뀌었으면 이 기기 기록에 손대지 않는다
  if (!remote || account()?.token !== user.token) return null;
  let changed = false, unsaved = false;
  for (const [company, record] of Object.entries(remote)) {
    if (!plainKey(company) || !record || typeof record !== 'object' || Array.isArray(record)) continue;
    // 모양이 깨진 기록 하나 때문에 나머지 문제집까지 못 받지 않게, 문제집마다 따로 합친다
    try {
      const local = readLocal(company, null);
      const merged = mergeProgress(local, { ...EMPTY, ...record });
      if (!sameRecords(merged, local)) {
        if (writeLocal(company, null, merged)) changed = true;
        else unsaved = true;
      }
      if (hasRecords(merged) && !sameRecords(merged, record)) pushRemote(company, merged, 0);
    } catch { /* 이 문제집만 건너뛴다 */ }
  }
  // 이 기기에만 있는 기록(서버에 아직 없는 문제집)은 올려 둔다
  for (const key of deviceRecords().keys) {
    const company = key.slice(RECORD_PREFIX.length);
    if (!plainKey(company) || Object.hasOwn(remote, company)) continue;
    const local = readLocal(company, null);
    if (hasRecords(local)) pushRemote(company, local, 0);
  }
  if (changed) window.dispatchEvent(new Event(RECORDS_EVENT));
  // 받은 기록을 이 기기에 다 쓰지 못했으면 받은 것으로 치지 않는다(받은 시각을 남기지 않아 곧 다시 받는다)
  if (unsaved) throw new Error('받은 기록을 이 기기에 저장하지 못했습니다.');
  try { sessionStorage.setItem(pullStamp(user), String(Date.now())); } catch { /* storage unavailable */ }
  return { changed };
}

// 받아서 합쳤으면 { changed }, 받을 필요가 없었으면(비로그인, 방금 받음, 계정 바뀜) null. 실패하면 거절되고 다음 기회에 다시 받는다
export function pullAllProgress({ force = false } = {}) {
  const user = account();
  if (!user) return Promise.resolve(null);
  if (pulling?.token === user.token) return pulling.promise;
  if (!force) {
    if (Date.now() - pullFailedAt < PULL_RETRY_MS) return Promise.resolve(null);
    try {
      if (Date.now() - Number(sessionStorage.getItem(pullStamp(user)) || 0) < PULL_EVERY_MS) return Promise.resolve(null);
    } catch { /* storage unavailable */ }
  }
  const promise = pullAll(user).then(
    result => { pullFailedAt = 0; return result; },
    error => { pullFailedAt = Date.now(); throw error; },
  ).finally(() => { if (pulling?.promise === promise) pulling = null; });
  pulling = { token: user.token, promise };
  return promise;
}

// 공통 틀(Layout)에서 한 번 쓴다. 앱을 열 때와 로그인할 때 받고, 창으로 돌아오거나 다시 연결되면 때가 됐을 때만 다시 받는다
export function useProgressPull() {
  useEffect(() => {
    const pull = (options?: { force?: boolean }) => { pullAllProgress(options).catch(() => { /* 이 기기 기록으로 계속 쓰고 다음 기회에 다시 받는다 */ }); };
    const later = () => { if (globalThis.document?.visibilityState !== 'hidden') pull(); };
    pull();
    const off = onAccountChange(() => pull({ force: true }));
    window.addEventListener('online', later);
    window.addEventListener('focus', later);
    return () => {
      off();
      window.removeEventListener('online', later);
      window.removeEventListener('focus', later);
    };
  }, []);
}

// 이 기기 기록이 바뀐 횟수. 다른 기기 기록을 받아 합쳤거나 계정이 바뀌면(로그인, 로그아웃, 전환) 올라간다.
// 이 기기 기록을 읽어 요약하는 화면이 이 값을 보고 다시 센다
let recordsVersion = 0;
const recordsListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  const bump = () => { recordsVersion++; recordsListeners.forEach(listener => listener()); };
  window.addEventListener(RECORDS_EVENT, bump);
  onAccountChange(bump);
}
const subscribeRecords = (listener: () => void) => { recordsListeners.add(listener); return () => recordsListeners.delete(listener); };
const recordsSnapshot = () => recordsVersion;
export function useRecordsVersion() {
  return useSyncExternalStore(subscribeRecords, recordsSnapshot, () => 0);
}

type ProgressUpdate = ProgressData | ((prev: ProgressData) => ProgressData);
export function useExamProgress(company: string) {
  const [state, setState] = useState(() => ({ company, data: absorbAccountRecords(company) }));
  if (state.company !== company) setState({ company, data: absorbAccountRecords(company) });
  const data = state.company === company ? state.data : EMPTY;
  const latest = useRef(data);
  useEffect(() => { latest.current = data; }, [data]);

  const save = useCallback((updater: ProgressUpdate) => {
    // 다른 탭이 그사이 저장한 풀이를 덮어쓰지 않게, 저장소의 기록과 합친 뒤 고친다
    const current = { ...latest.current, ...mergeProgress(latest.current, readLocal(company, null)) };
    const next = { ...(typeof updater === 'function' ? updater(current) : updater), updatedAt: Date.now() };
    latest.current = next;
    writeLocal(company, null, next);
    pushRemote(company, next);
    setState(prev => (prev.company === company ? { ...prev, data: next } : prev));
  }, [company]);

  // Reconcile again after login, reconnect and return from another device.
  useEffect(() => {
    let alive = true, busy = false;
    const refresh = async () => {
      if (!account() || busy || globalThis.document?.visibilityState === 'hidden') return;
      busy = true;
      try {
        const merged = await syncProgress(company);
        if (!alive || !merged) return;
        // Answers entered while a GET was in flight must remain in the UI too.
        const next = mergeProgress(latest.current, merged);
        if (!sameRecords(next, latest.current)) {
          latest.current = next;
          writeLocal(company, null, next);
          setState(prev => prev.company === company ? { ...prev, data: next } : prev);
        }
      } catch { /* Continue with local records and retry on the next refresh. */ }
      finally { busy = false; }
    };
    void refresh();
    const off = onAccountChange(() => {
      // 로그인 전 계정의 메모리 기록을 새 계정의 서버 응답과 합치지 않는다.
      latest.current = readLocal(company, null);
      setState(prev => prev.company === company ? { ...prev, data: latest.current } : prev);
      void refresh();
    });
    // 공통 틀이 모든 문제집 기록을 한 번에 받아 이 기기에 합쳐 두면, 열려 있는 화면의 기록에도 합친다.
    // 그러지 않으면 다음 답안 저장이 예전 기록으로 방금 받은 기록을 덮어쓴다
    const pulled = () => {
      const next = mergeProgress(latest.current, readLocal(company, null));
      if (sameRecords(next, latest.current)) return;
      latest.current = next;
      setState(prev => prev.company === company ? { ...prev, data: next } : prev);
    };
    // 다른 탭에서 푼 문제도 이 화면의 기록에 합친다
    const otherTab = (event: StorageEvent) => { if (event.key === localKey(company, null)) pulled(); };
    window.addEventListener('storage', otherTab);
    window.addEventListener(RECORDS_EVENT, pulled);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    globalThis.document?.addEventListener?.('visibilitychange', refresh);
    const timer = setInterval(refresh, 30000);
    // Node(검사 스크립트)에서는 타이머가 프로세스를 붙잡지 않게 한다. 브라우저 타이머 번호에는 unref가 없다
    (timer as unknown as { unref?: () => void }).unref?.();
    return () => {
      alive = false; off(); clearInterval(timer);
      window.removeEventListener('storage', otherTab);
      window.removeEventListener(RECORDS_EVENT, pulled);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      globalThis.document?.removeEventListener?.('visibilitychange', refresh);
    };
  }, [company]);

  return { data, save };
}

export const isMarked = (data: ProgressRecord, qid: string) => !!data.marks?.[qid]?.on;

// 해제도 시각과 함께 남겨서 다른 기기의 오래된 북마크가 되살아나지 않게 한다
export function toggleMark(marks: Marks | undefined, qid: string): Marks {
  return { ...(marks || {}), [qid]: { on: !marks?.[qid]?.on, at: Date.now() } };
}

export function recordAnswer(stats: Stats, qid: string, correct: boolean): Stats {
  const prev = stats[qid] || { c: 0, w: 0, last: null };
  return {
    ...stats,
    [qid]: { c: prev.c + (correct ? 1 : 0), w: prev.w + (correct ? 0 : 1), first: firstTryOf(prev, correct), last: correct ? 'r' : 'w', at: Date.now() },
  };
}

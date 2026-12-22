import { useEffect, useRef, useState } from 'react';
import type { Account } from '../types/account';
import { account, fetchRemote, pushRemoteNow } from '../sync';

type Completion = Record<string, { done: boolean; at: number }>;

export function mergeCompletion(a: Completion = {}, b: Completion = {}) {
  const merged = { ...a };
  for (const [id, value] of Object.entries<Completion[string]>(b)) {
    if (typeof value?.done !== 'boolean' || !Number.isFinite(value.at)) continue;
    if (!merged[id] || value.at > merged[id].at) merged[id] = value;
  }
  return merged;
}
// options.bank: 질문 묶음이 다른 화면이 따로 쓰는 저장 이름. options.importBank: 함께 읽어 합칠 예전 저장 이름(읽기만 한다)
export default function useChanungCompletion(user: Account | null, ids: string[], version = '', options: { bank?: string; importBank?: string } = {}) {
  const bank = options.bank || (version ? `chanung-completion-${version}` : 'chanung-completion-v1');
  const importBank = options.importBank || '';
  // 창으로 돌아올 때 도는 동기화는 처음 그린 때의 함수라, 그 뒤 추가된 질문도 알도록 허용 목록을 ref로 둔다
  const allowed = useRef(new Set(ids));
  useEffect(() => { allowed.current = new Set(ids); });
  const allows = (id: string) => allowed.current.has(id) || (!version && /^official-[0-9a-f-]{36}$/.test(id));
  const owner = user ? `user:${user.id || user.nickname}` : 'guest';
  const legacyKey = options.bank ? `${options.bank}:${owner}:legacy` : `chanung:practice:v1:${owner}${version ? `:version:${version}` : ''}:completed`;
  const key = options.bank ? `${options.bank}:${owner}` : `${legacyKey}:v2`;
  const read = (): Completion => {
    try {
      const raw = JSON.parse(localStorage.getItem(key));
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) return clean(raw);
      const legacy = JSON.parse(localStorage.getItem(legacyKey));
      return Object.fromEntries((Array.isArray(legacy) ? legacy : []).filter(allows).map(id => [id, { done: true, at: 1 }]));
    } catch { return {}; }
  };
  function clean(data: Completion): Completion { return Object.fromEntries(Object.entries(mergeCompletion({}, data)).filter(([id]) => allows(id))); }
  const [data, setData] = useState(read);
  const [status, setStatus] = useState(user ? 'loading' : 'guest');
  const current = useRef(data);
  const alive = useRef(true);
  const busy = useRef(false);
  const again = useRef(false);
  const currentUser = () => !user || account()?.token === user.token;
  const cache = (value: Completion) => {
    current.current = value;
    let saved = true;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { saved = false; }
    if (alive.current && currentUser()) setData(value);
    return saved;
  };
  async function sync() {
    if (!user || !currentUser() || !alive.current) return;
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    try {
      do {
        again.current = false;
        if (alive.current) setStatus('saving');
        const remote = await fetchRemote(bank, user);
        const imported = importBank ? await fetchRemote(importBank, user) : null;
        if (!alive.current || !currentUser()) return;
        // 같은 질문이면 더 나중에 바꾼 쪽이 남으니, 새 화면에서 바꾼 기록이 예전 기록보다 앞선다
        const merged = clean(mergeCompletion(mergeCompletion(mergeCompletion(read(), (imported?.completed || {}) as Completion), current.current), (remote?.completed || {}) as Completion));
        cache(merged);
        // The existing durable queue retries failed writes without losing them.
        const saved = await pushRemoteNow(bank, { completed: merged });
        if (!alive.current || !currentUser()) return;
        setStatus(saved ? 'saved' : 'error');
      } while (again.current && alive.current && currentUser());
    } catch (error) {
      if (alive.current && currentUser()) setStatus(error?.response?.status === 401 ? 'expired' : 'error');
    } finally { busy.current = false; }
  }
  function toggle(id: string) {
    if (!allows(id)) return;
    const previous = mergeCompletion(read(), current.current);
    const at = Math.max(Date.now(), ...Object.values<Completion[string]>(previous).map(v => v.at + 1), 1);
    const next = { ...previous, [id]: { done: !previous[id]?.done, at } };
    const saved = cache(next);
    if (user) void sync();
    else setStatus(saved ? 'guest' : 'error');
  }
  useEffect(() => {
    alive.current = true;
    const refresh = () => { if (user) void sync(); else cache(read()); };
    const storage = (event: StorageEvent) => { if (event.key === key || event.key === legacyKey || event.key === null) refresh(); };
    if (user) void sync();
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', storage);
    return () => {
      alive.current = false;
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', storage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 로그인이 바뀌면 부모가 새로 그린다. sync를 넣으면 그릴 때마다 서버와 다시 맞춘다
  }, []);
  return { completed: Object.keys(data).filter(id => data[id].done), status, toggle, retry: sync };
}

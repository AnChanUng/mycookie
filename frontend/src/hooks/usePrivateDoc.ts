import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { account, onAccountChange } from '../sync';
import { readPrivate } from '../privateDocs';

// 서버에만 있는 소유자 자료를 읽는 훅. 같은 문서를 여러 화면이 쓰므로 한 번 읽은 값은 메모리에 잠깐 둔다.
// 계정이 바뀌거나 로그아웃하면 버린다. localStorage 같은 저장소에는 두지 않는다(기기에 자료가 남지 않게)
const KEEP_MS = 5 * 60 * 1000;
// 문서를 읽은 결과. data는 문서마다 모양이 달라 읽는 화면이 정한다
export type PrivateDocResult = { status: string; data: Awaited<ReturnType<typeof readPrivate>>['data']; error: string };
const cache = new Map<string, { at: number; promise: Promise<PrivateDocResult> }>(); // 문서 이름 → { at, promise }
let cacheToken = '';
const currentToken = () => account()?.token || '';

/** 메모리에 둔 자료를 버린다. key를 주면 그 문서만 버린다(자료를 새로 올린 뒤에 부른다) */
export function forgetPrivate(key?: string) {
  if (key) cache.delete(key);
  else cache.clear();
}

// 다른 계정으로 바뀌면(로그아웃 포함) 앞 계정이 읽은 자료를 바로 버린다
if (typeof window !== 'undefined' && window.addEventListener) {
  onAccountChange(() => { if (currentToken() !== cacheToken) { cache.clear(); cacheToken = currentToken(); } });
}

const failure = (error: { response?: { status?: number; data?: { error?: string } } }): PrivateDocResult => {
  const status = error?.response?.status;
  // 서버가 준 문구(error)를 그대로 보여 준다
  return { status: status === 401 || status === 403 ? 'denied' : 'error', data: null, error: error?.response?.data?.error || '' };
};

/** 문서 하나를 읽는다. 결과는 { status: 'ready' | 'empty' | 'denied' | 'error', data, error } 이고 던지지 않는다 */
export function loadPrivate(key: string, token: string): Promise<PrivateDocResult> {
  if (token !== cacheToken) { cache.clear(); cacheToken = token; }
  const kept = cache.get(key);
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.promise;
  const at = Date.now();
  const promise = readPrivate(key, token)
    .then(({ data }) => ({ status: data === null ? 'empty' : 'ready', data, error: '' }), failure)
    .then(result => {
      // 실패와 자료 없음은 기억하지 않는다(올린 뒤 바로 다시 읽을 수 있게)
      if (result.status !== 'ready' && cache.get(key) === entry) cache.delete(key);
      return result;
    });
  const entry = { at, promise };
  cache.set(key, entry);
  return entry.promise;
}

const NONE: string[] = [];

type PrivateDocsState = {
  id: string;
  status?: string;
  error?: string;
  missing?: string[];
  docs?: Record<string, PrivateDocResult['data']>;
};

/**
 * 문서 여러 개를 함께 읽는다. 모두 받은 뒤에만 ready가 된다.
 * status: 'loading' | 'ready' | 'empty'(없는 문서가 있음) | 'denied'(권한 없음) | 'error'
 * optional에 적은 문서는 없어도 ready로 보고 docs에 null로 담는다
 */
export function usePrivateDocs(keys: string[], optional = NONE) {
  const token = useSyncExternalStore(onAccountChange, currentToken, () => '');
  const [attempt, setAttempt] = useState(0);
  const id = `${keys.join(',')}|${optional.join(',')}|${token}|${attempt}`;
  const [loaded, setLoaded] = useState<PrivateDocsState>({ id: null });
  useEffect(() => {
    let alive = true;
    const names = id.split('|')[0].split(',');
    const skippable = id.split('|')[1].split(',');
    Promise.all(names.map(key => loadPrivate(key, token))).then(results => {
      if (!alive) return;
      const bad = results.find(r => r.status === 'denied') || results.find(r => r.status === 'error');
      const missing = names.filter((key, i) => results[i].status === 'empty' && !skippable.includes(key));
      setLoaded({
        id,
        status: bad ? bad.status : missing.length ? 'empty' : 'ready',
        error: bad?.error || '',
        missing,
        docs: Object.fromEntries(names.map((key, i) => [key, results[i].data])),
      });
    });
    return () => { alive = false; };
  }, [id, token]);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  if (loaded.id !== id) return { status: 'loading', error: '', missing: NONE, docs: {} as Record<string, PrivateDocResult['data']>, retry };
  return { status: loaded.status, error: loaded.error, missing: loaded.missing, docs: loaded.docs, retry };
}

/** 문서 하나를 읽는다. { status, data, error, retry } */
export default function usePrivateDoc(key: string) {
  const { status, error, docs, retry } = usePrivateDocs([key]);
  return { status, error, data: docs[key] ?? null, retry };
}

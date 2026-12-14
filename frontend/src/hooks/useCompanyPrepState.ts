import { useCallback, useEffect, useState } from 'react';
import { account } from '../sync';
import { readPrivate, writePrivate } from '../privateDocs';

// 준비 상태는 복기·질문 문서와 분리해 보관한다. 완료 처리해도 질문을 옮기거나 지우지 않는다.
const KEY = 'company-prep-state';
const EVENT = 'company-prep-state-change';
export const isArchived = (data, id) => !!data?.archived?.[id];
export function useCompanyPrepState(enabled = true) {
  const token = account()?.token || '';
  const [state, setState] = useState({ status: 'loading', data: null });
  const reload = useCallback(async () => {
    if (!enabled || !token) return;
    try {
      const { data } = await readPrivate(KEY, token);
      if (account()?.token === token) setState({ status: 'ready', data });
    } catch { if (account()?.token === token) setState({ status: 'error', data: null }); }
  }, [enabled, token]);
  useEffect(() => {
    if (!enabled) return;
    void Promise.resolve().then(reload);
    window.addEventListener(EVENT, reload);
    return () => window.removeEventListener(EVENT, reload);
  }, [enabled, reload]);
  const setArchived = async (id, archived) => {
    if (!enabled || state.status !== 'ready') return false;
    try {
      const { data } = await readPrivate(KEY, token);
      const next = { ...(data || {}), archived: { ...(data?.archived || {}) } };
      if (archived) next.archived[id] = new Date().toISOString();
      else delete next.archived[id];
      if (account()?.token !== token) return false;
      await writePrivate(KEY, next, token);
      if (account()?.token !== token) return false;
      setState({ status: 'ready', data: next });
      window.dispatchEvent(new Event(EVENT));
      return true;
    } catch { return false; }
  };
  return { ...state, archived: id => isArchived(state.data, id), setArchived };
}

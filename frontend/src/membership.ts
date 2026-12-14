import { useEffect, useState, useSyncExternalStore } from 'react';
import api from './api';
import { account, onAccountChange } from './sync';
import { visitorId } from './track';
import type { Membership, TierKey } from './types/account';

interface MembershipState { token?: string; revision?: number | string; version?: number; loading: boolean; membership: Membership | null; error: boolean }

export const TIER_NAMES: Record<TierKey, string> = { BRONZE: '동 쿠키', SILVER: '은 쿠키', GOLD: '금 쿠키', DIAMOND: '다이아 쿠키', RUBY: '루비 쿠키' };
export function membershipHeaders(): Record<string, string> {
  const token = account()?.token;
  const visitor = visitorId();
  // 방문자 번호를 만들 수 없는 브라우저에서는 그 머리말을 보내지 않는다
  return { ...(visitor ? { 'X-Visitor-Id': visitor } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}
const snapshot = () => account()?.token || '';
let membershipVersion = 0;
const membershipListeners = new Set<() => void>();
const subscribeMembership = (listener: () => void) => { membershipListeners.add(listener); return () => membershipListeners.delete(listener); };
const versionSnapshot = () => membershipVersion;
export function refreshMembership(): void { membershipVersion++; membershipListeners.forEach(listener => listener()); }
export function useMembership(revision: number | string = 0): MembershipState {
  const token = useSyncExternalStore(onAccountChange, snapshot, () => '');
  const version = useSyncExternalStore(subscribeMembership, versionSnapshot, () => 0);
  const [state, setState] = useState<MembershipState>({ token, revision, version, loading: true, membership: null, error: false });
  useEffect(() => {
    const controller = new AbortController();
    const delays = [2000, 5000, 10000, 20000, 30000];
    let timer: ReturnType<typeof setTimeout> | undefined, retries = 0;
    const load = (): Promise<void> => api.get<Membership>('/membership', { headers: membershipHeaders(), signal: controller.signal, timeout: 90000 })
      .then(({ data }) => {
        if (!data || !Object.hasOwn(TIER_NAMES, data.tier)) throw new Error('Invalid membership response');
        if (!controller.signal.aborted) setState({ token, revision, version, loading: false, membership: data, error: false });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState({ token, revision, version, loading: false, membership: null, error: true });
        if (retries < delays.length) timer = setTimeout(load, delays[retries++]);
      });
    load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [token, revision, version]);
  return state.token === token && state.revision === revision && state.version === version ? state : { loading: true, membership: null, error: false };
}

// "금 쿠키 Ⅲ" 같은 이름으로 등급 키(GOLD)를 찾는다(승급 알림처럼 이름만 받을 때)
export const tierFromName = (name?: string | null): TierKey | undefined => (Object.keys(TIER_NAMES) as TierKey[]).find(key => String(name || '').startsWith(TIER_NAMES[key]));

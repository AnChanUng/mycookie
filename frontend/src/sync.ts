import api from './api';
import { visitorId } from './track';
import type { Account, ProgressRecord } from './types/account';

// 로그인 응답과 대기 중인 저장 한 건
interface AuthResponse { id: number | string; nickname: string; token: string }
interface QueueEntry { company: string; data: ProgressRecord; user: Account }
type OwnerLike = Partial<Pick<Account, 'id' | 'nickname'>> | null | undefined;
interface HttpError { response?: { status?: number; headers?: Record<string, string | undefined> } }

// 기기 간 동기화 계정(닉네임 + 비밀번호). 로그인하지 않아도 사이트는 그대로 쓸 수 있고,
// 로그인하면 풀이 기록을 서버에 함께 저장해 다른 기기에서 이어서 본다
const KEY = 'sync:account';
const EVENT = 'sync:change';

export function account(): Account | null {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || 'null');
    return a?.token ? a : null;
  } catch {
    return null;
  }
}

// ===== 이 기기 풀이 기록의 주인 =====
// 풀이 기록은 계정과 상관없이 브라우저에 두고, 로그인하면 그 계정 기록과 합쳐 서버에 올린다(useExamProgress).
// 한 기기에서 계정을 바꾸면 앞 계정 기록이 새 계정에 섞이므로, 마지막으로 기록을 합친 계정을 적어 둔다.
// 같은 계정이면 이어서 합치고, 다른 계정으로 로그인하면 이 기기 기록을 지운다.
// 주인이 없는 기록(한 번도 로그인하지 않고 푼 것)은 첫 계정이 이어 받는다
const OWNER = 'sync:records-owner';
const RECORD_PREFIX = 'exam-progress:';
const ownerOf = (value: OwnerLike): string | null => (value?.id != null ? `user:${value.id}` : value?.nickname ? `nickname:${value.nickname}` : null);

// 지금 이 기기 기록의 주인. 아직 없으면 null
export function recordsOwner(): string | null {
  try { return localStorage.getItem(OWNER); } catch { return null; }
}

// 서버에 올라가지 않는 풀이(풀던 답안, 마지막 문제집, 학습 메일 풀이). 계정이 바뀌면 앞 계정 몫을 따로 보관하고, 그 계정이 돌아오면 되돌린다
const KEPT = 'sync:kept:v1:';
const isDraft = (key: string) => key.startsWith('exam-resume:') || key === 'exam:last' || key === 'daily-practice:v1';
function keepDrafts(owner: string): void {
  const drafts: Record<string, string> = {};
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) || '').filter(isDraft);
  for (const key of keys) { drafts[key] = localStorage.getItem(key) || ''; localStorage.removeItem(key); }
  try { if (Object.keys(drafts).length) localStorage.setItem(KEPT + owner, JSON.stringify(drafts)); } catch { /* 저장 공간이 없으면 보관하지 못한다 */ }
}
function restoreDrafts(owner: string): void {
  try {
    const drafts = JSON.parse(localStorage.getItem(KEPT + owner) || 'null');
    localStorage.removeItem(KEPT + owner);
    for (const [key, value] of Object.entries<string>(drafts || {})) if (isDraft(key)) localStorage.setItem(key, value);
  } catch { /* 깨진 보관본은 건너뛴다 */ }
}

// 이 기기에 남은 풀이 기록 키와 푼 문제 수
export function deviceRecords(): { keys: string[]; solved: number } {
  const keys: string[] = [];
  let solved = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(RECORD_PREFIX)) continue;
      keys.push(key);
      try { solved += Object.keys(JSON.parse(localStorage.getItem(key) || 'null')?.stats || {}).length; } catch { /* 깨진 기록은 세지 않는다 */ }
    }
  } catch { /* storage unavailable */ }
  return { keys, solved };
}

// 로그인하기 직전에 부른다. 기록의 주인이 다른 계정이면 이 기기 기록을 지운다
// (앞 계정 기록은 그 계정으로 로그인했을 때 서버에 올라가 있다)
function claimDeviceRecords(value: OwnerLike): void {
  const next = ownerOf(value);
  if (!next) return;
  try {
    const owner = localStorage.getItem(OWNER);
    // 예전에 번호 없이 닉네임으로 적어 둔 주인은 닉네임이 같으면 같은 계정이다
    if (owner && owner !== next && owner !== `nickname:${value?.nickname}`) {
      deviceRecords().keys.forEach(key => { try { localStorage.removeItem(key); } catch { /* skip */ } });
      localStorage.removeItem('visitor-id');
      keepDrafts(owner);
      if (value?.nickname) restoreDrafts(`nickname:${value.nickname}`);
      restoreDrafts(next);
    }
    localStorage.setItem(OWNER, next);
  } catch { /* storage unavailable */ }
}
export { claimDeviceRecords as _claimDeviceRecordsForTest };

// 이 기능이 들어가기 전부터 로그인해 있던 기기는 지금 계정을 주인으로 적어 둔다
try { const first = ownerOf(account()); if (!localStorage.getItem(OWNER) && first) localStorage.setItem(OWNER, first); } catch { /* storage unavailable */ }

// 로그인 상태를 바꾼다. 다른 계정의 기록은 상태를 바꾸기 전에 지운다(동기화가 시작돼 섞이지 않게)
async function setAccount(value: Account | null): Promise<void> {
  // 같은 계정의 닉네임 변경 · 토큰 갱신은 건드리지 않는다. 로그아웃(null)은 기록과 주인을 그대로 둔다
  if (value && ownerOf(value) !== ownerOf(account())) claimDeviceRecords(value);
  try {
    if (value) localStorage.setItem(KEY, JSON.stringify(value));
    else localStorage.removeItem(KEY);
  } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(EVENT));
}

// 로그인 상태가 바뀔 때 화면을 다시 그리게 한다
export function onAccountChange(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  const storageChange = (event: StorageEvent) => { if (event.key === KEY || event.key === null) listener(); };
  window.addEventListener('storage', storageChange);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener('storage', storageChange);
  };
}

// 무료 서버가 잠들어 있으면 깨어나는 데 1분쯤 걸려서 넉넉히 기다린다
const auth = () => ({ headers: { Authorization: `Bearer ${account()?.token}` }, timeout: 90000 });

// mode: 'login' | 'register'. 로그인은 닉네임 또는 인증한 이메일(identifier). 예전 서버도 받게 nickname 칸에도 같은 값을 넣는다
// 새 가입은 간편 로그인으로만 받으므로 화면에서는 'login'만 쓴다(서버도 기본으로 닉네임 · 비밀번호 가입을 닫아 둔다)
export async function signIn(mode: 'login' | 'register', identifier: string, password: string): Promise<void> {
  const { data } = await api.post<AuthResponse>(`/auth/${mode}`, { nickname: identifier, identifier, password }, { timeout: 90000, headers: { 'X-Visitor-Id': visitorId() } });
  await setAccount({ id: data.id, nickname: data.nickname, token: data.token });
}

// ===== 소셜(구글 · 카카오) · 깃허브 로그인 =====
// 처음 들어온 소셜 계정은 기존 닉네임 + 비밀번호를 한 번 입력해 연결하면, 그 계정의 학습 기록을 그대로 쓴다
export const OAUTH_LABELS: Record<string, string> = { google: '구글', naver: '네이버', kakao: '카카오', github: '깃허브', ssafy: 'SSAFY GitLab' };
const OAUTH_STATE = 'oauth:state';
const callbackUri = () => `${window.location.origin}/auth/callback`;

export async function oauthProviders(): Promise<string[]> {
  const { data } = await api.get('/auth/oauth/providers', { timeout: 90000 });
  return Array.isArray(data?.providers) ? data.providers : [];
}

// 제공자 로그인 화면으로 보낸다. 돌아왔을 때 같은 state인지 확인해 다른 사이트가 끼워 넣은 요청을 막는다
export async function startOAuth(provider: string): Promise<void> {
  const { data } = await api.get(`/auth/oauth/${provider}/authorize`, { params: { redirectUri: callbackUri() }, timeout: 90000 });
  try { sessionStorage.setItem(OAUTH_STATE, JSON.stringify({ provider, state: data.state })); } catch { /* 저장소가 없으면 돌아와서 실패한다 */ }
  window.location.assign(data.url);
}

// 돌아온 코드로 로그인한다. 연결된 계정이면 { status: 'ok' }, 처음이면 { status: 'link', ticket, ... }
export async function finishOAuth(code: string, state: string) {
  let saved: { provider: string; state: string } | null = null;
  try { saved = JSON.parse(sessionStorage.getItem(OAUTH_STATE) || 'null'); sessionStorage.removeItem(OAUTH_STATE); } catch { /* 아래에서 거절 */ }
  if (!saved || saved.state !== state) throw new Error('로그인 요청이 올바르지 않습니다. 처음부터 다시 시도해 주세요.');
  const { data } = await api.post(`/auth/oauth/${saved.provider}/callback`, { code, state, redirectUri: callbackUri() }, { timeout: 90000 });
  if (data.status === 'ok') await setAccount({ id: data.user.id, nickname: data.user.nickname, token: data.user.token });
  return data;
}

// 기존 계정에 연결한다. 로그인 중이면 비밀번호 없이 지금 계정에 연결한다
export async function linkOAuth(ticket: string, nickname?: string, password?: string): Promise<void> {
  const current = account();
  const headers = { 'X-Visitor-Id': visitorId(), ...(current ? { Authorization: `Bearer ${current.token}` } : {}) };
  const { data } = await api.post<AuthResponse>('/auth/oauth/link', current ? { ticket } : { ticket, nickname, password }, { timeout: 90000, headers });
  await setAccount({ id: data.id, nickname: data.nickname, token: data.token });
}

export async function signUpOAuth(ticket: string, nickname: string): Promise<void> {
  const { data } = await api.post<AuthResponse>('/auth/oauth/signup', { ticket, nickname }, { timeout: 90000, headers: { 'X-Visitor-Id': visitorId() } });
  await setAccount({ id: data.id, nickname: data.nickname, token: data.token });
}

export async function linkedProviders(): Promise<string[]> {
  const { data } = await api.get('/auth/oauth/linked', auth());
  return Array.isArray(data?.providers) ? data.providers : [];
}

export async function changeNickname(nickname: string): Promise<string> {
  const current = account();
  if (!current) throw new Error('로그인이 필요합니다.');
  const { data } = await api.put('/auth/nickname', { nickname }, { ...auth(), headers: { ...auth().headers, 'X-Visitor-Id': visitorId() } });
  if (account()?.token === current.token) await setAccount({ ...current, nickname: data.nickname });
  return data.nickname;
}

export async function passwordStatus(): Promise<boolean> {
  const { data } = await api.get('/auth/password', auth());
  return data?.hasPassword !== false;
}

// 현재 비밀번호를 확인하고 바꾼다. 다른 기기의 로그인은 끊기고 이 기기는 새 토큰으로 이어진다
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const current = account();
  if (!current) throw new Error('로그인이 필요합니다.');
  const { data } = await api.post<AuthResponse>('/auth/change-password', { currentPassword, newPassword }, { ...auth(), timeout: 90000 });
  await setAccount({ id: data.id, nickname: data.nickname, token: data.token });
}

export async function emailStatus(): Promise<{ email: string; mailEnabled: boolean }> {
  const { data } = await api.get('/auth/email', auth());
  return { email: data?.email || '', mailEnabled: data?.mailEnabled !== false };
}

export async function requestEmailVerification(email: string, currentPassword?: string): Promise<void> {
  await api.post('/auth/email', { email, currentPassword }, { ...auth(), timeout: 90000 });
}

export async function requestPasswordReset(email: string): Promise<void> {
  await api.post('/auth/password/forgot', { email }, { timeout: 90000 });
}

export async function signOut(): Promise<void> {
  try { await api.post('/auth/logout', null, auth()); } catch { /* 서버에 닿지 않아도 이 기기에서는 로그아웃한다 */ }
  setAccount(null);
}

// A failed request may belong to an earlier login. Never log out its successor.
const guard = (error: unknown, user?: Account | null): never => {
  if ((error as HttpError)?.response?.status === 401 && account()?.token === user?.token) setAccount(null);
  throw error;
};

export async function fetchRemote(company: string, user: Account | null = account()): Promise<ProgressRecord | null> {
  if (!user) return null;
  const deadline = Date.now() + 90000;
  for (let attempt = 0; ; attempt++) {
    if (account()?.token !== user.token) return null;
    let response;
    try {
      response = await api.get(`/exam/progress/${company}`, {
        headers: { Authorization: `Bearer ${user.token}` }, timeout: Math.max(1, deadline - Date.now()),
      });
    } catch (caught) {
      const error = caught as HttpError;
      const status = error?.response?.status;
      const retryAfter = Number(error?.response?.headers?.['retry-after']) * 1000;
      const delay = status === 429 ? Math.max(1500, retryAfter || 5000) : attempt === 0 ? 1500 : 3500;
      const transient = !status || status === 429 || (status >= 500 && status <= 599);
      if (!transient || attempt >= 2 || Date.now() + delay >= deadline) return guard(error, user);
      await new Promise(resolve => setTimeout(resolve, delay));
      continue;
    }
    if (account()?.token !== user.token) return null;
    return response.data.data ? JSON.parse(response.data.data) : null;
  }
}

// 계정의 모든 문제집 기록을 한 번에 받는다({ 문제집 키: 기록 }). 계정이 바뀌었으면 null
export async function fetchAllRemote(user: Account | null = account()): Promise<Record<string, ProgressRecord> | null> {
  if (!user) return null;
  const response = await api.get('/exam/progress', {
    headers: { Authorization: `Bearer ${user.token}` }, timeout: 90000,
  }).catch(error => guard(error, user));
  if (account()?.token !== user.token) return null;
  const records: Record<string, ProgressRecord> = {};
  for (const [company, raw] of Object.entries<string>(response.data?.records || {})) {
    try { records[company] = JSON.parse(raw); } catch { /* 깨진 기록은 건너뛴다 */ }
  }
  return records;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
const pending = new Map<string, QueueEntry>();
const running = new Map<string, { entry: QueueEntry; promise: Promise<boolean> }>();
const ownerKey = (user: OwnerLike): string => user?.id ? `user:${user.id}` : `nickname:${user?.nickname}`;
const queueKey = (user: OwnerLike, company: string): string => `${ownerKey(user)}:${company}`;
const storageKey = (user: OwnerLike): string => `sync:pending:v1:${ownerKey(user)}`;
const isCurrent = (user?: Account | null): user is Account => !!user && account()?.token === user.token;

function persist(user: Account): void {
  const records: Record<string, ProgressRecord> = {};
  for (const { entry } of running.values()) {
    if (ownerKey(entry.user) === ownerKey(user)) records[entry.company] = entry.data;
  }
  for (const entry of pending.values()) {
    if (ownerKey(entry.user) === ownerKey(user)) records[entry.company] = entry.data;
  }
  try {
    if (Object.keys(records).length) localStorage.setItem(storageKey(user), JSON.stringify(records));
    else localStorage.removeItem(storageKey(user));
  } catch { /* The regular local progress record is retained as well. */ }
}

function schedule(key: string, delay: number): void {
  clearTimeout(timers.get(key));
  const timer = setTimeout(() => {
    timers.delete(key);
    const entry = pending.get(key);
    if (entry && isCurrent(entry.user)) void flush(entry.company, entry.user);
  }, delay);
  (timer as { unref?: () => void }).unref?.();
  timers.set(key, timer);
}

async function flush(company: string, user: Account): Promise<boolean> {
  const key = queueKey(user, company);
  if (!isCurrent(user)) return false;
  const active = running.get(key);
  if (active) {
    await active.promise;
    return pending.has(key) ? flush(company, user) : true;
  }
  const entry = pending.get(key);
  if (!entry) return true;
  clearTimeout(timers.get(key)); timers.delete(key);
  pending.delete(key);
  const promise = (async () => {
    let saved = false, retry = true, retryDelay = 5000;
    try {
      await api.put(`/exam/progress/${company}`, { data: JSON.stringify(entry.data) }, {
        headers: { Authorization: `Bearer ${user.token}` }, timeout: 90000,
      }).catch(error => guard(error, user));
      saved = true;
    } catch (caught) {
      const error = caught as HttpError;
      const status = error?.response?.status;
      retry = !status || status === 408 || status === 429 || status >= 500;
      if (status === 429) retryDelay = Math.max(5000, Number(error.response?.headers?.['retry-after']) * 1000 || 5000);
      if (!pending.has(key)) pending.set(key, entry);
    } finally {
      running.delete(key);
      persist(user);
      if (isCurrent(pending.get(key)?.user) && (saved || retry)) schedule(key, saved ? 0 : retryDelay);
    }
    return saved;
  })();
  running.set(key, { entry, promise });
  return promise;
}

function enqueue(company: string, data: ProgressRecord): { key: string; user: Account } | null {
  const user = account();
  if (!user) return null;
  const key = queueKey(user, company);
  pending.set(key, { company, data, user: { ...user } });
  persist(user);
  return { key, user };
}

export function pushRemote(company: string, data: ProgressRecord, delay = 1500): void {
  const queued = enqueue(company, data);
  if (queued) schedule(queued.key, delay);
}

// False means the record is safely queued locally, but not yet acknowledged.
export function pushRemoteNow(company: string, data: ProgressRecord): Promise<boolean> {
  const queued = enqueue(company, data);
  return queued ? flush(company, queued.user) : Promise.resolve(false);
}

function restorePending(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  const user = account();
  if (!user) return;
  try {
    const records: Record<string, ProgressRecord> = JSON.parse(localStorage.getItem(storageKey(user)) || '{}');
    for (const [company, data] of Object.entries(records)) {
      const key = queueKey(user, company);
      const waiting = pending.get(key);
      if (!waiting) pending.set(key, { company, data, user: { ...user } });
      else waiting.user = { ...user };
    }
  } catch { /* Ignore corrupt queue metadata; regular progress is still local. */ }
  for (const [key, entry] of pending) if (isCurrent(entry.user)) schedule(key, 0);
}

function flushPending(): void {
  for (const entry of pending.values()) if (isCurrent(entry.user)) void flush(entry.company, entry.user);
}

if (typeof window !== 'undefined') {
  window.addEventListener(EVENT, restorePending);
  window.addEventListener('storage', event => { if (event.key === KEY || event.key === null) restorePending(); });
  window.addEventListener('online', restorePending);
  window.addEventListener('focus', restorePending);
  window.addEventListener('pagehide', flushPending);
  if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPending();
  });
  restorePending();
}

import api from './api';
import { account } from './sync';
import type { NotificationPage, NotificationSettings, NotificationUpdate } from './types/notification';

// 알림 API와 실시간 연결. 알림은 서버에 저장되므로 연결이 끊겨도 잃지 않고, 다시 붙거나 조회할 때 안 읽은 수를 맞춘다
export type NotificationFilter = 'all' | 'social' | 'reward';

const config = () => ({ headers: { Authorization: `Bearer ${account()?.token || ''}` }, timeout: 20000 });
type Unread = { unread: number };

export const loadNotifications = async (category: NotificationFilter, before?: number | null): Promise<NotificationPage> =>
  (await api.get<NotificationPage>('/notifications', { ...config(), params: { category, ...(before ? { before } : {}) } })).data;
export const loadUnread = async (): Promise<number> => (await api.get<Unread>('/notifications/unread', config())).data.unread;
export const readNotification = async (id: number): Promise<number> => (await api.post<Unread>('/notifications/read', { id }, config())).data.unread;
export const readNotificationsUpTo = async (upTo: number): Promise<number> => (await api.post<Unread>('/notifications/read', { upTo }, config())).data.unread;
export const deleteNotification = async (id: number): Promise<number> => (await api.delete<Unread>(`/notifications/${id}`, config())).data.unread;
export const loadNotificationSettings = async (): Promise<NotificationSettings> => (await api.get<NotificationSettings>('/notifications/settings', config())).data;
export const saveNotificationSettings = async (next: NotificationSettings): Promise<NotificationSettings> =>
  (await api.put<NotificationSettings>('/notifications/settings', next, config())).data;
export const acceptFriend = async (threadId: number): Promise<void> => { await api.post(`/direct/${threadId}/friend`, { action: 'accept' }, config()); };

// 지금 열어 둔 1:1 대화. 보고 있는 대화의 새 메시지는 화면에 따로 띄우지 않는다
let openThread: number | null = null;
export function watchThread(id: number): () => void {
  openThread = id;
  return () => { if (openThread === id) openThread = null; };
}
export const isWatching = (id: number | null): boolean => id !== null && id === openThread;

const POLL_MS = 60_000;
const RETRY_MS = [2_000, 5_000, 15_000, 30_000, 60_000];
const FULL_RETRY_MS = 5 * 60_000;

// 받은 글자에서 다 온 이벤트만 꺼내고, 덜 온 끝부분은 남긴다
export function takeEvents(buffer: string): { updates: NotificationUpdate[]; rest: string } {
  const blocks = buffer.replace(/\r\n/g, '\n').split('\n\n');
  const rest = blocks.pop() ?? '';
  const updates: NotificationUpdate[] = [];
  for (const block of blocks) {
    const lines = block.split('\n');
    if (!lines.some(line => /^event: ?notification$/.test(line))) continue;
    try {
      const data: unknown = JSON.parse(lines.filter(line => line.startsWith('data:')).map(line => line.slice(5)).join('\n'));
      if (data && typeof data === 'object' && 'unread' in data && typeof data.unread === 'number') updates.push(data as NotificationUpdate);
    } catch { /* 깨진 이벤트는 다음 조회가 메운다 */ }
  }
  return { updates, rest };
}

// 화면을 보고 있는 동안만 연결한다. EventSource는 로그인 토큰을 머리말로 보낼 수 없어(주소에 넣으면 기록에 남는다) fetch로 읽는다
export function connectNotifications(onUpdate: (update: NotificationUpdate) => void): () => void {
  let stopped = false, failures = 0;
  let request: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let live = false;

  const refresh = () => loadUnread().then(unread => { if (!stopped) onUpdate({ unread }); }).catch(() => {});
  const again = (ms: number) => { clearTimeout(timer); timer = setTimeout(open, ms); };
  async function open(): Promise<void> {
    if (stopped || document.hidden || request) return;
    const current = request = new AbortController();
    let wait = 0;
    try {
      const response = await fetch(`${api.defaults.baseURL}/notifications/stream`, { headers: config().headers, signal: current.signal, cache: 'no-store' });
      if (response.status === 401) { stopped = true; return; }
      if (response.status === 204) wait = FULL_RETRY_MS;   // 자리가 없으면 조회로 대신한다
      else {
        if (!response.ok || !response.body) throw new Error(String(response.status));
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          live = true; failures = 0;
          const taken = takeEvents(buffer + value);
          buffer = taken.rest;
          if (!stopped) taken.updates.forEach(onUpdate);
        }
        wait = 1_000;   // 서버가 2분마다 끊는다. 바로 다시 붙는다
      }
    } catch { wait = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]; }
    finally {
      live = false;
      if (request === current) request = null;
      if (!stopped && !document.hidden) again(wait);
    }
  }
  const visibility = () => {
    if (document.hidden) { clearTimeout(timer); request?.abort(); request = null; }
    else { refresh(); open(); }
  };
  const poll = setInterval(() => { if (!document.hidden && !live) refresh(); }, POLL_MS);
  document.addEventListener('visibilitychange', visibility);
  refresh(); open();
  return () => {
    stopped = true;
    clearInterval(poll); clearTimeout(timer); request?.abort();
    document.removeEventListener('visibilitychange', visibility);
  };
}

// 방금, 5분 전, 3시간 전. 하루가 지나면 날짜
export function ago(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간 전`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export function dayGroup(iso: string, now = new Date()): '오늘' | '어제' | '이전' {
  const day = new Date(iso).toDateString();
  if (day === now.toDateString()) return '오늘';
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  return day === yesterday.toDateString() ? '어제' : '이전';
}

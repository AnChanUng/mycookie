import api from './api';
import { account } from './sync';

// 1:1 채팅의 웹소켓 연결. 채팅 창을 열어 둔 동안 여러 화면이 연결 하나를 함께 쓴다.
// 연결이 안 되면 live()가 false이고, 화면은 HTTP로 조회하고 보낸다
export interface DirectReaction { emoji: string; count: number; mine: boolean }
export interface DirectMessage { id: number; mine: boolean; text: string; at: string; reactions: DirectReaction[] }
export type DirectEvent =
  | { type: 'ready' }     // 붙었다. 끊긴 동안 놓친 것을 다시 읽는다
  | { type: 'down' }
  | { type: 'threads' }   // 대화 목록이 바뀌었다
  | { type: 'message'; threadId: number; message: DirectMessage }
  | { type: 'reactions'; threadId: number };
type Listener = (event: DirectEvent) => void;
type Frame = DirectEvent | { type: 'ping' } | { type: 'denied' }
  | { type: 'done'; ref: string; result: unknown } | { type: 'failed'; ref: string; error: string };

const RETRY_MS = [1_000, 3_000, 10_000, 30_000, 60_000];
const REPLY_MS = 8_000;
const SILENT_MS = 60_000;   // 서버는 25초마다 신호를 보낸다

/** 서버가 받아서 거절한 요청. HTTP로 다시 보내도 결과가 같다. */
export class DirectRefused extends Error {}

const listeners = new Set<Listener>();
const waiting = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
let socket: WebSocket | null = null;
let socketToken = '';
let live = false;
let failures = 0;
let refs = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let silence: ReturnType<typeof setTimeout> | undefined;

export const directLive = (): boolean => live;
const emit = (event: DirectEvent) => [...listeners].forEach(listener => listener(event));

function address(): string {
  const url = new URL(`${api.defaults.baseURL}/direct/socket`, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}

function close(): void {
  clearTimeout(retry); clearTimeout(silence);
  const old = socket;
  socket = null;
  if (old) { old.onopen = old.onmessage = old.onclose = null; old.close(); }
  for (const request of waiting.values()) { clearTimeout(request.timer); request.reject(new Error('closed')); }
  waiting.clear();
  if (live) { live = false; emit({ type: 'down' }); }
}

const OVERLOAD = 1013;   // 서버에 자리가 없거나 같은 계정의 연결이 너무 많다

function lost(code?: number): void {
  close();
  if (!listeners.size || document.hidden) return;
  // 서버를 다시 켤 때 모든 화면이 한꺼번에 붙지 않게 조금씩 흩는다
  if (code === OVERLOAD) failures = RETRY_MS.length;
  const wait = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)];
  retry = setTimeout(open, wait + Math.random() * wait);
}

function heard(): void {
  clearTimeout(silence);
  silence = setTimeout(() => lost(), SILENT_MS);
}

function open(): void {
  const token = account()?.token || '';
  if (socket || !token || !listeners.size || document.hidden || typeof WebSocket === 'undefined') return;
  let current: WebSocket;
  try { current = new WebSocket(address()); } catch { return; }
  socket = current;
  socketToken = token;
  heard();
  // 토큰은 주소에 넣으면 서버 기록에 남으므로 연결한 뒤에 보낸다
  current.onopen = () => current.send(JSON.stringify({ type: 'auth', token }));
  current.onclose = event => lost(event?.code);
  current.onmessage = ({ data }) => {
    let frame: Frame;
    try { frame = JSON.parse(String(data)); } catch { return; }
    heard();
    if (frame.type === 'ping') current.send('{"type":"pong"}');
    else if (frame.type === 'denied') close();   // 로그인이 끝났다. 다시 붙지 않는다
    else if (frame.type === 'done' || frame.type === 'failed') {
      const request = waiting.get(frame.ref);
      if (!request) return;
      waiting.delete(frame.ref); clearTimeout(request.timer);
      if (frame.type === 'done') request.resolve(frame.result);
      else request.reject(new DirectRefused(frame.error));
    } else {
      if (frame.type === 'ready') { live = true; failures = 0; }
      emit(frame);
    }
  };
}

function visibility(): void {
  if (document.hidden) close();
  else { failures = 0; open(); }
}

/** 채팅 창을 연 동안 소식을 받는다. 아무도 듣지 않으면 연결을 끊는다. */
export function joinDirect(listener: Listener): () => void {
  if (!listeners.size) document.addEventListener('visibilitychange', visibility);
  listeners.add(listener);
  if (socket && socketToken !== account()?.token) close();   // 다른 계정으로 바꿨다
  clearTimeout(retry);
  open();
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    document.removeEventListener('visibilitychange', visibility);
    failures = 0;
    close();
  };
}

/** 연결로 보내고 답을 기다린다. 서버가 거절하면 DirectRefused, 연결 문제면 다른 오류로 끝난다. */
export function askDirect(body: { type: 'send'; threadId: number; text: string; clientId: string }): Promise<DirectMessage>;
export function askDirect(body: { type: 'read'; threadId: number; last: number }): Promise<unknown>;
export function askDirect(body: object): Promise<unknown> {
  const current = socket;
  if (!live || !current) return Promise.reject(new Error('not connected'));
  const ref = String(++refs);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { waiting.delete(ref); reject(new Error('timeout')); }, REPLY_MS);
    waiting.set(ref, { resolve, reject, timer });
    current.send(JSON.stringify({ ...body, ref }));
  });
}

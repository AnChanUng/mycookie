// 알림: 로그인한 계정에만 보이고, 안 읽은 수, 목록, 읽음, 분류, 친구 수락, 설정, 실시간 이벤트가 맞게 움직이는지 확인한다
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.localStorage = memory(); globalThis.sessionStorage = memory();
globalThis.window = new EventTarget();
globalThis.document = Object.assign(new EventTarget(), { hidden: false, getElementById: () => null });
window.location = { href: 'http://localhost/', origin: 'http://localhost', hostname: 'localhost', pathname: '/' };
const originalError = console.error, errors = [];
console.error = (...a) => { if (!String(a[0]).startsWith('react-test-renderer is deprecated')) errors.push(a.join(' ')); };

// 서버 대신 쓰는 실시간 연결. push로 이벤트를 보낸다
let push, streamToken, streams = 0;
globalThis.fetch = async (url, options) => {
  assert.ok(String(url).endsWith('/notifications/stream'), url);
  streams++; streamToken = options.headers.Authorization;
  const encoder = new TextEncoder();
  const body = new ReadableStream({ start(controller) {
    push = text => controller.enqueue(encoder.encode(text));
    options.signal.addEventListener('abort', () => { try { controller.error(new Error('aborted')); } catch { /* 이미 닫힘 */ } });
  } });
  return { status: 200, ok: true, body };
};

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let view;
const text = n => typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : (n?.children || []).map(text).join('');
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 20)); });
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const lib = await server.ssrLoadModule('/src/notifications.ts');
  const { default: Bell } = await server.ssrLoadModule('/src/components/NotificationBell.tsx');

  // 이벤트가 여러 조각으로 나뉘어 와도 이어 붙이고, 심장 박동과 깨진 줄은 넘긴다
  const cut = lib.takeEvents('event:heartbeat\ndata:""\n\nevent:notification\ndata:{"unread":3}\n\nevent:notification\ndata:{"unr');
  assert.deepEqual(cut.updates, [{ unread: 3 }]);
  assert.deepEqual(lib.takeEvents(cut.rest + 'ead":4}\n\n').updates, [{ unread: 4 }]);
  assert.deepEqual(lib.takeEvents('event:notification\ndata:{깨짐\n\n').updates, []);
  const now = Date.parse('2026-12-22T10:00:00Z');
  assert.equal(lib.ago('2026-12-22T09:59:40Z', now), '방금');
  assert.equal(lib.ago('2026-12-22T09:15:00Z', now), '45분 전');
  assert.equal(lib.ago('2026-12-22T07:00:00Z', now), '3시간 전');

  const at = new Date().toISOString();
  const row = (id, extra) => ({ id, kind: 'QUEST', category: 'REWARD', title: `퀘스트 ${id}`, body: '', nickname: null, threadId: null, link: '/points', count: 1, at, read: false, ...extra });
  let items = [row(3, { kind: 'FRIEND_REQUEST', category: 'SOCIAL', title: '친구님이 친구 요청을 보냈어요', nickname: '친구', threadId: 7, link: null }), row(2), row(1, { read: true })];
  let settings = { social: true, reward: true, popup: true }, failing = false;
  const calls = [];
  const unread = () => items.filter(i => !i.read).length;
  api.defaults.adapter = async config => {
    calls.push(`${config.method} ${config.url}${config.params?.category ? ` ${config.params.category}` : ''}`);
    assert.equal(config.headers.Authorization, 'Bearer member');
    if (failing) throw new Error('offline');
    const body = config.data ? JSON.parse(config.data) : null;
    let data = {};
    if (config.url === '/notifications') { const c = config.params.category; data = { items: items.filter(i => c === 'all' || i.category.toLowerCase() === c), next: null, unread: unread() }; }
    else if (config.url === '/notifications/unread') data = { unread: unread() };
    else if (config.url === '/notifications/read') { items = items.map(i => (body.id ? i.id === body.id : i.id <= body.upTo) ? { ...i, read: true } : i); data = { unread: unread() }; }
    else if (config.url === '/notifications/settings') { if (body) settings = body; data = settings; }
    else if (config.method === 'delete') { items = items.filter(i => `/notifications/${i.id}` !== config.url); data = { unread: unread() }; }
    else if (config.url === '/direct/7/friend') { assert.equal(body.action, 'accept'); items = items.map(i => i.id === 3 ? { ...i, read: true } : i); }
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };

  await act(async () => { view = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(Bell))); });
  assert.equal(view.toJSON(), null, '로그인하지 않으면 종이 보이지 않는다');
  assert.equal(streams, 0, '로그인하지 않으면 연결하지 않는다');

  await act(async () => { localStorage.setItem('sync:account', JSON.stringify({ token: 'member', nickname: '회원' })); window.dispatchEvent(new Event('sync:change')); });
  await settle();
  const button = name => view.root.findAllByType('button').find(b => (b.props['aria-label'] || text(b)) === name);
  const page = () => text(view.toJSON());
  assert.ok(button('알림, 읽지 않은 알림 2개'));
  assert.equal(streamToken, 'Bearer member', '토큰은 주소가 아니라 머리말로 보낸다');

  await act(async () => push('event:notification\ndata:{"unread":120}\n\n')); await settle();
  assert.ok(page().includes('99+'));

  await act(async () => button('알림, 읽지 않은 알림 120개').props.onClick()); await settle();
  assert.ok(page().includes('친구님이 친구 요청을 보냈어요') && page().includes('오늘'));

  await act(async () => button('수락').props.onClick()); await settle();
  assert.ok(calls.includes('post /direct/7/friend') && page().includes('친구님과 친구가 됐어요.'));
  assert.equal(button('수락'), undefined, '수락하면 단추가 사라진다');

  await act(async () => button('등급과 포인트').props.onClick()); await settle();
  assert.ok(calls.includes('get /notifications reward') && !page().includes('친구 요청을'));
  assert.equal(button('모두 읽음'), undefined, '분류를 골라 보면 모두 읽음을 숨긴다');
  await act(async () => button('전체').props.onClick()); await settle();
  await act(async () => button('모두 읽음').props.onClick()); await settle();
  assert.equal(unread(), 0);
  assert.ok(button('알림'));

  // 열어 둔 동안 새 알림이 오면 목록을 다시 받고, 따로 띄우지 않는다
  items = [row(4, { title: '새 퀘스트' }), ...items];
  await act(async () => push(`event:notification\ndata:${JSON.stringify({ unread: 1, item: items[0], popup: true })}\n\n`)); await settle();
  assert.ok(page().includes('새 퀘스트'));
  await act(async () => button('새 퀘스트 알림 지우기').props.onClick()); await settle();
  assert.ok(!page().includes('새 퀘스트'));

  await act(async () => button('알림 설정').props.onClick()); await settle();
  const toggles = () => view.root.findAll(n => n.type === 'button' && n.props.role === 'switch');
  assert.deepEqual(toggles().map(t => t.props['aria-checked']), [true, true, true]);
  await act(async () => toggles()[0].props.onClick()); await settle();
  assert.equal(settings.social, false);
  failing = true;
  await act(async () => toggles()[0].props.onClick()); await settle();
  assert.equal(toggles()[0].props['aria-checked'], false, '저장하지 못하면 되돌린다');
  assert.ok(page().includes('저장하지 못했어요'));
  await act(async () => button('알림 목록으로').props.onClick()); await settle();
  assert.ok(page().includes('알림을 불러오지 못했어요'));
  failing = false;
  await act(async () => button('다시 시도').props.onClick()); await settle();
  assert.ok(page().includes('퀘스트 2'));

  // 화면을 가리면 연결을 닫고, 돌아오면 다시 붙는다
  const before = streams;
  await act(async () => { document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); }); await settle();
  assert.equal(streams, before);
  await act(async () => { document.hidden = false; document.dispatchEvent(new Event('visibilitychange')); }); await settle();
  assert.equal(streams, before + 1);

  await act(async () => { localStorage.removeItem('sync:account'); window.dispatchEvent(new Event('sync:change')); }); await settle();
  assert.equal(view.toJSON(), null, '로그아웃하면 사라진다');
  assert.deepEqual(errors, []);
  console.log('PASS: 알림 종, 실시간 이벤트, 목록, 읽음, 분류, 수락, 삭제, 설정');
} finally {
  if (view) await act(() => view.unmount());
  await server.close(); console.error = originalError;
}

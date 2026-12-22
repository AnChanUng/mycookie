import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

// 첫 화면 순위 카드와 전체 순위: 푼 문제 수를 서버에 알린 뒤 순위를 받는지 확인한다.
// 이 요청이 빠지면 로그인하지 않은 방문자의 순위와 등급이 마지막 값에 멈춘다
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = new EventTarget();
// Object.keys(localStorage)로 기록을 찾으므로 실제 저장소처럼 값을 속성으로 둔다
const store = Object.create({
  getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; },
  setItem(k, v) { this[k] = String(v); },
  removeItem(k) { delete this[k]; },
});
globalThis.localStorage = store;
globalThis.sessionStorage = { getItem: () => String(Date.now()), setItem() {} };
const solve = (bank, ...ids) => store.setItem(`exam-progress:${bank}`, JSON.stringify({ stats: Object.fromEntries(ids.map(id => [id, { c: 1, w: 0 }])) }));

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const oldError = console.error; const errors = [];
console.error = (...a) => { if (!String(a[0]).startsWith('react-test-renderer is deprecated')) errors.push(a.join(' ')); };
let view;
const text = n => typeof n === 'string' ? n : (n?.children || []).map(text).join('');
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const { default: HomeRank } = await server.ssrLoadModule('/src/components/HomeRank.tsx');
  const { default: RankPage } = await server.ssrLoadModule('/src/pages/RankPage.tsx');
  let calls = []; let failPut = false;
  const top = Array.from({ length: 8 }, (_, i) => ({ rank: i + 1, nickname: `사용자${i + 1}`, count: 100 - i, me: i === 7, tier: 'BRONZE', tierName: '동 쿠키', division: 1 }));
  api.defaults.adapter = async config => {
    if (config.url !== '/rank/solved') return { data: [], status: 200, statusText: 'OK', headers: {}, config };
    calls.push({ method: config.method, body: config.data && JSON.parse(config.data), auth: config.headers.Authorization });
    if (config.method === 'put' && failPut) throw new Error('offline');
    return { data: config.method === 'put' ? {} : { top, me: top[7], totalSolved: 772, totalSolvers: 8 }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const open = async Component => {
    calls = [];
    await act(async () => { view = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(Component))); for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); });
    const shown = text(view.toJSON());
    await act(() => view.unmount()); view = null;
    return shown;
  };
  const methods = () => calls.map(c => c.method).join(',');

  await open(HomeRank);
  assert.equal(methods(), 'get', 'nothing solved: no report');

  solve('kdb', 'a', 'b'); solve('topics', 'c');
  store.setItem('exam-progress:broken', '{');
  assert.ok((await open(HomeRank)).includes('사용자1'));
  assert.equal(methods(), 'put,get', 'report first, then read the ranking');
  assert.equal(calls[0].body.count, 3);
  assert.ok(calls[0].body.visitorId);

  await open(RankPage);
  assert.equal(methods(), 'get', 'same count is not sent again');

  solve('kdb', 'a', 'b', 'd');
  failPut = true;
  assert.ok((await open(RankPage)).includes('사용자8'), 'ranking still shows when the report fails');
  assert.equal(methods(), 'put,get');
  failPut = false;
  await open(RankPage);
  assert.equal(methods(), 'put,get', 'failed report is retried');
  assert.equal(calls[0].body.count, 4);

  store.setItem('sync:account', JSON.stringify({ id: 7, nickname: '회원', token: 't' }));
  await open(HomeRank);
  assert.equal(calls[0].method, 'put', 'login links this device to the account');
  assert.equal(calls[0].auth, 'Bearer t');

  // NCS와 인적성 화면은 내렸다. 홈의 인적성 칸이 바깥 SKCT 모의고사를 새 탭으로 연다
  const main = await readFile(new URL('../src/pages/Main.tsx', import.meta.url), 'utf8');
  assert.ok(main.includes("href: 'https://cbt.linkareer.com/exam/detail/1231'"), 'SKCT link');
  assert.ok(main.includes('target="_blank" rel="noopener noreferrer"'));
  assert.ok(!main.includes('다우'));
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('PASS: solved count reported before ranking, only when changed, retried after failure, linked on login; SKCT external link.');
} finally { if (view) await act(() => view.unmount()); await server.close(); console.error = oldError; }

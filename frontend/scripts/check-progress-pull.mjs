import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

// 새 기기에서 로그인하면 문제집을 하나씩 열지 않아도 다른 기기 기록이 학습 통계와 오답노트에 보이는지 본다.
// 서버는 흉내 낸다. 전체 기록 API 자체는 백엔드 테스트(CrossDeviceProgressTest)가 맡는다
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.localStorage = memory();
globalThis.sessionStorage = memory();
globalThis.window = Object.assign(new EventTarget(), { location: { href: 'http://test.invalid/weak', origin: 'http://test.invalid', search: '', pathname: '/weak', host: 'test.invalid' }, scrollTo() {}, matchMedia: () => ({ matches: false }) });
globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible', referrer: '' });
const oldError = console.error, errors = [];
console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.join(' ')); };
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const settle = () => new Promise(resolve => setTimeout(resolve, 30));
const text = n => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : (n?.children || []).map(text).join(''));
const users = { A: { id: 1, nickname: 'A', token: 'A' }, B: { id: 2, nickname: 'B', token: 'B' } };
let view;
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const sync = await server.ssrLoadModule('/src/sync.ts');
  const { pullAllProgress, useProgressPull } = await server.ssrLoadModule('/src/hooks/useExamProgress.ts');
  const { ACCOUNT_BANKS } = await server.ssrLoadModule('/src/accountRecords.ts');
  const { collectLearning } = await server.ssrLoadModule('/src/learningStats.ts');
  const { default: WeakPage } = await server.ssrLoadModule('/src/pages/WeakPage.tsx');
  // 실제 로그인(setAccount)처럼 기기 기록의 주인을 먼저 확인하고 계정을 바꾼다
  const login = name => {
    if (name) { sync._claimDeviceRecordsForTest(users[name]); localStorage.setItem('sync:account', JSON.stringify(users[name])); }
    else localStorage.removeItem('sync:account');
    window.dispatchEvent(new Event('sync:change'));
  };
  const stored = key => JSON.parse(localStorage.getItem(`exam-progress:${key}`) || 'null');

  const remote = { A: {}, B: {} };
  const calls = [];
  let down = false, hold = null;
  api.defaults.adapter = async config => {
    const token = String(config.headers.Authorization || '').replace('Bearer ', '');
    calls.push(`${config.method} ${config.url} ${token}`);
    if (hold) await hold;
    if (down) throw Object.assign(new Error('server down'), { response: { status: 503, headers: {} } });
    const ok = data => ({ data, status: 200, statusText: 'OK', headers: {}, config });
    if (config.method === 'get' && config.url === '/exam/progress') {
      return ok({ records: Object.fromEntries(Object.entries(remote[token]).map(([k, v]) => [k, JSON.stringify(v)])) });
    }
    const bank = config.url.split('/').at(-1);
    if (config.method === 'put') remote[token][bank] = JSON.parse(JSON.parse(config.data).data);
    return ok({ data: remote[token][bank] ? JSON.stringify(remote[token][bank]) : null });
  };
  const gets = () => calls.filter(c => c.startsWith('get /exam/progress'));

  // 다른 기기에서 푼 기록: 공개 문제은행 하나와 주제별 통합 문제집
  const now = Date.now();
  const topics = ACCOUNT_BANKS.find(b => b.key === 'topics');
  const bank = ACCOUNT_BANKS.find(b => b.key !== 'topics' && b.key !== 'bug-hunt' && b.ready !== false && b.questions.length > 1);
  const [t1, t2] = topics.questions;
  const [q1] = bank.questions;
  remote.A.topics = { stats: { [t1.id]: { c: 0, w: 1, last: 'w', at: now - 1000 }, [t2.id]: { c: 1, w: 0, last: 'r', at: now - 900 } }, history: [], marks: {}, updatedAt: now - 900 };
  remote.A[bank.key] = { stats: { [q1.id]: { c: 0, w: 2, last: 'w', at: now - 800 } }, history: [{ at: now - 800, mode: 'exam', score: 0, total: 1 }], marks: {}, updatedAt: now - 800 };
  remote.A['cs-notes-v1'] = { completed: { db: { done: true, at: 1 } } };

  // 로그인하지 않았으면 서버를 부르지 않는다
  assert.equal(await pullAllProgress(), null);
  assert.equal(calls.length, 0, 'guest never calls the server');

  // 오답노트를 먼저 열어 두고(빈 화면), 공통 틀의 훅을 함께 띄운다
  function Frame() { useProgressPull(); return React.createElement(MemoryRouter, { initialEntries: ['/weak'] }, React.createElement(WeakPage)); }
  await act(async () => { view = TestRenderer.create(React.createElement(Frame)); });
  assert.ok(text(view.toJSON()).includes('아직 틀린 문제가 없어요'));
  assert.equal(collectLearning(null).solved, 0);
  let fired = 0;
  window.addEventListener('records:change', () => { fired++; });

  // 로그인하면 문제집을 열지 않아도 한 번의 요청으로 모든 기록을 받는다
  await act(async () => { login('A'); await settle(); });
  assert.deepEqual(gets(), ['get /exam/progress A'], 'one request for every bank');
  assert.equal(stored('topics').stats[t1.id].last, 'w');
  assert.equal(stored(bank.key).stats[q1.id].w, 2);
  assert.equal(localStorage.getItem('exam-progress:cs-notes-v1'), null, 'non-progress record is not stored as progress');
  assert.equal(fired, 1, 'screens are told that records changed');
  const learning = collectLearning(users.A);
  assert.equal(learning.solved, 3);
  assert.equal(learning.wrongOpen, 2, 'wrong-answer count for the first screen');
  assert.equal(learning.week, 3);
  assert.equal(learning.streak, 1);
  assert.equal(learning.recent.length, 3);
  // 열려 있던 오답노트가 새 기록으로 다시 그려지고, 주제별 통합 문제집의 오답도 들어간다
  const page = text(view.toJSON());
  assert.ok(!page.includes('아직 틀린 문제가 없어요'), 'open page re-renders after the pull');
  const rows = view.root.findAll(n => n.type === 'li' && n.parent?.props.className === 'weak-list').map(text);
  assert.ok(rows.some(r => r.includes(topics.name)), 'topic bank wrong answers are listed');
  assert.ok(rows.some(r => r.includes(bank.name)));
  assert.equal(text(view.root.find(n => n.props.className === 'weak-left')), '2문제');

  // 받은 직후에는 다시 받지 않는다(창으로 돌아와도, 다른 화면이 불러도)
  window.dispatchEvent(new Event('focus'));
  assert.equal(await pullAllProgress(), null);
  await settle();
  assert.equal(gets().length, 1, 'no second request right after a pull');
  assert.ok(!calls.some(c => c.startsWith('put')), 'nothing to upload when the device only received');

  // 합치는 규칙은 그대로: 문제별로 더 최근 풀이가 남고, 이 기기에만 있는 기록은 서버로 올라간다
  localStorage.setItem('exam-progress:topics', JSON.stringify({ ...stored('topics'), stats: { ...stored('topics').stats, [t1.id]: { c: 1, w: 1, last: 'r', at: now } } }));
  localStorage.setItem('exam-progress:bug-hunt', JSON.stringify({ stats: { x: { c: 1, w: 0, last: 'r', at: now } }, history: [], marks: {} }));
  remote.A.topics.stats[t2.id] = { c: 1, w: 1, last: 'w', at: now + 5 };
  let result;
  await act(async () => { result = await pullAllProgress({ force: true }); await settle(); });
  assert.deepEqual(result, { changed: true });
  assert.equal(stored('topics').stats[t1.id].last, 'r', 'newer local answer wins');
  assert.equal(stored('topics').stats[t2.id].last, 'w', 'newer remote answer wins');
  assert.equal(remote.A.topics.stats[t1.id].last, 'r', 'merged record goes back to the server');
  assert.ok(remote.A['bug-hunt'].stats.x, 'device-only record is uploaded');
  assert.ok(calls.every(c => c.endsWith(' A')), 'only the logged-in account is used');

  // 실패해도 기록과 화면은 그대로이고, 다음 기회에 다시 받는다
  const before = localStorage.getItem('exam-progress:topics');
  remote.A.topics.stats[t2.id] = { c: 2, w: 1, last: 'r', at: now + 10 };
  down = true;
  await assert.rejects(pullAllProgress({ force: true }));
  assert.equal(localStorage.getItem('exam-progress:topics'), before);
  down = false;
  const realNow = Date.now;
  // 다시 받을 때가 된 뒤(직전에 받은 지 10분이 지난 뒤) 창으로 돌아온다
  Date.now = () => realNow() + 11 * 60 * 1000;
  try {
    await act(async () => { window.dispatchEvent(new Event('focus')); await settle(); });
  } finally { Date.now = realNow; }
  assert.equal(stored('topics').stats[t2.id].last, 'r', 'failed pull is retried on the next chance');

  // 받는 사이 다른 계정으로 바뀌면 앞 계정 기록을 이 기기에 쓰지 않는다
  await act(async () => { login(null); await settle(); });
  assert.ok(stored('topics'), 'logout keeps device records');
  remote.B.kdb = { stats: { b1: { c: 1, w: 0, last: 'r', at: now } }, history: [], marks: {} };
  remote.A.late = { stats: { a9: { c: 0, w: 1, last: 'w', at: now } }, history: [], marks: {} };
  await act(async () => { login('A'); await settle(); });
  assert.ok(stored('late'), 'logging in again pulls right away');
  remote.A.later = { stats: { a10: { c: 0, w: 1, last: 'w', at: now } }, history: [], marks: {} };
  let release;
  hold = new Promise(resolve => { release = resolve; });
  const stale = pullAllProgress({ force: true });
  await act(async () => { login('B'); hold = null; release(); await settle(); });
  assert.equal(await stale, null);
  assert.equal(stored('later'), null, 'in-flight records of the previous account are dropped');
  assert.equal(stored('topics'), null, 'switching accounts clears the previous account records');
  assert.equal(stored('late'), null);
  assert.deepEqual(Object.keys(stored('kdb').stats), ['b1'], 'the new account gets only its own records');
  assert.equal(collectLearning(users.B).wrongOpen, 0);
  assert.ok(text(view.toJSON()).includes('아직 틀린 문제가 없어요'), 'open page shows the new account, not the previous one');
  assert.ok(!remote.B.topics && !remote.B.late && !remote.B['bug-hunt'], 'previous account records never reach the new account');

  // 공통 틀이 이 일을 맡고, 순위 화면은 따로 문제집 수만큼 부르지 않는다
  const read = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
  assert.match(read('components/Layout.tsx'), /useProgressPull\(\)/);
  assert.doesNotMatch(read('rankReport.ts') + read('pages/RankPage.tsx') + read('components/HomeRank.tsx'), /syncAllProgress|BANKS/);
  for (const file of ['pages/Main.tsx', 'pages/AccountPage.tsx', 'components/MemberMenu.tsx', 'pages/WeakPage.tsx']) {
    assert.match(read(file), /useRecordsVersion\(\)/, `${file} recounts after a pull`);
  }
  assert.deepEqual(errors, []);
  console.log('Progress pull passed: one request on login, merged into device records, screens recount, throttled, retried after failure, device-only upload, account switch isolation, topic bank in wrong-answer note.');
} finally {
  if (view) await act(() => view.unmount());
  await server.close();
  console.error = oldError;
}

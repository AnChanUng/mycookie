// 포인트 상점: 대표 아이콘도 카드 테마 · 아이콘 테두리처럼 한 줄 진열대로 넘기고, 레어 · 전설 품목은 표시가 붙는다
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const memory = new Map([['sync:account', JSON.stringify({ token: 'test-token', nickname: '테스터', userId: 1 })]]);
globalThis.localStorage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k), key: () => null, length: 0 };
globalThis.sessionStorage = globalThis.localStorage;
globalThis.window = Object.assign(new EventTarget(), { innerWidth: 1400, location: { origin: 'http://test.invalid', host: 'test.invalid', pathname: '/shop' } });
globalThis.document = Object.assign(new EventTarget(), { hidden: false, visibilityState: 'visible' });
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let view;
const text = n => typeof n === 'string' ? n : (n?.children || []).map(text).join('');
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const { default: Shop } = await server.ssrLoadModule('/src/pages/PointShopPage.tsx');
  const avatars = ['🍩', '🍓', '🧸', '🐹', '🌸', '🎀', '🦋', '🦄', '👑', '🌷', '🔮', '🌌'];
  // 아이콘이 많아져도 쪽을 나누지 않고 한 줄에 모두 놓는다
  const extra = Array.from({ length: 11 }, (_, i) => `avatar:x${i}`);
  const shop = [...avatars.map(a => ({ key: `avatar:${a}`, price: { '🌷': 10, '🔮': 5000, '🌌': 10000 }[a] || 300 })), ...extra.map(key => ({ key, price: 300 })),
    { key: 'theme:opal', price: 5000 }, { key: 'theme:nebula', price: 10000 }, { key: 'frame:galaxy', price: 10000 }, { key: 'frame:phoenix', price: 30000 }, { key: 'theme:eclipse', price: 30000 }];
  api.defaults.adapter = async config => {
    const data = config.url === '/points/attend' ? { earned: 0 } : { balance: 100, streak: 1, attendedToday: true, owned: [], history: [], shop, todaySolved: 0, quests: [], pendingSolved: 0, dailySolvedCap: 100 };
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  await act(async () => { view = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(Shop))); });
  await act(async () => { await new Promise(r => setTimeout(r, 50)); });
  assert.equal(view.root.findAll(n => n.props.className === 'ps-page').length, 0, '쪽 나눔 없음');
  const rows = view.root.findAll(n => n.type === 'ul' && n.props.className === 'ps-grid');
  assert.deepEqual(rows.map(r => r.props['aria-label']), ['대표 아이콘', '카드 테마', '아이콘 테두리'], '세 줄 모두 같은 진열대');
  assert.equal(rows[0].findAll(n => n.type === 'li' && /ps-item/.test(n.props.className || '')).length, 23, '대표 아이콘 23개가 한 줄에');
  const prices = row => row.findAll(n => n.props.className === 'ps-price').map(n => Number(text(n).replace(/[^0-9]/g, '')));
  rows.forEach(r => assert.deepEqual(prices(r), prices(r).sort((a, b) => a - b), '싼 것부터'));
  assert.ok(text(rows[0].findAll(n => n.type === 'li')[0]).includes('튤립'), '가장 싼 튤립이 맨 앞');
  // 로그인 전 미리 보기와 꾸미기 화면이 쓰는 목록도 서버 가격 순서와 같다
  const java = readFileSync(new URL('../../backend/src/main/java/com/csstudy/backend/service/PointService.java', import.meta.url), 'utf8');
  const price = {};
  for (const [, list, p] of java.matchAll(/for \(String a : List\.of\(([^)]*)\)\) m\.put\("avatar:" \+ a, (\d+)L\)/g)) for (const [, a] of list.matchAll(/"([^"]+)"/g)) price[`avatar:${a}`] = Number(p);
  for (const [, key, p] of java.matchAll(/m\.put\("([^"]+:[^"]+)", (\d+)L\)/g)) price[key] = Number(p);
  const { SHOP_AVATARS, PROFILE_THEMES, PROFILE_FRAMES } = await server.ssrLoadModule('/src/data/profileOptions.ts');
  for (const keys of [SHOP_AVATARS.map(a => `avatar:${a}`), PROFILE_THEMES.filter(t => t.shop).map(t => `theme:${t.key}`), PROFILE_FRAMES.filter(t => t.shop).map(t => `frame:${t.key}`)]) {
    const order = keys.map(k => price[k]).filter(Boolean);
    assert.ok(order.length >= 10, '서버 가격을 읽음');
    assert.deepEqual(order, [...order].sort((a, b) => a - b), '목록도 가격순');
  }
  const all = text(view.toJSON());
  assert.ok(all.includes('레어') && all.includes('전설'), '레어 · 전설 표시');
  assert.ok(all.includes('수정구슬 아이콘') && all.includes('은하 아이콘') && all.includes('오팔 테마') && all.includes('성운 테마'));
  assert.ok(view.root.findAll(n => /ps-item legend/.test(n.props.className || '')).length >= 3, '전설 품목은 전설 카드');
  // 신화 품목은 맨 위에 크게 한 번만 나오고, 줄 진열대에는 겹쳐 나오지 않는다
  assert.equal(view.root.findAll(n => /^ps-myth( |$)/.test(n.props.className || '')).length, 2, '신화 품목 2개');
  assert.ok(!text(rows[1]).includes('개기일식') && !text(rows[2]).includes('불사조'), '진열대에는 신화 없음');
  // 내역은 별도 화면으로 옮겼다
  assert.ok(!all.includes('최근 30건') && view.root.findAll(n => n.type === 'a' && n.props.href === '/points').length === 1, '포인트 내역 링크');
  // 입어보기: 사지 않은 아이템을 내 프로필에 씌워 보고, 다른 종류를 함께 입고, 벗을 수 있다
  const press = async label => { await act(async () => { view.root.findAll(n => n.type === 'button' && n.props['aria-label'] === label)[0].props.onClick(); await new Promise(r => setTimeout(r, 20)); }); };
  const dialog = () => view.root.findAll(n => n.type === 'dialog')[0];
  const card = () => dialog().findAll(n => n.type === 'section' && n.props['aria-label'] === '입어본 프로필')[0];
  await press('개기일식 테마 입어보기');
  assert.ok(card().props.className.includes('theme-mythic'), '테마를 입은 카드');
  assert.ok(text(dialog()).includes('29,900P 부족') && !text(dialog()).includes('이대로 적용'), '사지 않으면 적용할 수 없음');
  await press('닫기');
  assert.equal(dialog(), undefined);
  await press('불사조 입어보기');
  assert.ok(card().props.className.includes('theme-mythic') && card().findAll(n => /frame-phoenix/.test(n.props.className || '')).length, '테마와 테두리를 함께');
  assert.ok(text(dialog()).includes('모두 사면 60,000P'), '합계');
  await press('개기일식 테마 벗기');
  assert.ok(!card().props.className.includes('theme-mythic'), '벗기');
  await press('닫기');
  // 목표: 하트로 정하고, 남은 포인트와 걸릴 날을 보여 주고, 다시 누르면 비운다
  const base = api.defaults.adapter;
  const puts = [];
  api.defaults.adapter = async config => {
    const res = await base(config);
    if (config.url !== '/points/goal') return res;
    const item = JSON.parse(config.data).item;
    puts.push(item);
    return { ...res, data: { ...res.data, goal: item && { key: item, price: 30000, daysLeft: 33 } } };
  };
  const goalCard = () => view.root.findAll(n => n.type === 'section' && n.props['aria-label'] === '목표 아이템')[0];
  assert.equal(goalCard(), undefined, '목표가 없으면 카드 없음');
  await press('불사조 목표로 정하기');
  assert.ok(text(goalCard()).includes('불사조') && text(goalCard()).includes('29,900P') && text(goalCard()).includes('약 33일'), '목표 카드');
  assert.ok(!goalCard().findAll(n => n.type === 'button' && text(n) === '사기').length, '모자라면 사기 없음');
  await press('불사조 목표로 정하기');
  assert.equal(goalCard(), undefined, '다시 누르면 비움');
  assert.deepEqual(puts, ['frame:phoenix', null]);
  api.defaults.adapter = base;
  // 상점에는 아이템만 둔다. 퀘스트와 포인트 받는 법은 /quests 화면에 있다
  assert.ok(!all.includes('20, 50, 100, 150, 300P') && !all.includes('문제 풀러 가기'), '상점에는 퀘스트 · 받는 법 없음');
  const { default: Quests } = await server.ssrLoadModule('/src/pages/QuestPage.tsx');
  let quests;
  await act(async () => { quests = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(Quests))); });
  assert.ok(text(quests.toJSON()).includes('20, 50, 100, 150, 300P'), '퀘스트 화면에 승급 포인트 안내');
  quests.unmount();
  // 포인트 내역: 산 아이템 이름, 예전 기록의 기호 정리, 이어 보기
  const asked = [];
  api.defaults.adapter = async config => {
    asked.push(config.params);
    const data = config.params.before ? { balance: 70, next: null, entries: [{ id: 1, amount: 10, reason: 'ATTEND', memo: '출석 7일째 \u00b7 연속 출석 보너스', at: '2026-12-19T01:00:00Z' }] }
      : { balance: 70, next: 2, entries: [{ id: 3, amount: -5000, reason: 'PURCHASE', memo: 'theme:opal', at: '2026-12-21T01:00:00Z' }, { id: 2, amount: -20, reason: 'PURCHASE', memo: '상점 구매', at: '2026-12-21T00:00:00Z' }] };
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  const wait = () => new Promise(r => setTimeout(r, 30));
  const { default: History } = await server.ssrLoadModule('/src/pages/PointHistoryPage.tsx');
  let history;
  await act(async () => { history = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(History))); });
  await act(wait);
  assert.ok(text(history.toJSON()).includes('오팔 테마') && text(history.toJSON()).includes('-5,000P'), '산 아이템 이름과 금액');
  await act(async () => { history.root.findAll(n => n.type === 'button' && text(n) === '더 보기')[0].props.onClick(); });
  await act(wait);
  assert.deepEqual(asked.at(-1), { type: 'all', before: 2 });
  assert.equal(history.root.findAll(n => n.type === 'section').length, 2, '날짜별 묶음');
  assert.ok(text(history.toJSON()).includes('출석 7일째, 연속 출석 보너스'), '구분 기호는 쉼표로');
  await act(async () => { history.root.findAll(n => n.type === 'input')[2].props.onChange(); });
  await act(wait);
  assert.deepEqual(asked.at(-1), { type: 'spent' });
  await act(async () => history.unmount());
  console.log('PASS: 대표 아이콘 한 줄 진열대, 레어 · 전설 테마 · 아이콘 표시');
} finally {
  if (view) await act(async () => view.unmount());
  await server.close();
}

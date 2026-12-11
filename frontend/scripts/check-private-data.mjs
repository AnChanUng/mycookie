import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

// 자료 관리 화면: 화면 코드에 남은 소유자 자료를 서버로 옮기는 흐름과 올리기 전 검사를 확인한다.
// 서버는 흉내 낸다(메모리 저장소). 실제 권한 확인은 백엔드 테스트(OwnerDocumentTest, PrivateBankDataTest)가 맡는다
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const saved = new Map();
globalThis.localStorage = { getItem: k => saved.get(k) || null, setItem: (k, v) => saved.set(k, v), removeItem: k => saved.delete(k) };
globalThis.window = new EventTarget();
window.location = { href: 'http://localhost/', origin: 'http://localhost' };
window.confirm = () => true;
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
let view;
const text = n => (typeof n === 'string' ? n : (n?.children || []).map(text).join(''));
try {
  const { PRIVATE_DOCS, PRIVATE_BANKS, DOC_MAX_CHARS, BANKS_MAX_CHARS, privateProblem } = await server.ssrLoadModule('/src/privateDocs.js');
  const { BUNDLED } = await server.ssrLoadModule('/src/privateDocsBundled.js');
  const keys = [...PRIVATE_DOCS.filter(d => !d.serverOnly).map(d => d.key), PRIVATE_BANKS.key];
  // 처음부터 서버에만 두는 자료는 화면 코드에서 옮길 것이 없어, 목록에는 보이지만 옮기기에서는 건너뛴다
  const serverOnly = PRIVATE_DOCS.filter(d => d.serverOnly).length;

  // 옮길 자료는 문서 이름마다 하나씩 있고, JSON으로 바꿔도 그대로이며, 서버가 받는 크기 안이다
  assert.deepEqual(Object.keys(BUNDLED).sort(), [...keys].sort(), '문서 이름과 옮길 자료가 짝이 맞아야 함');
  for (const key of keys) {
    const value = await BUNDLED[key]();
    assert.deepEqual(JSON.parse(JSON.stringify(value)), value, `${key}: JSON으로 바꿔도 같아야 함`);
    assert.equal(privateProblem(key, value), '', `${key}: 올리기 전 검사를 통과해야 함`);
    assert.ok(JSON.stringify(value).length < (key === PRIVATE_BANKS.key ? BANKS_MAX_CHARS : DOC_MAX_CHARS));
  }
  assert.ok(privateProblem('experiences', {}), '빈 객체는 올리지 않음');
  assert.ok(privateProblem('experiences', 'text'), '글자는 올리지 않음');
  assert.ok(privateProblem(PRIVATE_BANKS.key, [{ name: '묶음' }]), '문제집 묶음 모양이 아니면 올리지 않음');
  assert.ok(privateProblem('experiences', { big: 'x'.repeat(DOC_MAX_CHARS) }).includes('너무 커요'));

  // 서버 흉내: 주소별 저장소. '경험 정리'는 이미 서버에 있다고 둔다
  const store = new Map([['/private/docs/experiences', { data: { EXPERIENCES: [{ id: 'server-copy' }] }, updatedAt: '2026-12-01T00:00:00Z' }]]);
  const puts = [];
  const { default: api } = await server.ssrLoadModule('/src/api.js');
  api.get = async url => ({ data: store.get(url) || { data: null, updatedAt: null } });
  api.put = async (url, body) => {
    puts.push(url);
    // 서버처럼 JSON으로 저장했다가 돌려준다
    store.set(url, { data: JSON.parse(JSON.stringify(body.data)), updatedAt: '2026-12-11T00:00:00Z' });
    return { data: { ok: true, updatedAt: '2026-12-11T00:00:00Z' } };
  };

  const { default: Page } = await server.ssrLoadModule('/src/pages/PrivateDataPage.jsx');
  await act(async () => { view = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(Page, { back: { to: '/', label: '← 돌아가기' } }))); });
  const rowsText = () => view.root.findByType('tbody').findAllByType('tr').map(text);
  const settle = async () => { for (let i = 0; i < 40; i++) await act(async () => { await new Promise(r => setTimeout(r, 5)); }); };
  await settle();
  assert.equal(rowsText().length, keys.length + serverOnly);
  assert.equal(rowsText().filter(t => t.includes('저장됨')).length, 1, '처음에는 한 건만 서버에 있음');
  assert.equal(rowsText().filter(t => t.includes('아직 없음')).length, keys.length - 1 + serverOnly);

  // 서버로 옮기기: 이미 있는 자료는 건너뛰고 나머지를 올린 뒤 다시 읽어 확인한다
  const button = label => view.root.findAllByType('button').find(b => text(b) === label);
  await act(async () => { button('서버로 옮기기').props.onClick(); });
  await settle();
  assert.equal(puts.length, keys.length - 1, '이미 있는 자료는 덮어쓰지 않음');
  assert.ok(!puts.includes('/private/docs/experiences'));
  assert.ok(puts.includes('/private/bank-data'), '비공개 문제집은 전용 주소로 올림');
  assert.equal(store.get('/private/docs/experiences').data.EXPERIENCES[0].id, 'server-copy');
  assert.equal(rowsText().filter(t => t.includes('저장됨')).length, keys.length);
  assert.equal(rowsText().filter(t => t.includes('올린 내용과 서버 내용이 같아요')).length, keys.length - 1);
  assert.ok(text(view.root.findByProps({ role: 'status' })).includes(`옮김 ${keys.length - 1}건, 건너뜀 1건, 실패 0건`));
  assert.deepEqual(store.get('/private/bank-data').data, await BUNDLED[PRIVATE_BANKS.key]());

  // 덮어쓰기를 켜면 이미 있는 자료도 올린다
  await act(async () => { view.root.findByProps({ type: 'checkbox' }).props.onChange({ target: { checked: true } }); });
  puts.length = 0;
  await act(async () => { button('서버로 옮기기').props.onClick(); });
  await settle();
  assert.equal(puts.length, keys.length);
  assert.ok(store.get('/private/docs/experiences').data.EXPERIENCES.length > 1);

  // 권한이 없으면 실패로 알린다
  api.put = async () => { throw Object.assign(new Error('forbidden'), { response: { status: 403 } }); };
  await act(async () => { button('서버로 옮기기').props.onClick(); });
  await settle();
  assert.ok(text(view.root.findByProps({ role: 'alert' })).includes(`실패 ${keys.length}건`));
  assert.equal(rowsText().filter(t => t.includes('소유자 계정으로 로그인')).length, keys.length);
  console.log(`private data ok: ${keys.length} documents, move, skip existing, overwrite, verify, forbidden`);
} finally {
  if (view) await act(async () => view.unmount());
  await server.close();
}

import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { FIXTURES, privateUrl } from './private-fixtures.mjs';

// 자료 관리 화면: 서버 자료의 상태 표, 전체 내려받기, 파일 올리기와 올리기 전 검사를 확인한다.
// 서버는 흉내 낸다(메모리 저장소, 지어낸 예시 자료). 실제 권한 확인은 백엔드 테스트(OwnerDocumentTest, PrivateBankDataTest)가 맡는다
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const saved = new Map();
globalThis.localStorage = { getItem: k => saved.get(k) || null, setItem: (k, v) => saved.set(k, v), removeItem: k => saved.delete(k) };
globalThis.window = new EventTarget();
window.location = { href: 'http://localhost/', origin: 'http://localhost' };
window.confirm = () => true;
// 내려받기는 파일 내용을 잡아 둔다
const downloads = [];
URL.createObjectURL = blob => { downloads.push(blob); return 'blob:example'; };
URL.revokeObjectURL = () => {};
globalThis.document = { createElement: () => ({ click() {} }) };
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
let view;
const text = n => (typeof n === 'string' ? n : (n?.children || []).map(text).join(''));
try {
  const { PRIVATE_DOCS, PRIVATE_BANKS, DOC_MAX_CHARS, privateProblem } = await server.ssrLoadModule('/src/privateDocs.js');
  const { loadPrivate } = await server.ssrLoadModule('/src/hooks/usePrivateDoc.js');
  const keys = [...PRIVATE_DOCS.map(d => d.key), PRIVATE_BANKS.key];

  // 올리기 전 검사: 예시 자료는 통과하고, 모양이 틀리거나 너무 크면 막는다
  for (const [key, value] of Object.entries(FIXTURES)) assert.equal(privateProblem(key, value), '', `${key}: 올리기 전 검사를 통과해야 함`);
  assert.ok(privateProblem('experiences', {}), '빈 객체는 올리지 않음');
  assert.ok(privateProblem('experiences', 'text'), '글자는 올리지 않음');
  assert.ok(privateProblem(PRIVATE_BANKS.key, [{ name: '묶음' }]), '문제집 묶음 모양이 아니면 올리지 않음');
  assert.ok(privateProblem('experiences', { big: 'x'.repeat(DOC_MAX_CHARS) }).includes('너무 커요'));

  // 서버 흉내: 주소별 저장소. '경험 정리'와 비공개 문제집만 서버에 있다고 둔다
  const store = new Map([
    ['/private/docs/experiences', { data: FIXTURES.experiences, updatedAt: '2026-12-01T00:00:00Z' }],
    ['/private/bank-data', { data: FIXTURES['private-banks'], updatedAt: '2026-12-01T00:00:00Z' }],
  ]);
  const puts = [];
  const { default: api } = await server.ssrLoadModule('/src/api.js');
  api.get = async url => ({ data: store.get(url) || { data: null, updatedAt: null } });
  const put = async (url, body) => {
    puts.push(url);
    // 서버처럼 JSON으로 저장했다가 돌려준다
    store.set(url, { data: JSON.parse(JSON.stringify(body.data)), updatedAt: '2026-12-11T00:00:00Z' });
    return { data: { ok: true, updatedAt: '2026-12-11T00:00:00Z' } };
  };
  api.put = put;

  const { default: Page } = await server.ssrLoadModule('/src/pages/PrivateDataPage.jsx');
  await act(async () => { view = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(Page, { back: { to: '/', label: '← 돌아가기' } }))); });
  const rowsText = () => view.root.findByType('tbody').findAllByType('tr').map(text);
  const settle = async () => { for (let i = 0; i < 40; i++) await act(async () => { await new Promise(r => setTimeout(r, 5)); }); };
  const button = label => view.root.findAllByType('button').find(b => text(b) === label);
  await settle();
  assert.equal(rowsText().length, keys.length);
  assert.equal(rowsText().filter(t => t.includes('저장됨')).length, 2, '처음에는 두 건만 서버에 있음');
  assert.equal(rowsText().filter(t => t.includes('아직 없음')).length, keys.length - 2);
  // 화면 코드에서 서버로 옮기는 기능은 없앴다(옮길 자료가 화면 코드에 없다)
  assert.equal(button('서버로 옮기기'), undefined);
  assert.equal(view.root.findAllByProps({ type: 'checkbox' }).length, 0);
  assert.ok(!text(view.toJSON()).includes('화면 코드'));

  // 전체 내려받기: 서버에 있는 자료만 파일 하나에 담는다
  await act(async () => { button('전체 내려받기').props.onClick(); });
  await settle();
  const bundle = JSON.parse(await downloads.at(-1).text());
  assert.equal(bundle.format, 'owner-private-data');
  assert.deepEqual(Object.keys(bundle.docs).sort(), ['experiences', 'private-banks']);
  assert.deepEqual(bundle.docs.experiences, FIXTURES.experiences);
  assert.ok(text(view.root.findByProps({ role: 'status' })).includes('자료 2건을 파일로 내려받았어요'));

  // 파일 올리기: 파일에 든 문서만 올리고, 다시 읽어 같은지 확인한다. 비공개 문제집은 전용 주소로 올린다
  const upload = async docs => {
    const file = { text: async () => JSON.stringify(docs === null ? { hello: 1 } : { format: 'owner-private-data', version: 1, docs }) };
    await act(async () => { view.root.findByProps({ type: 'file' }).props.onChange({ target: { files: [file], value: 'x' } }); });
    await settle();
  };
  // 다른 화면이 잠깐 기억해 둔 자료는 올린 뒤에 버려져, 다음에 새 자료를 읽는다
  const before = await loadPrivate('prep-focus', '');
  assert.equal(before.status, 'empty');
  await upload({ 'prep-focus': FIXTURES['prep-focus'], 'prep-company': FIXTURES['prep-company'], 'private-banks': FIXTURES['private-banks'], unknown: { a: 1 } });
  assert.deepEqual([...puts].sort(), ['/private/bank-data', '/private/docs/prep-company', '/private/docs/prep-focus']);
  assert.deepEqual(store.get(privateUrl('prep-focus')).data, FIXTURES['prep-focus']);
  assert.equal(rowsText().filter(t => t.includes('저장됨')).length, 4);
  assert.equal(rowsText().filter(t => t.includes('올린 내용과 서버 내용이 같아요')).length, 3);
  assert.ok(text(view.root.findByProps({ role: 'status' })).includes('올림 3건, 실패 0건'));
  assert.deepEqual((await loadPrivate('prep-focus', '')).data, FIXTURES['prep-focus']);

  // 이 화면에서 받은 파일이 아니면 올리지 않는다
  puts.length = 0;
  await upload(null);
  assert.equal(puts.length, 0);
  assert.ok(text(view.root.findByProps({ role: 'alert' })).includes('자료 파일이 아니에요'));

  // 모양이 틀린 문서는 서버에 보내지 않고 이유를 알린다
  await upload({ experiences: {} });
  assert.equal(puts.length, 0);
  assert.equal(rowsText().filter(t => t.includes('자료 모양이 맞지 않아요')).length, 1);

  // 권한이 없으면 실패로 알린다
  api.put = async () => { throw Object.assign(new Error('forbidden'), { response: { status: 403 } }); };
  await upload({ experiences: FIXTURES.experiences, 'prep-plan': FIXTURES['prep-plan'] });
  assert.ok(text(view.root.findByProps({ role: 'alert' })).includes('실패 2건'));
  assert.equal(rowsText().filter(t => t.includes('소유자 계정으로 로그인')).length, 2);
  console.log(`private data ok: ${keys.length} documents, status table, download, upload and verify, wrong file, wrong shape, forbidden`);
} finally {
  if (view) await act(async () => view.unmount());
  await server.close();
}

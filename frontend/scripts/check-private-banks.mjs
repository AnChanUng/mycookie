import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';
import { FIXTURES, mockPrivateApi, privateUrl, settle } from './private-fixtures.mjs';

// 비공개 문제집 화면: 문제 자료를 화면 코드가 아니라 서버(/private/bank-data)에서 받아 그리는지 본다.
// 서버는 흉내 낸다(지어낸 예시 문제집). 실제 권한 확인은 백엔드 테스트(PrivateBankDataTest, PrivateBankAccessTest)가 맡는다
const memory = () => { const values = new Map(); return { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: k => values.delete(k), key: i => [...values.keys()][i], get length() { return values.size; }, values }; };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.localStorage = memory();
globalThis.sessionStorage = memory();
globalThis.window = Object.assign(new EventTarget(), { location: { search: '', pathname: '/private/banks', host: 'test.invalid', href: 'http://localhost/private/banks', origin: 'http://localhost' }, scrollTo: () => {}, matchMedia: () => ({ matches: false }) });
// 화면 제목과 검색 차단 표시(noindex)를 적는 head는 받아만 두는 빈 흉내로 둔다
globalThis.document = Object.assign(new EventTarget(), { referrer: '', title: '', head: { querySelector: () => null, appendChild() {} }, createElement: () => ({ setAttribute() {}, remove() {} }) });
localStorage.setItem('sync:account', JSON.stringify({ id: 1, nickname: 'example', token: 'example-token' }));
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
let view;
const text = n => (typeof n === 'string' ? n : (n?.children || []).map(text).join(''));
try {
  const { default: api } = await server.ssrLoadModule('/src/api.js');
  const { forgetPrivate } = await server.ssrLoadModule('/src/hooks/usePrivateDoc.js');
  const { findPrivateBank, privateBankId } = await server.ssrLoadModule('/src/privateBankList.js');
  const { encodePrivateId } = await server.ssrLoadModule('/src/privatePath.js');
  // 권한 확인(/auth/me)은 문제집이 열린 계정으로 답하고, 그 밖의 요청은 빈 응답을 준다
  let me = { roles: [], nickname: 'example', privateBank: true };
  const tokens = [];
  const remote = mockPrivateApi(api, FIXTURES, async (url, options) => {
    if (url === '/auth/me') return { data: me };
    return { data: {} };
  });
  const get = api.get;
  api.get = async (url, options) => { if (url === privateUrl('private-banks')) tokens.push(options?.headers?.Authorization); return get(url, options); };
  api.defaults.adapter = async config => ({ data: {}, status: 200, statusText: 'OK', headers: {}, config });

  const groups = FIXTURES['private-banks'];
  const [group] = groups;
  assert.equal(privateBankId(group, group.banks[0]), 'sample-one');
  assert.equal(findPrivateBank(groups, 'sample-two').bank.name, '예시 문제집 둘');
  assert.equal(findPrivateBank(groups, 'missing'), null);
  assert.equal(findPrivateBank(null, 'sample-one'), null, '자료 모양이 틀려도 죽지 않는다');

  const { default: Page } = await server.ssrLoadModule('/src/pages/PrivateBanksPage.jsx');
  const mount = async path => {
    if (view) await act(async () => view.unmount());
    await act(async () => {
      view = TestRenderer.create(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(Routes, null,
        React.createElement(Route, { path: '/private/banks', element: React.createElement(Page) }),
        React.createElement(Route, { path: '/private/banks/:id', element: React.createElement(Page) }))));
    });
    await settle(act, 6);
  };

  // 목록: 서버에서 받은 묶음과 문제집을 그린다
  await mount('/private/banks');
  assert.deepEqual(tokens, ['Bearer example-token'], '로그인한 계정으로 한 번 읽는다');
  const cards = view.root.findAll(n => n.props.className === 'exam-company-card' && typeof n.type === 'string');
  assert.deepEqual(cards.map(c => text(c.find(n => n.props.className === 'exam-company-name'))), ['예시 문제집 하나', '예시 문제집 둘']);
  assert.ok(text(view.toJSON()).includes('예시 묶음 설명'));
  assert.ok(text(view.toJSON()).includes('예시 출처'));

  // 문제집 하나: 주소의 번호(base64url)로 찾아 문제집 화면을 연다. 잠깐 기억해 둔 자료를 써서 다시 읽지 않는다
  await mount(`/private/banks/${encodePrivateId('sample-one')}`);
  assert.equal(tokens.length, 1);
  assert.ok(text(view.toJSON()).includes('예시 문제집 하나'));
  assert.ok(text(view.toJSON()).includes('← 전공필기 문제집') && text(view.toJSON()).includes('예시 범위'), '서버에서 받은 문제집으로 문제집 화면을 연다');
  await mount(`/private/banks/${encodePrivateId('sample-none')}`);
  assert.ok(text(view.root.find(n => n.props.role === 'alert')).includes('찾을 수 없는 문제집'));
  assert.ok(![...localStorage.values.values()].some(v => v.includes('예시 문제 하나')), '문제 자료는 브라우저 저장소에 두지 않는다');

  // 서버에 문제집이 없으면 안내하고, 서버가 권한 없음으로 답하면 서버 문구를 보여 준다
  delete remote.docs['private-banks']; forgetPrivate();
  await mount('/private/banks');
  assert.equal(view.root.findAll(n => n.props.className === 'exam-company-card').length, 0);
  assert.ok(text(view.toJSON()).includes('서버에 아직 자료가 없어요'));
  remote.deny('private-banks'); forgetPrivate();
  await mount('/private/banks');
  assert.ok(text(view.root.find(n => n.props.role === 'alert')).includes('예시 권한 없음 문구'));
  remote.allow('private-banks'); remote.docs['private-banks'] = groups; forgetPrivate();

  // 문제집이 열리지 않은 계정은 화면에서 막고 서버에 문제집을 묻지 않는다
  const reads = tokens.length;
  me = { roles: [], nickname: 'example', privateBank: false };
  await mount('/private/banks');
  assert.equal(view.root.findAll(n => n.props.className === 'exam-company-card').length, 0);
  assert.ok(text(view.toJSON()).includes('권한이 없어요'));
  assert.equal(tokens.length, reads);
  console.log('private banks ok: list and bank from server data, cached read, unknown bank, missing, denied, closed account');
} finally {
  if (view) await act(async () => view.unmount());
  await server.close();
}

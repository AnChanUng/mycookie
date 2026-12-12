import assert from 'node:assert/strict';
import React from 'react';
import R, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { FIXTURES, mockPrivateApi, settle } from './private-fixtures.mjs';

// 기업 면접 준비 화면: 서버 문서(지어낸 예시 자료로 흉내)를 받아 면접 준비 화면과 같은 카드로 그리고,
// 영역과 주제 고르기, 답변 열기, 단계, 검색, 학습 완료, 하나씩 보기가 동작하는지 본다
const saved = new Map();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.localStorage = { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: k => saved.delete(k) };
globalThis.window = new EventTarget();
window.location = { href: 'http://localhost/w', origin: 'http://localhost' };
globalThis.HTMLInputElement = class {};
globalThis.document = { activeElement: null, body: { style: {} }, getElementById: () => null };
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let view;
const text = n => (typeof n === 'string' ? n : (n?.children || []).map(text).join(''));
try {
  const data = FIXTURES['prep-plan'];
  const { forgetPrivate } = await server.ssrLoadModule('/src/hooks/usePrivateDoc.js');
  const { default: api } = await server.ssrLoadModule('/src/api.js');
  const remote = mockPrivateApi(api);
  const { default: Page } = await server.ssrLoadModule('/src/pages/WooriFisPrepPage.jsx');
  const render = async query => {
    if (view) await act(async () => view.unmount());
    await act(async () => { view = R.create(React.createElement(MemoryRouter, { initialEntries: ['/w' + query] }, React.createElement(Page))); });
    await settle(act);
  };
  const button = (label, root = view.root) => root.findAllByType('button').find(b => text(b).startsWith(label));
  const click = async (label, root) => { const b = button(label, root); assert.ok(b, label); await act(async () => b.props.onClick()); };
  const cards = () => view.root.findAllByType('article');
  const answers = () => view.root.findAll(n => n.props.className === 'ih-answer').length;
  const dialog = () => view.root.find(n => n.props.role === 'dialog');

  // 경력: 주제 하나가 카드 하나, 나머지 질문은 꼬리질문이다
  await render('');
  assert.ok(text(view.toJSON()).includes('예시 한 줄 소개'));
  assert.equal(cards().length, data.PROJECT_TOPICS.length);
  assert.equal(answers(), 0);
  assert.ok(text(cards()[0]).includes('말하기 전 확인: 예시 확인'));
  await click('모범답안', cards()[0]);
  assert.equal(answers(), 1);
  assert.ok(text(cards()[0]).includes('예시 첫 답변') && text(cards()[0]).includes('예시 준비 메모'));
  await click('꼬리질문 2', cards()[0]);
  assert.ok(text(cards()[0]).includes('예시 꼬리 질문 셋'));

  // 핵심어 가리기와 볼 단계
  const check = label => view.root.findAllByType('label').find(l => text(l).includes(label)).findByType('input');
  assert.equal(view.root.findAll(n => n.props.className === 'ih-cores').length, data.PROJECT_TOPICS.length);
  await act(async () => check('핵심어 가리기').props.onChange({ target: { checked: true } }));
  assert.equal(view.root.findAll(n => n.props.className === 'ih-cores').length, 0);
  // 볼 단계는 라디오 묶음이다. Depth 2만 고르면 그 단계 질문이 대표로 올라오고, 그 단계 질문이 없는 카드는 빠진다
  const depths = () => view.root.findAll(n => n.type === 'input' && n.props.type === 'radio');
  const pick = value => act(async () => depths().find(r => r.props.value === value).props.onChange());
  assert.deepEqual(depths().map(r => [r.props.value, r.props.checked]), [[0, true], [1, false], [2, false], [3, false]]);
  assert.equal(new Set(depths().map(r => r.props.name)).size, 1, '한 묶음이라 화살표 키로 고른다');
  await pick(2);
  assert.equal(depths().find(r => r.props.checked).props.value, 2);
  assert.equal(cards().length, 1);
  assert.equal(text(cards()[0].find(n => n.props.className === 'ih-question')), '예시 꼬리 질문 둘');
  assert.ok(text(cards()[0]).includes('앞 질문: 예시 첫 질문') && !text(cards()[0]).includes('예시 꼬리 질문 셋'));
  await pick(1);
  assert.equal(cards().length, data.PROJECT_TOPICS.length);
  assert.ok(cards().every(c => !button('꼬리질문', c)));
  await pick(0);
  assert.ok(button('꼬리질문 접기', cards()[0]) && text(cards()[0]).includes('예시 꼬리 질문 셋'));

  // 왼쪽 메뉴: 영역을 누르면 그 영역, 주제를 누르면 그 주제만
  await click('예시 문항');
  assert.equal(cards().length, data.ESSAY_QUESTIONS.length);
  await click('예시 종류 둘');
  assert.equal(cards().length, 1);
  assert.ok(text(cards()[0]).includes('예시 문항 질문 둘'));

  // CS: 단계별 질문이 꼬리질문으로 이어지고, 답변 글로도 찾는다
  await render('?section=cs');
  assert.equal(cards().length, data.CS_QUESTIONS.length);
  assert.ok(button('꼬리질문 2', cards()[0]));
  const search = value => act(async () => view.root.findAllByType('input').find(i => i.props.type === 'search').props.onChange({ target: { value } }));
  await search('열쇠말'); assert.equal(cards().length, 1);
  await search('CS 셋째 단계 답변'); assert.equal(cards().length, 2);
  await search('없는 낱말'); assert.equal(cards().length, 0);
  await search('');

  // 학습 완료를 세고 숨긴다. 하나씩 보기는 질문마다 한 장이다
  await act(async () => cards()[0].findByType('input').props.onChange());
  await act(async () => check('완료 숨기기').props.onChange({ target: { checked: true } }));
  assert.equal(cards().length, data.CS_QUESTIONS.length - 1);
  assert.ok(text(view.root.find(n => n.props.className === 'ih-progress')).startsWith('완료 1/'));
  await click('하나씩 보기');
  assert.ok(text(dialog()).includes('1 / 3') && text(dialog()).includes('예시 CS 질문 둘'));
  await click('다음', dialog());
  assert.ok(text(dialog()).includes('예시 CS 다른 둘째 단계 질문'));

  // 발표: 슬라이드 대본과 발표 뒤 질문
  await render('?section=pt');
  assert.equal(cards().length, data.PT_PLAN.slides.length + data.PT_PLAN.after.length);
  await click('대본', cards()[0]);
  assert.ok(text(cards()[0]).includes('예시 대본 하나'));

  // 단계별 질문 문서는 없어도 열린다(본 질문만 보인다). 준비 자료가 없거나 권한이 없으면 알린다
  delete remote.docs['prep-plan-depth']; forgetPrivate();
  await render('?section=cs');
  assert.equal(cards().length, data.CS_QUESTIONS.length);
  assert.ok(!button('꼬리질문'));
  delete remote.docs['prep-plan']; forgetPrivate();
  await render('');
  assert.equal(cards().length, 0);
  assert.ok(text(view.toJSON()).includes('서버에 아직 자료가 없어요'));
  remote.deny('prep-plan'); forgetPrivate();
  await render('');
  assert.ok(text(view.root.findByProps({ role: 'alert' })).includes('예시 권한 없음 문구'));
  console.log('PASS: 4 sections as shared interview cards, groups, depth, search, completion, focus, missing and denied states');
} finally {
  if (view) await act(async () => view.unmount());
  await server.close();
}

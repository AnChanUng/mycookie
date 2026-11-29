import assert from 'node:assert/strict';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const values = new Map();
globalThis.localStorage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: k => values.delete(k) };
globalThis.window = new EventTarget();
localStorage.setItem('sync:account', JSON.stringify({ token: 'test-token', id: 'test-owner' }));
const draftKey = 'owner-doc:portfolio-tech:drafts:v1:user:test-owner';
const doneKey = 'owner-doc:portfolio-tech:done:v1:user:test-owner';
localStorage.setItem(draftKey, JSON.stringify({ retained: '저장한 연습 답변', removed: '삭제한 질문의 옛 답변' }));
localStorage.setItem(doneKey, JSON.stringify({ completed: true }));
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
const text = n => typeof n === 'string' ? n : (n?.children || []).map(text).join('');
let view;
try {
  const { default: api } = await server.ssrLoadModule('/src/api.js');
  const { default: Page } = await server.ssrLoadModule('/src/pages/ChanungPage.jsx');
  const requests = [];
  let questions = [{ id: 'retained', q: '남아 있는 질문' }, { id: 'completed', q: '완료 상태인 예시 문항' }];
  api.defaults.adapter = async config => {
    requests.push({ method: config.method, url: config.url });
    return { data: { data: [{ id: 'sample', title: '예시 주제', levels: [{ depth: 1, questions }] }] }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const mount = async () => {
    await act(async () => { view = Renderer.create(React.createElement(MemoryRouter, { initialEntries: ['/practice?section=portfolio'] }, React.createElement(Page))); });
    for (let i = 0; i < 20 && !view.root.findAllByType('textarea').length; i++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
  };
  await mount();
  assert.equal(view.root.findAllByType('h1').length, 1);
  assert.equal(text(view.root.findByType('h1')), '면접준비 (Official)');
  assert.equal(view.root.findByProps({ id: 'draft-retained' }).props.value, '저장한 연습 답변');
  assert.ok(!text(view.toJSON()).includes('완료 상태인 예시 문항'));
  assert.ok(!text(view.toJSON()).includes('삭제한 질문의 옛 답변'));
  assert.equal(view.root.findByProps({ 'aria-current': 'page' }).props.to, '/practice?section=portfolio');
  await act(() => view.root.findByProps({ id: 'draft-retained' }).props.onChange({ target: { value: '수정한 답변' } }));
  assert.equal(JSON.parse(values.get(draftKey)).retained, '수정한 답변');
  await act(() => view.unmount());
  questions = [{ id: 'new', q: '새 질문' }];
  await mount();
  assert.ok(!text(view.toJSON()).includes('남아 있는 질문'));
  assert.ok(text(view.toJSON()).includes('새 질문'));
  assert.ok(requests.length >= 2 && requests.every(r => r.method === 'get' && r.url === '/private/docs/portfolio-tech'));
  assert.equal(JSON.parse(values.get(draftKey)).retained, '수정한 답변');
  console.log('PASS: integrated portfolio uses existing documents, drafts and completion; removed questions stay removed; no migration writes.');
} finally {
  if (view) await act(() => view.unmount());
  await server.close();
}

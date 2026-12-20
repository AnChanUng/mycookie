import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const storage = new Map();
globalThis.localStorage = globalThis.sessionStorage = {
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: k => storage.delete(k),
};
globalThis.window = Object.assign(new EventTarget(), {
  location: { search: '', pathname: '/web/practical/spring-written', host: 'test.invalid' },
  matchMedia: () => ({ matches: false }),
});
globalThis.document = Object.assign(new EventTarget(), { referrer: '' });
localStorage.setItem('sync:account', JSON.stringify({ nickname: 'tester', token: 'dummy' }));
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
let view;
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const { default: Page } = await server.ssrLoadModule('/src/pages/SpringWrittenPractice.tsx');
  const question = { id: 'di', title: '생성자 주입', prompt: '설명하세요.' };
  const item = { criterion: '생성 가능 여부', holdReason: '근거 확인' };
  const old = { id: 'original', question: 'di', prompt: question.prompt, answer: '이전 답안', status: 'saved',
    created: '2026-01-01T12:00:00Z', grade: { score: 0, heldCount: 1, items: [item] } };
  const pending = { ...old, id: 'reported', status: 'pending' };
  let enabled = false;
  const posts = [];
  api.defaults.adapter = async config => {
    const path = config.url.split('/').at(-1);
    let data;
    if (config.method === 'post') {
      posts.push([config.url, JSON.parse(config.data), config.headers.Authorization]);
      if (path === 'attempts') data = old;
      else if (posts.length === 2) data = { status: 'LIMIT' };
      else {
        old.grade = { score: 1, heldCount: 0, items: [{ criterion: item.criterion, aiReviewed: true, evidence: old.answer }] };
        data = { status: 'REVIEWED', grade: old.grade };
      }
    } else if (path === 'ai-review') data = enabled;
    else if (path === 'attempts') data = { items: [old, pending], more: false };
    else data = [question];
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  const mount = async () => act(async () => {
    view = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(Page)));
  });
  const actions = () => view.root.findAllByType('button').filter(b => b.children.includes('동의하고 보류 항목 AI 재검토'));
  const draft = () => view.root.findByProps({ id: 'sw-answer' });
  const text = () => JSON.stringify(view.toJSON());
  await mount();
  assert.equal(actions().length, 0);
  await act(() => view.unmount());
  enabled = true;
  await mount();
  assert.equal(actions().length, 1);
  await act(() => draft().props.onChange({ target: { value: old.answer } }));
  await act(() => view.root.findByProps({ type: 'checkbox' }).props.onChange({ target: { checked: true } }));
  const submit = view.root.findAllByType('form').find(f => f.findAllByProps({ id: 'sw-answer' }).length);
  await act(() => submit.props.onSubmit({ preventDefault() {} }));
  assert.equal(posts.length, 1);
  assert.equal(actions().length, 2);
  await act(() => draft().props.onChange({ target: { value: '작성 중인 답안' } }));
  assert.equal(actions().length, 1);
  await act(() => actions()[0].props.onClick());
  assert.match(text(), /한도에 도달/);
  assert.equal(actions().length, 1);
  await act(() => actions()[0].props.onClick());
  const expected = ['/practice/spring-written/di/ai-review',
    { answer: old.answer, attemptId: old.id, consent: true }, 'Bearer dummy'];
  assert.deepEqual(posts.slice(1), [expected, expected]);
  assert.equal(view.root.findAllByProps({ className: 'sw-card sw-result' }).length, 0);
  assert.equal(actions().length, 0);
  assert.equal(draft().props.value, '작성 중인 답안');
  assert.match(text(), /AI 재검토/);
  assert.equal(view.root.findAllByType('details').length, 2);
  console.log('Spring history review passed offline');
} finally {
  if (view) await act(() => view.unmount());
  await server.close();
}

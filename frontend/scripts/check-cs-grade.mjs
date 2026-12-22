import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const values = new Map();
globalThis.localStorage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: key => values.delete(key),
};
globalThis.window = new EventTarget();
window.location = { origin: 'http://localhost', hostname: 'localhost', pathname: '/question/1' };
globalThis.document = new EventTarget();
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
let view;
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const { default: Page } = await server.ssrLoadModule('/src/pages/QuestionPage.tsx');
  const requests = [];
  api.defaults.adapter = async config => {
    let data = { id: 1, title: '거품 정렬', difficulty: 'BASIC' };
    if (config.url === '/questions/1/grade') {
      requests.push(config);
      data = { score: 100, grade: 'A', answerId: requests.length === 2 ? 7 : null };
    }
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  const h = React.createElement;
  await act(async () => {
    view = TestRenderer.create(h(MemoryRouter, { initialEntries: ['/question/1'] },
      h(Routes, null, h(Route, { path: '/question/:id', element: h(Page) }))));
  });
  const input = () => view.root.findByType('textarea').props;
  const button = () => view.root.findByProps({ className: 'submit-btn' }).props;
  const type = value => act(async () => input().onChange({ target: { value } }));
  const submit = () => act(async () => button().onClick());
  assert.equal(input().maxLength, 5000);
  await type('가'.repeat(5001));
  assert.equal(button().disabled, true);
  await submit();
  assert.equal(requests.length, 0);
  const answer = '가'.repeat(5000);
  await type(answer);
  assert.equal(button().disabled, false);
  await submit();
  localStorage.setItem('sync:account', JSON.stringify({ token: 'test-session' }));
  await submit();
  const alerts = () => view.root.findAllByProps({ role: 'alert' });
  assert.equal(alerts().length, 0);
  await submit();
  assert.match(alerts()[0].children.join(''), /저장되지 않았어요/);
  localStorage.removeItem('sync:account');
  await submit();
  assert.equal(alerts().length, 0);
  assert.deepEqual(requests.map(r => r.headers.get('Authorization')),
    [undefined, 'Bearer test-session', 'Bearer test-session', undefined]);
  for (const req of requests) assert.deepEqual(JSON.parse(req.data), { userAnswer: answer });
  console.log('CS 답안 길이, 비로그인 → 로그인 → 로그아웃 채점 요청 검증 통과');
} finally {
  if (view) await act(async () => view.unmount());
  await server.close();
}

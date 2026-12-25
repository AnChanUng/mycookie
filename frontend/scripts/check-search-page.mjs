// 검색 화면: 서버 결과를 종류 탭(숫자 포함)과 함께 보여 주고, 노트는 화면 안 문답으로 잇는다. 기업 기술블로그 글은 보여 주지 않는다.
// 서버가 실패하면 브라우저 검색으로 문제만 찾는다. 실제 네트워크는 쓰지 않는다.
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { createServer } from 'vite';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.localStorage = memory(); globalThis.sessionStorage = memory();
globalThis.window = new EventTarget();
globalThis.document = new EventTarget();
window.location = { href: 'http://localhost/search', origin: 'http://localhost', hostname: 'localhost', pathname: '/search' };
const originalError = console.error;
console.error = (...a) => { if (!String(a[0]).startsWith('react-test-renderer is deprecated')) originalError(...a); };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
const text = n => typeof n === 'string' ? n : (n?.children || []).map(text).join('');
const wait = ms => new Promise(r => setTimeout(r, ms));
let view;
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const { COMPANIES, allQuestions } = await server.ssrLoadModule('/src/data/examQuestions.ts');
  const bank = COMPANIES.find(c => c.ready);
  const question = allQuestions(bank)[0];
  const calls = [];
  let fail = false;
  api.defaults.adapter = async config => {
    calls.push(config.params);
    if (fail) throw new Error('offline');
    const data = {
      query: config.params.q, kind: config.params.kind, total: 3, fuzzy: false,
      counts: { question: 1, note: 1, web: 0, tech: 1 },
      items: [
        { kind: 'note', bank: 'notes', id: 'n1', title: '멱등키란 무엇인가요?', snippet: '멱등키로 중복 요청을 막는다', url: '/notes#n1' },
        { kind: 'question', bank: bank.key, id: String(question.id), title: 'q', snippet: '' },
        { kind: 'tech', bank: '인프랩', id: '7', title: '멱등키 설계 회고', snippet: '요약', url: 'https://example.com/post' },
      ],
    };
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  let go;
  const Nav = () => { go = useNavigate(); return null; };
  const { default: SearchPage } = await server.ssrLoadModule('/src/pages/SearchPage.tsx');
  await act(async () => { view = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(Nav), React.createElement(SearchPage))); });
  const input = () => view.root.find(n => n.type === 'input');
  const tabs = () => view.root.findAll(n => n.type === 'button' && n.props.role === 'tab');

  assert.equal(tabs().length, 0, '검색어가 없으면 종류 탭을 보여 주지 않는다');
  await act(async () => { input().props.onChange({ target: { value: '멱등키' } }); });
  await act(async () => { await wait(400); });
  assert.deepEqual(calls.at(-1), { q: '멱등키', kind: 'all' });
  assert.deepEqual(tabs().map(t => text(t)), ['전체2', '문제1', '전공노트1', '웹노트0'], '탭마다 맞는 수를 붙이고 기술블로그 탭은 없다');
  const links = view.root.findAll(n => n.type === 'a' && String(n.props.className || '').includes('sr-card'));
  assert.equal(links.length, 1, '노트는 카드로');
  assert.equal(view.root.findAll(n => n.type === 'a' && n.props.href === 'https://example.com/post').length, 0, '예전 서버가 기술블로그 글을 보내도 보여 주지 않는다');
  assert.ok(!text(view.toJSON()).includes('멱등키 설계 회고'));
  assert.ok(view.root.findAll(n => n.type === 'a' && n.props.href === '/notes#n1').length === 1, '노트는 화면 안 문답으로 잇는다');

  // 웹노트 탭을 고르면 kind=web으로 다시 묻는다
  await act(async () => { tabs()[3].props.onClick(); });
  await act(async () => { await wait(400); });
  assert.deepEqual(calls.at(-1), { q: '멱등키', kind: 'web' });

  // 검색 화면에 있는 채로 머리말에서 다시 검색하면 입력칸도 바뀐다
  await act(async () => { go('/search?q=스레드'); });
  assert.equal(input().props.value, '스레드');
  await act(async () => { input().props.onChange({ target: { value: '교착' } }); });
  assert.equal(input().props.value, '교착');
  await act(async () => { go('/search?q=스레드'); });
  assert.equal(input().props.value, '스레드');

  // 서버가 실패하면 브라우저 검색으로 문제만 찾는다
  fail = true;
  await act(async () => { tabs()[0].props.onClick(); });
  const word = String(question.q).replace(/\s+/g, ' ').trim().split(' ').sort((a, b) => b.length - a.length)[0].toLowerCase();
  await act(async () => { input().props.onChange({ target: { value: word } }); });
  await act(async () => { await wait(400); });
  assert.ok(text(view.toJSON()).includes('지금은 기본 검색으로 문제만 찾았습니다'), '서버 실패 안내');
  console.log('Search page passed: kind tabs with counts, note cards without tech posts, kind re-query, browser fallback. No live network.');
} finally {
  if (view) await act(() => view.unmount());
  console.error = originalError;
  await server.close();
}

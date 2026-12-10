// 화면마다 head(제목, 설명, 정규 주소, 공유 미리보기, 검색 허용)가 맞게 바뀌는지 확인한다.
// Layout이 경로 기본값을 먼저 쓰고, 화면 안의 usePageMeta가 덮어쓰며, 권한으로 막는 화면(RoleGate)과 없는 주소는 noindex가 된다
import assert from 'node:assert/strict';
import React, { useLayoutEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter, Route, Routes, useLocation, Outlet } from 'react-router-dom';
import { createServer } from 'vite';

// querySelector('meta[name="x"]'), ('link[rel="canonical"]')만 아는 작은 head
class El {
  constructor(tag) { this.tag = tag; this.attrs = {}; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  set rel(v) { this.attrs.rel = v; } get rel() { return this.attrs.rel; }
  set href(v) { this.attrs.href = v; } get href() { return this.attrs.href; }
}
const head = {
  nodes: [],
  appendChild(el) { this.nodes.push(el); return el; },
  querySelector(sel) {
    const m = sel.match(/^(\w+)\[([\w-]+)="([^"]+)"\]$/);
    return this.nodes.find(n => n.tag === m[1] && n.attrs[m[2]] === m[3]) || null;
  },
};
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.localStorage = memory(); globalThis.sessionStorage = memory();
globalThis.window = new EventTarget();
window.location = { href: 'http://localhost/', origin: 'http://localhost', hostname: 'localhost', pathname: '/', search: '' };
globalThis.document = Object.assign(new EventTarget(), { head, title: '', createElement: tag => new El(tag) });
const originalError = console.error;
console.error = (...a) => { if (!String(a[0]).startsWith('react-test-renderer is deprecated')) originalError(...a); };

const meta = (attr, key) => head.querySelector(`meta[${attr}="${key}"]`)?.getAttribute('content');
const canonical = () => head.querySelector('link[rel="canonical"]')?.href;
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { applySeo, usePageMeta, seoFor, sitemapPaths, SITE_URL } = await server.ssrLoadModule('/src/seo.js');
  const { default: RoleGate } = await server.ssrLoadModule('/src/components/RoleGate.jsx');
  const { default: NotFoundPage } = await server.ssrLoadModule('/src/pages/NotFoundPage.jsx');
  const { default: api } = await server.ssrLoadModule('/src/api.js');
  api.defaults.adapter = async () => { throw new Error('offline'); };

  // Layout과 같은 순서: 경로 기본값은 레이아웃 효과로 먼저 쓴다
  function Shell() {
    const { pathname } = useLocation();
    useLayoutEffect(() => { applySeo(pathname); }, [pathname]);
    return React.createElement(Outlet);
  }
  function Company() {
    usePageMeta({ title: '테스트 기업 필기 문제집', description: '테스트 설명', path: '/exam/test' });
    return null;
  }
  const routes = React.createElement(Routes, null,
    React.createElement(Route, { path: '/', element: React.createElement(Shell) },
      React.createElement(Route, { path: 'certifications', element: null }),
      React.createElement(Route, { path: 'web/test', element: React.createElement(Company) }),
      React.createElement(Route, { path: 'gate', element: React.createElement(RoleGate, { role: 'ADMIN', title: '막힌 화면' }, 'secret') }),
      React.createElement(Route, { path: '*', element: React.createElement(NotFoundPage) })));
  const visit = async path => {
    let view;
    await act(async () => { view = TestRenderer.create(React.createElement(MemoryRouter, { initialEntries: [path] }, routes)); });
    await act(async () => view.unmount());
  };

  await visit('/certifications');
  assert.equal(document.title, '추천 자격증 | 나의쿠키');
  assert.equal(meta('name', 'robots'), 'index, follow');
  assert.equal(canonical(), `${SITE_URL}/certifications`);
  assert.equal(meta('property', 'og:title'), document.title);
  assert.equal(meta('name', 'twitter:title'), document.title);
  assert.equal(meta('property', 'og:url'), `${SITE_URL}/certifications`);

  await visit('/web/test');
  assert.equal(document.title, '테스트 기업 필기 문제집 | 나의쿠키', '화면 훅이 경로 기본값을 덮어써야 한다');
  assert.equal(meta('name', 'description'), '테스트 설명');
  assert.equal(meta('name', 'twitter:description'), '테스트 설명');
  assert.equal(canonical(), `${SITE_URL}/exam/test`);
  assert.equal(meta('name', 'robots'), 'index, follow');

  await visit('/gate');
  assert.equal(meta('name', 'robots'), 'noindex, nofollow', 'RoleGate 화면은 noindex');
  assert.equal(document.title, '막힌 화면 | 나의쿠키');

  await visit('/no-such-page');
  assert.equal(meta('name', 'robots'), 'noindex, nofollow', '없는 주소는 noindex');

  await visit('/certifications');
  assert.equal(meta('name', 'robots'), 'index, follow', '공개 화면으로 돌아오면 다시 index');

  for (const p of ['/account', '/weak', '/search', '/auth/callback']) assert.equal(seoFor(p).index, false, `${p}는 검색에서 막는다`);
  for (const p of sitemapPaths()) assert.equal(seoFor(p).index, true, `${p}가 사이트맵에 있는데 막혀 있다`);
  console.log('SEO 검사 통과: 경로 기본값, 화면별 제목 덮어쓰기, RoleGate와 없는 주소 noindex, 사이트맵 경로');
} finally {
  await server.close();
}

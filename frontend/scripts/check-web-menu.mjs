import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

globalThis.localStorage = { getItem: () => null };
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const render = C => renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(C)));
  const { default: Web } = await server.ssrLoadModule('/src/pages/WebPage.tsx');
  const web = render(Web);
  // 메뉴 첫 화면 목록: 줄마다 모의고사 바로 시작 버튼, 이름은 문제집 화면 링크. 영역, 오답 링크는 두지 않는다
  assert.ok(web.includes('href="/web/spring?start=exam"'));
  assert.ok(web.includes('href="/web/spring"'));
  assert.ok(!web.includes('영역, 오답'));
  // 무엇을 하는 곳인지로 나눈 세 묶음과 실무형 문제 링크
  for (const title of ['개념 읽기', '개념 문제', '실무형 문제']) assert.ok(web.includes(title), title);
  assert.ok(web.includes('href="/web/practical?start=exam"'));
  assert.ok(web.includes('href="/web-essentials"'));
  const { WEB_ESSENTIALS } = await server.ssrLoadModule('/src/data/webEssentials.ts');
  assert.equal(WEB_ESSENTIALS.items.length, 56);
  // NCS와 인적성 화면은 내렸다. 홈의 인적성 칸은 바깥 모의고사로 바로 보낸다
  const main = await readFile(new URL('../src/pages/Main.tsx', import.meta.url), 'utf8');
  assert.ok(!main.includes("to: '/aptitude'") && !main.includes("to: '/ncs'"));
  for (const name of ['SKCT', '삼성 GSAT']) assert.ok(main.includes(name), name);
  const { COMPANIES, companyPath } = await server.ssrLoadModule('/src/data/examQuestions.ts');
  const spring = COMPANIES.find(c => c.key === 'spring');
  assert.equal(companyPath(spring), '/web/spring');
  assert.equal(spring.questions.length, 60);
  const home = await readFile(new URL('../src/pages/Home.tsx', import.meta.url), 'utf8');
  const destinations = [...home.matchAll(/\{ to: '([^']+)'/g)].map(m => m[1]);
  for (const path of ['/exam', '/web', '/tech-blogs', '/weak', '/interview']) assert.ok(destinations.includes(path), path);
  assert.ok(!destinations.includes('/aptitude') && !destinations.includes('/ncs'));
  console.log('PASS: aptitude goes outside, third web menu, Spring 60 questions, 56 web answers available');
} finally { await server.close(); }

// 면접 준비 화면(소유자 전용): 카테고리 나누기, 자료 합치기, 하나씩 보기, 화면 동작을 확인한다
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const saved = new Map();
globalThis.localStorage = { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: k => saved.delete(k) };
globalThis.window = new EventTarget();
window.location = { href: 'http://localhost/x', origin: 'http://localhost' };
globalThis.HTMLInputElement = class {};
globalThis.document = { activeElement: null, body: { style: {} }, getElementById: () => null };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let view;
const text = n => typeof n === 'string' ? n : (n?.children || []).map(text).join('');
try {
  const hub = await server.ssrLoadModule('/src/data/interviewHub.js');
  const { CHANUNG_QUESTIONS } = await server.ssrLoadModule('/src/data/chanung.js');
  const { PORTFOLIO_GROUPS } = await server.ssrLoadModule('/src/data/portfolioFollowups.js');

  // 카테고리: 프런트엔드는 없고, 기술 카테고리 뒤에 이력서/포트폴리오와 인성이 따로 있다
  assert.deepEqual(hub.TECH_CATEGORIES.map(c => c.id), ['java', 'spring', 'db', 'network', 'os', 'infra', 'ai', 'backend']);
  assert.ok(!hub.ALL_CATEGORIES.some(c => /프런트|front/i.test(c.name)));

  // 나누기: 제목을 먼저 보고, 못 정하면 질문 글을 본다
  const cases = [
    ['JVM 메모리 구조', 'java'], ['Spring 트랜잭션 전파', 'spring'], ['JPA N+1 문제', 'spring'],
    ['인덱스와 실행 계획', 'db'], ['Redis 캐시 전략', 'db'], ['TCP 3-way handshake', 'network'],
    ['CORS와 쿠키', 'network'], ['프로세스와 스레드', 'os'], ['데드락', 'os'], ['Docker 컨테이너', 'infra'],
    ['Kafka 이벤트', 'infra'], ['RAG 검색', 'ai'], ['도메인 설계', 'backend'],
  ];
  for (const [title, expected] of cases) assert.equal(hub.classify(title), expected, title);
  assert.equal(hub.classify('주제 A', 'HashMap은 어떻게 동작하나요?'), 'java', '제목으로 못 정하면 질문 글을 본다');
  assert.equal(hub.classify('detail', 'email failed'), 'backend', '영어 단어 속 ai는 AI로 보지 않는다');
  assert.equal(hub.classify('', '', 'personal'), 'personal');

  // 화면 코드의 공식 질문: 인성은 인성으로, 자소서 꼬리질문은 이력서로, AI 개념은 AI/LLM으로
  const base = hub.chanungCards(CHANUNG_QUESTIONS, PORTFOLIO_GROUPS);
  const at = id => base.find(c => c.id === id);
  assert.equal(at('cu-intro').category, 'personal');
  assert.equal(at('cu-resignation').category, 'personal');
  assert.equal(at('cu-snd-work').category, 'resume');
  assert.equal(at('cu-rag').category, 'ai');
  assert.equal(base.filter(c => c.category === 'ai').length, 29, 'AI 개념 질문 29개 모두 옮김');
  assert.equal(base.filter(c => c.category === 'personal').length, 9);
  const groupCards = base.filter(c => c.id.startsWith('pf-'));
  assert.equal(groupCards.length, PORTFOLIO_GROUPS.length, '포트폴리오 주제마다 한 카드');
  assert.equal(groupCards.reduce((n, c) => n + 1 + c.followups.length, 0), PORTFOLIO_GROUPS.reduce((n, g) => n + g.questions.length, 0), '포트폴리오 질문이 빠짐없이 옮겨짐');
  assert.ok(groupCards.every(c => c.category === 'resume'));

  // 편집 문서: 수정과 삭제와 직접 추가를 반영한다
  const edited = hub.chanungCards(CHANUNG_QUESTIONS, [], [
    { id: 'cu-intro', question: '1분 자기소개', answer: '새 답' },
    { id: 'cu-last', deleted: true },
    { id: 'official-1', added: true, stage: 2, category: '직접 추가', question: 'Kafka 컨슈머 그룹이란?', answer: '' },
  ]);
  assert.equal(edited.find(c => c.id === 'cu-intro').question, '1분 자기소개');
  assert.ok(!edited.some(c => c.id === 'cu-last'));
  assert.equal(edited.find(c => c.id === 'official-1').category, 'infra');

  // 서버 질문 모음: 주제마다 한 카드, 가장 낮은 단계의 첫 질문이 대표, 나머지는 꼬리질문
  const docs = {
    'tech-interview': [
      { id: 'enc', title: 'DB 접속정보 자동 암호화와 배치 성능 개선', levels: [{ depth: 2, questions: [{ q: '왜 비동기로?' }] }, { depth: 1, questions: [{ q: '무엇을 만들었나요?', answer: '결론\n근거' }] }] },
      { id: 'gc', title: 'GC 튜닝', levels: [{ depth: 1, questions: [{ q: 'GC는 언제 도나요?' }] }] },
    ],
    'portfolio-tech': [{ id: 'redis', title: 'Redis', levels: [{ depth: 1, questions: [{ q: 'Redis를 왜 썼나요?', points: ['TTL'] }] }, { depth: 3, questions: [{ q: '장애 나면?' }] }] }],
    'webnote-interview': [{ id: 'x', title: '아무 주제', levels: [{ depth: 1, questions: [{ q: 'TCP와 UDP 차이는?' }] }] }, { bad: true }],
  };
  const cards = hub.buildCards({ questions: CHANUNG_QUESTIONS, portfolioGroups: PORTFOLIO_GROUPS, docs });
  const enc = cards.find(c => c.id === 'tech-interview:enc-1-0');
  assert.equal(enc.category, 'resume', '이력서 주제는 이력서/포트폴리오로');
  assert.equal(enc.question, '무엇을 만들었나요?');
  assert.deepEqual(enc.followups.map(f => f.question), ['왜 비동기로?']);
  assert.equal(cards.find(c => c.id === 'tech-interview:gc-1-0').category, 'java', '이력서 주제가 아니면 기술로');
  assert.equal(cards.find(c => c.id === 'portfolio-tech:redis-1-0').category, 'db');
  assert.equal(cards.find(c => c.id === 'webnote-interview:x-1-0').category, 'network');
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length, '카드 id는 겹치지 않는다');

  // 걸러 보기: 기술 전체에는 이력서와 인성이 빠진다
  const all = hub.filterCards(cards, { tab: 'all' });
  assert.ok(all.every(c => hub.TECH_CATEGORIES.some(t => t.id === c.category)));
  assert.ok(hub.filterCards(cards, { tab: 'resume' }).every(c => c.category === 'resume'));
  assert.deepEqual(hub.filterCards(cards, { tab: 'all', query: '장애 나면' }).map(c => c.id), ['portfolio-tech:redis-1-0'], '꼬리질문 글로도 찾는다');
  assert.ok(!hub.filterCards(cards, { tab: 'db', hideDone: true, completed: ['portfolio-tech:redis-1-0'] }).some(c => c.id === 'portfolio-tech:redis-1-0'));

  // 하나씩 보기: 대표 질문 뒤에 꼬리질문이 이어진다
  const deck = hub.focusDeck(hub.filterCards(cards, { tab: 'db' }));
  const i = deck.findIndex(d => d.id === 'portfolio-tech:redis-1-0');
  assert.equal(deck[i + 1].question, '장애 나면?');
  assert.equal(deck[i + 1].cardId, 'portfolio-tech:redis-1-0');
  assert.equal(deck[i + 1].parent, 'Redis를 왜 썼나요?');

  // 화면: 서버 문서를 모두 받은 뒤 탭, 카드, 하나씩 보기가 나온다
  const { default: api } = await server.ssrLoadModule('/src/api.js');
  const requested = [];
  api.get = async url => {
    requested.push(url);
    const key = url.split('/').pop();
    if (key.startsWith('chanung-completion') || url.includes('/exam/progress/')) return { data: {} };
    return { data: { data: key === 'official-interview-edits' ? [] : docs[key] } };
  };
  const { default: Page } = await server.ssrLoadModule('/src/pages/InterviewHubPage.jsx');
  const mount = async entry => {
    await act(async () => {
      view = TestRenderer.create(React.createElement(MemoryRouter, { initialEntries: [entry] },
        React.createElement(Page, { back: { to: '/', label: '← 돌아가기' }, extras: React.createElement('nav', { 'aria-label': '다른 자료' }, '트러블슈팅 기록') })));
    });
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
  };
  await mount('/x');
  for (const key of ['tech-interview', 'portfolio-tech', 'webnote-interview', 'official-interview-edits']) assert.ok(requested.some(u => u.endsWith(`/private/docs/${key}`)), key);
  assert.equal(text(view.root.find(n => n.props['aria-label'] === '다른 자료')), '트러블슈팅 기록', '첫 화면에 다른 자료 바로가기를 함께 둔다');
  const tabs = view.root.findAll(n => n.type === 'button' && n.props.className?.includes('ih-tab'));
  const tabNames = tabs.map(t => text(t));
  assert.ok(tabNames[0].startsWith('기술 전체'));
  assert.ok(tabNames.some(t => t.startsWith('이력서/포트폴리오 템플릿')));
  assert.ok(tabNames.at(-1).startsWith('인성'), '인성은 맨 끝');
  assert.ok(!tabNames.some(t => t.startsWith('Spring/JPA')), '질문이 없는 카테고리 탭은 숨긴다');
  const questions = () => view.root.findAll(n => n.props.className === 'ih-question').map(text);
  assert.ok(questions().includes('Redis를 왜 썼나요?'));
  assert.ok(!questions().includes('자기소개'), '기술 전체에는 인성이 없다');

  // 탭을 누르면 그 카테고리만
  await act(async () => tabs.find(t => text(t).startsWith('인성')).props.onClick());
  assert.ok(questions().includes('자기소개'));
  assert.ok(!questions().includes('Redis를 왜 썼나요?'));
  await act(async () => tabs.find(t => text(t).startsWith('DB')).props.onClick());
  assert.deepEqual(questions(), ['Redis를 왜 썼나요?']);

  // 하나씩 보기: 질문 한 장, 답변 보기, 다음 장은 꼬리질문
  const focusButton = view.root.find(n => n.type === 'button' && text(n) === '하나씩 보기');
  await act(async () => focusButton.props.onClick());
  const dialog = () => view.root.find(n => n.props.role === 'dialog');
  const q = () => text(dialog().find(n => n.props.className === 'ih-focus-q'));
  assert.equal(q(), 'Redis를 왜 썼나요?');
  assert.ok(text(dialog()).includes('1 / 2'));
  await act(async () => dialog().find(n => n.props.className === 'ih-focus-reveal').props.onClick());
  assert.ok(text(dialog()).includes('TTL'), '답변 포인트가 크게 보인다');
  await act(async () => dialog().find(n => n.type === 'button' && text(n) === '다음 →').props.onClick());
  assert.equal(q(), '장애 나면?');
  assert.equal(dialog().findAll(n => n.props.className === 'ih-focus-reveal').length, 1, '넘기면 답변은 다시 가린다');
  await act(async () => dialog().find(n => n.props['aria-label'] === '하나씩 보기 닫기').props.onClick());
  assert.equal(view.root.findAll(n => n.props.role === 'dialog').length, 0);

  // 이력서/포트폴리오 템플릿: 대표 질문과 꼬리질문
  await act(async () => tabs.find(t => text(t).startsWith('이력서')).props.onClick());
  assert.ok(questions().includes('무엇을 만들었나요?'));
  assert.ok(questions().includes('에스앤디에서 어떤 일을 했나요?'));

  // 서버 문서를 못 받으면 목록을 열지 않는다(학습 완료 기록에서 질문이 빠지지 않게)
  view.unmount();
  api.get = async url => { if (url.includes('webnote')) throw new Error('down'); return { data: { data: [] } }; };
  await mount('/x');
  assert.ok(view.root.findAll(n => n.props.role === 'alert').length === 1);
  assert.equal(view.root.findAll(n => n.props.className === 'ih-question').length, 0);
  console.log('interview hub ok');
} finally {
  view?.unmount();
  await server.close();
}

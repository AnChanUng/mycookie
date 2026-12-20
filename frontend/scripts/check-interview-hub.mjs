// 면접 준비 화면(소유자 전용): 카테고리 나누기, 자료 합치기, 하나씩 보기, 화면 동작을 확인한다
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { FIXTURES, mockPrivateApi } from './private-fixtures.mjs';

const saved = new Map([['sync:account', JSON.stringify({ id: 'example', token: 'test-token' })]]);
globalThis.localStorage = { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: k => saved.delete(k) };
globalThis.window = new EventTarget();
window.confirm = () => true;
window.location = { href: 'http://localhost/x', origin: 'http://localhost' };
globalThis.HTMLInputElement = class {};
globalThis.document = { activeElement: null, body: { style: {} }, getElementById: () => null };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let view;
const text = n => typeof n === 'string' ? n : (n?.children || []).map(text).join('');
try {
  const hub = await server.ssrLoadModule('/src/data/interviewHub.ts');
  // 공식 질문과 포트폴리오 기술 질문은 서버 문서에서 받는다. 검사는 지어낸 예시 자료를 쓴다
  const { CHANUNG_QUESTIONS } = FIXTURES['interview-answers'];
  const { PORTFOLIO_TECH_TOPICS } = FIXTURES['portfolio-topics'];

  // 카테고리: 프런트엔드는 없고, 기술 카테고리 뒤에 이력서/포트폴리오와 인성이 따로 있다
  assert.deepEqual(hub.TECH_CATEGORIES.map(c => c.id), ['java', 'spring', 'jpa', 'db', 'algorithm', 'os', 'network', 'web', 'security', 'cache', 'messaging', 'design', 'testing', 'infra', 'ops', 'data', 'ai']);
  assert.ok(!hub.ALL_CATEGORIES.some(c => /프런트|front/i.test(c.name)));

  // 나누기: 제목을 먼저 보고, 못 정하면 질문 글을 본다
  const cases = [
    ['JVM 메모리 구조', 'java'], ['Spring 트랜잭션 전파', 'spring'], ['JPA N+1 문제', 'jpa'],
    ['인덱스와 실행 계획', 'db'], ['Redis 캐시 전략', 'cache'], ['TCP 3-way handshake', 'network'],
    ['CORS와 쿠키', 'security'], ['프로세스와 스레드', 'os'], ['데드락', 'os'], ['Docker 컨테이너', 'infra'],
    ['Kafka 이벤트', 'messaging'], ['도메인 설계', 'design'], ['직렬화', 'data'], ['부하 테스트', 'ops'], ['REST API', 'web'],
    ['LLM이란?', 'ai'], ['파인튜닝', 'ai'], ['RAG와 벡터 DB', 'ai'], ['임베딩', 'ai'],
    ['프롬프트 인젝션', 'ai'], ['MCP', 'ai'], ['AI 에이전트', 'ai'], ['JWT 토큰', 'security'],
  ];
  for (const [title, expected] of cases) assert.equal(hub.classify(title), expected, title);
  assert.equal(hub.classify('주제 A', 'HashMap은 어떻게 동작하나요?'), 'java', '제목으로 못 정하면 질문 글을 본다');
  assert.equal(hub.classify('detail', 'email failed'), null, '영어 단어 속 ai는 AI로 보지 않는다');
  assert.equal(hub.classify('', '', 'personal'), 'personal');

  // 기술 질문(화면 코드): 주제별 대표 질문 1개와 꼬리질문(AI는 Depth 1만), 중복 없는 문답
  const { BACKEND_TOPICS } = await server.ssrLoadModule('/src/data/backendQuestions.ts');
  const backendTopics = BACKEND_TOPICS.filter(t => t.category !== 'ai');
  const aiTopics = BACKEND_TOPICS.filter(t => t.category === 'ai');
  assert.ok(backendTopics.length >= 45 && backendTopics.length <= 80, '백엔드 대표 질문을 불필요하게 늘리지 않는다');
  assert.equal(aiTopics.length, 16, 'AI는 핵심 개념 질문만 추가한다');
  for (const id of ['ai-llm', 'ai-fine-tuning', 'ai-rag', 'ai-embedding']) assert.ok(aiTopics.some(t => t.id === id), id);
  const definitionOnly = new Set(['java-overloading-overriding', 'spring-framework', 'spring-pojo', 'spring-psa', 'jpa-persistence-context', 'network-osi', 'network-ip-port', 'network-dns', 'network-udp', 'network-http-versions', 'security-session', 'security-jwt']);
  const springBasics = BACKEND_TOPICS.filter(t => t.category === 'spring');
  for (const [id, question] of [['ioc', 'IoC란 무엇인가요?'], ['spring-di', 'DI란 무엇인가요?'], ['spring-aop', 'AOP란 무엇인가요?'], ['spring-pojo', 'POJO란 무엇인가요?'], ['spring-psa', 'PSA란 무엇인가요?'], ['spring-bean', 'Spring Bean이란 무엇인가요?']]) {
    assert.equal(springBasics.find(t => t.id === id)?.levels[0].questions[0].q, question);
  }
  for (const id of ['network-dns', 'network-udp', 'network-ip-port', 'network-http-versions', 'network-osi']) {
    assert.ok(BACKEND_TOPICS.some(t => t.id === id && t.category === 'network'), id);
  }
  const normalized = new Set();
  const titles = new Set();
  assert.ok(BACKEND_TOPICS.some(t => t.id === 'kafka' && t.levels.length === 3));
  assert.equal(new Set(BACKEND_TOPICS.map(t => t.id)).size, BACKEND_TOPICS.length, '주제 id는 겹치지 않는다');
  for (const t of BACKEND_TOPICS) {
    assert.ok(hub.TECH_CATEGORIES.some(c => c.id === t.category), t.id);
    assert.deepEqual(t.levels.map(l => [l.depth, l.questions.length]), t.category === 'ai' || definitionOnly.has(t.id) ? [[1, 1]] : [[1, 1], [2, 1], [3, 1]], t.id);
    assert.ok(!titles.has(t.title), t.title); titles.add(t.title);
    for (const l of t.levels) for (const q of l.questions) {
      assert.ok(q.q.trim() && q.answer.trim(), t.id);
      const key = q.q.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      assert.ok(!normalized.has(key), '중복 질문: ' + q.q); normalized.add(key);
      assert.match(q.answer, /\*\*[^*]+\*\*/, t.id + ': 핵심 답변 강조');
      assert.ok(q.answer.length <= 350, '말로 답하기 적당한 분량: ' + t.id);
    }
  }
  for (const c of hub.TECH_CATEGORIES) assert.ok(BACKEND_TOPICS.some(t => t.category === c.id), `${c.name} 질문이 있다`);
  const aiCards = hub.filterCards(hub.buildCards({ techTopics: BACKEND_TOPICS }), { tab: 'ai' });
  assert.equal(aiCards.length, aiTopics.length);
  assert.ok(aiCards.every(c => c.depth === 1 && !c.followups.length));
  assert.deepEqual(hub.onlyDepth(aiCards, [2, 3]), []);
  assert.deepEqual(hub.onlyDepth(aiCards, [1]), aiCards);
  assert.equal(hub.focusDeck(aiCards).length, aiTopics.length);
  assert.equal(hub.depthName(2), 'Depth 2, 선택 이유와 트레이드오프');
  assert.equal(hub.depthName(4), '');
  assert.equal(hub.depthName(5), '');
  assert.equal(hub.depthName(9), '');

  // 공식 질문은 인성만 남긴다(AI 개념, 자소서 꼬리질문은 넣지 않는다). 편집 문서의 수정, 삭제, 직접 추가를 반영한다
  const base = hub.chanungCards(CHANUNG_QUESTIONS);
  assert.ok(base.every(c => c.category === 'personal'));
  assert.ok(base.some(c => c.id === 'cu-intro'));
  assert.ok(!base.some(c => c.id === 'cu-rag' || c.id === 'cu-snd-work'));
  assert.equal(base.length, 9, '인성은 핵심 9개');
  for (const q of ['회사 지원 동기', '마지막 할말', '회사에 궁금한 것']) assert.ok(base.some(c => c.question.replace(/\s/g, '').includes(q.replace(/\s/g, ''))), q);
  const edited = hub.chanungCards(CHANUNG_QUESTIONS, [
    { id: 'cu-intro', question: '1분 자기소개', answer: '새 답' },
    { id: 'cu-last', deleted: true },
    { id: 'official-1', added: true, stage: 2, category: '직접 추가', question: 'Kafka 컨슈머 그룹이란?', answer: '' },
  ]);
  assert.equal(edited.find(c => c.id === 'cu-intro').question, '1분 자기소개');
  assert.ok(!edited.some(c => c.id === 'cu-last'));
  assert.equal(edited.find(c => c.id === 'official-1').category, 'messaging');

  // 이력서 탭: 새 꼬리질문 자료(resume-deck)가 있으면 그것만, 없으면 예전 자료의 이력서 주제만
  const techTopics = [{ id: 'redis', category: 'db', title: 'Redis', levels: [{ depth: 1, questions: [{ q: 'Redis를 왜 썼나요?', answer: '빠르다', points: ['TTL'] }] }, { depth: 3, questions: [{ q: '장애 나면?' }] }] }];
  const old = [
    { id: 'enc', title: 'DB 접속정보 자동 암호화와 배치 성능 개선', levels: [{ depth: 2, questions: [{ q: '왜 비동기로?' }] }, { depth: 1, questions: [{ q: '무엇을 만들었나요?', answer: '결론\n근거' }] }] },
    { id: 'gc', title: 'GC 튜닝', levels: [{ depth: 1, questions: [{ q: 'GC는 언제 도나요?' }] }] },
  ];
  const deck = [{ id: 's3', title: 'S3 적재', source: '경력', levels: [
    { depth: 1, questions: [{ q: 'S3 적재는 어떻게 동작하나요?', answer: '**객체 스토리지**에 업로드합니다. 버킷에 저장합니다.', cores: ['버킷'] }] },
    { depth: 4, questions: [{ q: '파일이 100배로 늘면?' }] },
    { depth: 5, questions: [{ q: '심화 질문은 다음에 연습해요' }] },
  ] }, { bad: true }];
  const before = hub.buildCards({ questions: CHANUNG_QUESTIONS, techTopics, docs: { 'tech-interview': old } });
  const enc = before.find(c => c.id === 'tech-interview:enc-1-0');
  assert.equal(enc.category, 'resume');
  assert.deepEqual(enc.followups.map(f => [f.depth, f.question]), [[2, '왜 비동기로?']]);
  assert.ok(!before.some(c => c.id.startsWith('tech-interview:gc')), '이력서 주제가 아닌 예전 자료는 넣지 않는다');
  // 경험별 기술 스택은 서버의 선택적 메타데이터에서만 가져온다.
  const stackA = { name: ' 경험 A ', technologies: [' Java ', 'PostgreSQL', '', 42] };
  const stackB = { name: '경험 B', technologies: ['Docker', 'Redis'] };
  assert.deepEqual(hub.experienceStacks([
    { experienceStack: stackA }, null, { experienceStack: stackB },
    { experienceStack: { name: '경험 A', technologies: ['Java', 'Kafka'] } },
    { experienceStack: { name: '빈 경험', technologies: [] } },
    { experienceStack: { name: '잘못된 경험', technologies: 'Java' } },
  ]), [{ name: '경험 A', technologies: ['Java', 'PostgreSQL', 'Kafka'] },
      { name: '경험 B', technologies: ['Docker', 'Redis'] }]);
  assert.deepEqual(hub.experienceStacks(null), []);
  assert.deepEqual(hub.experienceStacks(deck), []);
  const docs = { 'tech-interview': old, 'resume-deck': deck };
  const cards = hub.buildCards({ questions: CHANUNG_QUESTIONS, techTopics, docs, portfolioTopics: PORTFOLIO_TECH_TOPICS });
  const resume = cards.filter(c => c.category === 'resume');
  assert.deepEqual(resume.map(c => c.id), ['resume-deck:s3-1-0'], '새 자료가 있으면 그것만');
  assert.equal(resume[0].source, '경력');
  const migrated = hub.buildCards({ docs: { 'resume-deck': [{ ...old[0], legacyDoc: 'tech-interview', section: 'portfolio' }] }, portfolioTopics: PORTFOLIO_TECH_TOPICS });
  assert.equal(migrated[0].id, enc.id);
  assert.equal(migrated[0].resumeSection, 'portfolio');
  assert.equal(migrated.filter(c => c.category === 'resume').length, 1, '새 경험 자료가 있으면 구 기술 자료와 중복하지 않는다');
  const fallback = hub.buildCards({ docs: { 'tech-interview': old }, portfolioTopics: PORTFOLIO_TECH_TOPICS });
  assert.ok(fallback.some(c => c.id.startsWith('portfolio-tech:') && c.resumeSection === 'portfolio'));
  assert.equal(resume[0].followups[0].depth, 4);
  const deletedFollow = hub.applyQuestionEdits(cards, [{ id: 'tech:redis-3-0', deleted: true }]);
  assert.equal(deletedFollow.find(c => c.id === 'tech:redis-1-0').followups.length, 0);
  const pending = hub.visibleQuestions(cards.filter(c => c.id === 'tech:redis-1-0'), ['tech:redis-1-0'], true);
  assert.equal(pending[0].id, 'tech:redis-3-0', '완료된 대표가 가려져도 미완료 꼬리질문은 남는다');
  assert.equal(hub.visibleQuestions(pending, ['tech:redis-3-0'], true).length, 0);
  const deletedRoot = hub.applyQuestionEdits(cards, [{ id: 'tech:redis-1-0', deleted: true }]);
  assert.ok(!deletedRoot.some(c => c.id === 'tech:redis-1-0'));
  const activeResume = hub.practiceCards(resume);
  assert.equal(activeResume[0].id, resume[0].id, '기존 완료 기록과 같은 ID');
  assert.deepEqual(activeResume[0].followups, []);
  assert.equal(hub.filterCards(activeResume, { tab: 'resume', query: '100배' }).length, 0);
  assert.equal(cards.find(c => c.id === 'tech:redis-1-0').category, 'db');
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length, '카드 id는 겹치지 않는다');
  const changed = hub.applyQuestionEdits(cards, [{ id: 'tech:redis-3-0', question: '고친 심화 질문', answer: '**고친 답**' }]);
  const promotedEdit = hub.onlyDepth(changed.filter(c => c.category === 'db'), 3)[0];
  assert.equal(promotedEdit.id, 'tech:redis-1-0');
  assert.equal(promotedEdit.answerId, 'tech:redis-3-0');
  assert.equal(promotedEdit.answer, '**고친 답**');
  assert.equal(cards.find(c => c.id === 'tech:redis-1-0').followups[0].question, '장애 나면?');


  // 걸러 보기: 기술 전체에는 이력서와 인성이 빠진다
  const all = hub.filterCards(cards, { tab: 'all' });
  assert.ok(all.every(c => hub.TECH_CATEGORIES.some(t => t.id === c.category)));
  assert.deepEqual(hub.filterCards(cards, { tab: 'all', query: '장애 나면' }).map(c => c.id), ['tech:redis-1-0'], '꼬리질문 글로도 찾는다');
  assert.ok(!hub.filterCards(cards, { tab: 'db', hideDone: true, completed: ['tech:redis-1-0'] }).length);

  // 볼 단계: 고른 단계의 질문만 남긴다. 카드 id는 그대로, 대표가 바뀌면 원래 질문을 parent로 남긴다. 단계가 없는 카드는 그대로 둔다
  const redis = hub.filterCards(cards, { tab: 'db' });
  assert.equal(hub.onlyDepth(redis, 0), redis);
  assert.deepEqual(hub.onlyDepth(redis, 1).map(c => [c.id, c.question, c.followups.length]), [['tech:redis-1-0', 'Redis를 왜 썼나요?', 0]]);
  assert.deepEqual(hub.onlyDepth(redis, 2), []);
  assert.deepEqual(hub.onlyDepth(redis, 3).map(c => [c.id, c.depth, c.question, c.parent, c.answer, c.followups.length]), [['tech:redis-1-0', 3, '장애 나면?', 'Redis를 왜 썼나요?', '', 0]]);
  const personal = hub.filterCards(cards, { tab: 'personal' });
  assert.deepEqual(hub.onlyDepth(personal, 2), personal);
  // 여러 단계 고르기: 빈 목록은 전체, [1, 3]은 1단계 대표 질문에 3단계 꼬리질문만 남긴다
  assert.equal(hub.onlyDepth(redis, []), redis);
  assert.deepEqual(hub.onlyDepth(redis, [1, 3]).map(c => [c.question, c.followups.map(f => f.question)]), [['Redis를 왜 썼나요?', ['장애 나면?']]]);
  assert.deepEqual(hub.onlyDepth(redis, [2]), []);

  // 하나씩 보기: 대표 질문 뒤에 꼬리질문이 이어진다
  const focus = hub.focusDeck(hub.filterCards(cards, { tab: 'db' }));
  assert.equal(focus[1].question, '장애 나면?');
  assert.equal(focus[1].cardId, 'tech:redis-1-0');
  assert.equal(focus[1].parent, 'Redis를 왜 썼나요?');

  // 화면: 서버 문서를 모두 받은 뒤 탭, 카드, 하나씩 보기가 나온다
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const requested = [];
  let savedEdits = [];
  const migratedDeck = [{ ...deck[0], experienceStack: stackA }, ...deck.slice(1),
    ...PORTFOLIO_TECH_TOPICS.map((topic, i) => ({ ...topic, legacyDoc: 'portfolio-tech', section: 'portfolio', ...(i === 0 ? { experienceStack: stackB } : {}) }))];
  const hubDocs = async url => {
    requested.push(url);
    if (url === '/auth/me') return { data: { roles: ['OWNER'] } };
    const key = url.split('/').pop();
    if (key.startsWith('chanung-completion') || url.includes('/exam/progress/')) return { data: {} };
    if (key === 'answer-templates') return { data: { data: savedTemplates } };
    if (key === 'interview-method') return { data: { data: methodDoc } };
    if (key === 'interview-method-slide-001') return { data: { data: { at: 70, img: 'data:image/jpeg;base64,AAAA' } } };
    if (key === 'interview-method-slide-002') return { data: { data: { img: 'javascript:alert(1)' } } };
    return { data: { data: key === 'official-interview-edits' ? savedEdits : key === 'resume-deck' ? migratedDeck : docs[key] } };
  };
  // 면접준비 방법 문서(서버에만 둔다). 시험용 글만 넣는다
  const methodDoc = {
    title: '시험 안내', intro: '**순서**대로 본다.', chapters: [null, { t: 65, label: '첫 장면' }],
    sections: [
      { id: 'a', title: '첫 장', summary: '요약', at: 65, blocks: [
        { type: 'slides', items: [1, 2] },
        { type: 'flow', items: [{ title: '하나', text: '첫 단계' }, null, { title: '둘', text: '둘째 단계' }] },
        { type: 'cards', items: [null, { title: '카드' }] },
        { type: 'bars', items: [{ label: '막대', value: 140 }] },
        { type: 'table', rowHead: true, head: ['가', '나'], rows: [['행', '칸']] },
        { type: 'compare', bad: { title: '나쁜 답', points: ['길다'] }, good: { title: '좋은 답', points: ['짧다'] } },
        { type: 'unknown', text: '그리지 않는다' }] },
      { id: 'b', title: '둘째 장', blocks: [{ type: 'checklist', items: ['할 일'] }, { type: 'template', title: '틀', lines: [['첫 문장', '저는 ____입니다.']] }] }],
  };
  const { forgetPrivate } = await server.ssrLoadModule('/src/hooks/usePrivateDoc.ts');
  const remote = mockPrivateApi(api, FIXTURES, hubDocs);
  let savedTemplates = null;
  api.put = async (url, body) => {
    if (url.endsWith('/official-interview-edits')) savedEdits = body.data;
    if (url.endsWith('/answer-templates')) savedTemplates = body.data;
    return { data: { ok: true } };
  };
  const { default: Page } = await server.ssrLoadModule('/src/pages/InterviewHubPage.tsx');
  const mount = async entry => {
    await act(async () => {
      view = TestRenderer.create(React.createElement(MemoryRouter, { initialEntries: [entry] },
        React.createElement(Page, { back: { to: '/', label: '← 돌아가기' }, extras: React.createElement('nav', { 'aria-label': '다른 자료' }, '트러블슈팅 기록') })));
    });
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
  };
  await mount('/x');
  assert.equal(view.root.findAllByProps({ className: 'ih-priority' }).length, 0, '카테고리와 중복되는 준비 순서는 그리지 않는다');
  assert.equal(view.root.findAllByProps({ className: 'ih-num' }).length, 0, '장식용 번호를 표시하지 않는다');
  for (const key of ['resume-deck', 'tech-interview', 'official-interview-edits']) assert.ok(requested.some(u => u.endsWith(`/private/docs/${key}`)), key);
  for (const key of ['interview-answers', 'portfolio-topics', 'answer-cores']) assert.ok(remote.calls.some(u => u.endsWith(`/private/docs/${key}`)), key);
  assert.equal(text(view.root.find(n => n.props['aria-label'] === '다른 자료')), '트러블슈팅 기록', '첫 화면에 다른 자료 바로가기를 함께 둔다');
  const stacks = view.root.findByProps({ 'aria-label': '경험별 기술 스택' });
  assert.equal(stacks.findAllByType('dt').map(text).join(','), '경험 A,경험 B');
  assert.deepEqual(stacks.findAllByType('dd').map(text), ['Java, PostgreSQL', 'Docker, Redis']);

  const tabs = view.root.findAll(n => n.type === 'button' && n.props.className?.includes('ih-tab'));
  const tabNames = tabs.map(t => text(t));
  assert.equal(tabNames[0], '면접준비 방법', '면접준비 방법이 맨 위');
  assert.ok(tabNames[1].startsWith('기술 전체'));
  assert.deepEqual(tabNames.slice(2, 8).map(t => t.replace(/\d+$/, '')), ['CS', 'Java', 'Spring / JPA', 'DB', '백엔드 / 운영', 'AI / LLM']);
  assert.equal(tabNames.length, 10);
  assert.deepEqual(hub.TECH_GROUPS.flatMap(g => g.categories).sort(), hub.TECH_CATEGORIES.map(c => c.id).sort());
  const grouped = hub.groupPortfolioCards(hub.topicCards('resume-deck', [
    { ...deck[0], portfolioGroup: { id: 'b', title: '두 번째 예시', order: 2 } },
    { ...deck[0], id: 'first', portfolioGroup: { id: 'a', title: '첫 번째 예시', order: 1 } },
    { ...deck[0], id: 'extra' },
    { ...deck[0], id: 'second-related', portfolioGroup: { id: 'b', title: '두 번째 예시', order: 2 } },
  ], () => 'resume'));
  assert.deepEqual(grouped.groups.map(g => [g.id, g.cards.length]), [['a', 1], ['b', 2]]);
  assert.equal(grouped.other.length, 1);
  assert.equal(grouped.groups[1].cards[0].id, resume[0].id);
  assert.equal(hub.filterCards(grouped.groups[1].cards, { tab: 'resume', query: '두 번째' }).length, 2);
  assert.ok(tabNames.some(t => t.startsWith('AI / LLM')));
  assert.ok(tabNames.some(t => t.startsWith('이력서/포트폴리오')));
  assert.ok(tabNames.at(-1).startsWith('인성'), '인성은 맨 끝');
  const questions = () => view.root.findAll(n => n.props.className === 'ih-question').map(text);
  assert.ok(questions().includes('JVM이란 무엇인가요?'));
  assert.ok(!questions().includes('자기소개'), '기술 전체에는 인성이 없다');
  assert.ok(questions().includes('LLM이란 무엇인가요?'), 'AI도 기술 전체에 표시된다');

  // 탭을 누르면 그 카테고리만
  await act(async () => tabs.find(t => text(t).startsWith('인성')).props.onClick());
  assert.ok(questions().includes('자기소개'));
  assert.ok(!questions().includes('Redis란 무엇인가요?'));
  await act(async () => tabs.find(t => /^DB\d/.test(text(t))).props.onClick());
  assert.ok(questions().includes('Redis란 무엇인가요?'), 'DB 상위 분류에는 캐시도 표시한다');
  await act(async () => view.root.findAll(n => n.type === 'button' && n.props.className?.includes('ih-tab')).find(t => text(t).startsWith('데이터베이스')).props.onClick());
  assert.ok(questions().includes('DB 인덱스는 어떤 원리로 조회를 빠르게 하나요?'));
  assert.ok(!questions().includes('Redis란 무엇인가요?'));
  assert.ok(questions().every(q => !q.includes('JVM')));

  // 볼 단계는 여러 개 고를 수 있다: 1, 2를 켜면 둘 다 켜진 채로, 셋 다 켜면 전체로 돌아간다
  const depthBoxes = () => view.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox' && n.parent?.parent?.props.className === 'ih-seg');
  const checkedNames = () => depthBoxes().filter(n => n.props.checked).map(n => text(n.parent));
  assert.deepEqual(depthBoxes().map(n => text(n.parent)), ['전체', 'Depth 1', 'Depth 2', 'Depth 3']);
  assert.deepEqual(checkedNames(), ['전체']);
  const pick = name => act(async () => depthBoxes().find(n => text(n.parent) === name).props.onChange());
  await act(async () => tabs.find(t => text(t).startsWith('AI / LLM')).props.onClick());
  assert.deepEqual(questions(), aiTopics.map(t => t.levels[0].questions[0].q), 'AI 탭에는 Depth 1 개념만 표시한다');
  await pick('Depth 2');
  assert.deepEqual(questions(), [], 'AI에는 Depth 2가 없다');
  await pick('Depth 3');
  assert.deepEqual(questions(), [], 'AI에는 Depth 3도 없다');
  await pick('Depth 1');
  assert.deepEqual(checkedNames(), ['전체']);
  assert.equal(questions().length, aiTopics.length);
  // AI 탭도 대표 문답을 추가/수정/삭제하고 완료를 별도로 기록한다.
  const ai = view.root.find(n => n.type === 'article' && n.props.id === 'ih-tech:ai-llm-1-0');
  await act(async () => ai.find(n => n.type === 'button' && text(n) === '수정').props.onClick());
  const aiEdit = view.root.find(n => n.type === 'form' && n.props['aria-label'] === '질문 수정');
  await act(async () => aiEdit.findByType('textarea').props.onChange({ target: { value: '**검증한 AI 답변**' } }));
  await act(async () => aiEdit.props.onSubmit({ preventDefault() {} }));
  assert.equal(savedEdits.find(row => row.id === 'tech:ai-llm-1-0').answer, '**검증한 AI 답변**');
  const aiCard = () => view.root.find(n => n.type === 'article' && n.props.id === 'ih-tech:ai-llm-1-0');
  await act(async () => aiCard().find(n => n.type === 'input' && n.props.type === 'checkbox').props.onChange());
  assert.equal(aiCard().find(n => n.type === 'input' && n.props.type === 'checkbox').props.checked, true);
  const hide = () => view.root.find(n => n.type === 'input' && text(n.parent).includes('완료 숨기기'));
  await act(async () => hide().props.onChange({ target: { checked: true } }));
  assert.ok(!questions().includes('LLM이란 무엇인가요?'));
  await act(async () => hide().props.onChange({ target: { checked: false } }));
  await act(async () => aiCard().find(n => n.type === 'input' && n.props.type === 'checkbox').props.onChange());
  window.confirm = () => false;
  await act(async () => aiCard().find(n => n.type === 'button' && text(n) === '삭제').props.onClick());
  assert.ok(questions().includes('LLM이란 무엇인가요?'));
  window.confirm = () => true;
  await act(async () => aiCard().find(n => n.type === 'button' && text(n) === '삭제').props.onClick());
  assert.ok(!questions().includes('LLM이란 무엇인가요?'));
  assert.equal(savedEdits.find(row => row.id === 'tech:ai-llm-1-0').deleted, true);
  await act(async () => view.root.find(n => n.type === 'button' && text(n) === '+ 질문 추가').props.onClick());
  const addAi = () => view.root.find(n => n.type === 'form' && n.props['aria-label'] === '질문 추가');
  await act(async () => addAi().findByType('input').props.onChange({ target: { value: 'AI 테스트 질문' } }));
  await act(async () => addAi().findByType('textarea').props.onChange({ target: { value: '확인된 답변' } }));
  await act(async () => addAi().props.onSubmit({ preventDefault() {} }));
  assert.ok(questions().includes('AI 테스트 질문'));
  assert.equal(savedEdits.find(row => row.question === 'AI 테스트 질문').hub, 'ai');
  await act(async () => tabs.find(t => /^DB\d/.test(text(t))).props.onClick());
  assert.ok(questions().includes('Redis란 무엇인가요?'), 'DB 상위 분류에는 캐시도 표시한다');
  await act(async () => view.root.findAll(n => n.type === 'button' && n.props.className?.includes('ih-tab')).find(t => text(t).startsWith('데이터베이스')).props.onClick());
  await pick('Depth 1');
  assert.deepEqual(checkedNames(), ['Depth 1']);
  await pick('Depth 2');
  assert.deepEqual(checkedNames(), ['Depth 1', 'Depth 2']);
  await pick('Depth 1');
  assert.deepEqual(checkedNames(), ['Depth 2']);
  await pick('Depth 1');
  await pick('Depth 3');
  assert.deepEqual(checkedNames(), ['전체'], '모두 고르면 전체');
  await pick('Depth 2');
  await pick('전체');
  assert.deepEqual(checkedNames(), ['전체']);

  // 하나씩 보기: 질문 한 장, 답변 보기, 다음 장은 꼬리질문
  const focusButton = view.root.find(n => n.type === 'button' && text(n) === '하나씩 보기');
  await act(async () => focusButton.props.onClick());
  const dialog = () => view.root.find(n => n.props.role === 'dialog');
  const q = () => text(dialog().find(n => n.props.className === 'ih-focus-q'));
  assert.equal(q(), 'DB 인덱스는 어떤 원리로 조회를 빠르게 하나요?');
  assert.ok(text(dialog()).includes('Depth 1, 개념과 동작 원리'));
  // 모범답안을 보기 전에 내 답을 직접 써 볼 수 있다
  assert.equal(dialog().findAllByType('textarea').length, 1);
  await act(async () => dialog().findByType('textarea').props.onChange({ target: { value: '내가 쓴 답' } }));
  assert.equal(dialog().findByType('textarea').props.value, '내가 쓴 답');
  // 대표 질문 장에서 꼬리질문 목록을 펴 볼 수 있고, 넘기면 다시 접힌다
  const more = () => dialog().findAll(n => n.type === 'button' && n.props.className === 'ih-focus-more');
  assert.ok(!text(dialog()).includes('복합 인덱스 순서를 정할 때 무엇을 고려하나요?'));
  assert.equal(more()[0].props['aria-expanded'], false);
  await act(async () => more()[0].props.onClick());
  assert.ok(text(dialog()).includes('복합 인덱스 순서를 정할 때 무엇을 고려하나요?') && more()[0].props['aria-expanded'] === true);
  await act(async () => dialog().find(n => n.props.className === 'ih-focus-reveal').props.onClick());
  assert.ok(text(dialog()).includes('B-tree'), '답변이 크게 보인다');
  await act(async () => dialog().find(n => n.type === 'button' && text(n) === '다음 →').props.onClick());
  assert.equal(q(), '복합 인덱스 순서를 정할 때 무엇을 고려하나요?');
  assert.equal(more().length, 0, '꼬리질문 장에는 목록 단추가 없다');
  assert.ok(text(dialog()).includes('Depth 2, 선택 이유와 트레이드오프'));
  assert.equal(dialog().findAll(n => n.props.className === 'ih-focus-reveal').length, 1, '넘기면 답변은 다시 가린다');
  // 꼬리질문 수정은 실제 Depth 2 ID만 편집하고 같은 화면에서도 성공한 답을 즉시 표시한다.
  const editBtn = dialog().find(n => n.type === 'button' && text(n) === '수정');
  await act(async () => editBtn.props.onClick());
  const editForm = dialog().find(n => n.type === 'form' && n.props['aria-label'] === '질문 수정');
  await act(async () => editForm.findByType('textarea').props.onChange({ target: { value: '**수정한 핵심 답변**' } }));
  await act(async () => editForm.props.onSubmit({ preventDefault() {} }));
  assert.equal(savedEdits.find(row => row.id === 'tech:index-2-0').answer, '**수정한 핵심 답변**');
  assert.ok(text(dialog()).includes('수정한 핵심 답변'));
  await act(async () => dialog().find(n => n.type === 'button' && text(n) === '← 이전').props.onClick());
  await act(async () => more()[0].props.onClick());
  const editedFollow = dialog().find(n => n.type === 'li' && text(n).includes('복합 인덱스 순서를'));
  await act(async () => editedFollow.find(n => n.type === 'button' && text(n) === '답변 보기').props.onClick());
  assert.ok(text(editedFollow).includes('수정한 핵심 답변'));
  await act(async () => editedFollow.find(n => n.type === 'input' && n.props.type === 'checkbox').props.onChange());
  assert.equal(editedFollow.find(n => n.type === 'input' && n.props.type === 'checkbox').props.checked, true);
  assert.equal(dialog().find(n => n.type === 'input' && n.props['aria-label']?.startsWith('DB 인덱스는')).props.checked, false);
  const third = dialog().findAll(n => n.type === 'li' && n.props.className?.includes('ih-follow--3'))[0];
  await act(async () => third.find(n => n.type === 'button' && text(n) === '삭제').props.onClick());
  assert.equal(savedEdits.find(row => row.id === 'tech:index-3-0').deleted, true);
  assert.equal(dialog().findAll(n => n.type === 'li' && n.props.className?.includes('ih-follow--3')).length, 0);

  await act(async () => dialog().find(n => n.props['aria-label'] === '하나씩 보기 닫기').props.onClick());
  assert.equal(view.root.findAll(n => n.props.role === 'dialog').length, 0);

  // 인성 탭: 접힌 답변 템플릿과 질문 추가 칸에서 템플릿 삽입 기능을 유지한다
  await act(async () => tabs.find(t => text(t).startsWith('인성')).props.onClick());
  // 상자 하나 안에 두괄식, 두 가지, 두괄식 세 방식(일반형, 재정의, 구체화) 템플릿이 함께 있다
  const template = view.root.find(n => n.props.className === 'ih-template');
  assert.deepEqual(template.findAllByType('h3').map(text), ['두괄식', '두 가지', '두괄식 일반형', '두괄식 재정의', '두괄식 구체화']);
  assert.ok(text(template).includes('제가 생각하는 ○○이란 △△라고 생각합니다.') && text(template).includes('첫째, ○○라는 생각으로'));
  assert.ok(text(template).includes('두 가지로 답변드리겠습니다.') && text(template).includes('둘째, ○○입니다.'));
  assert.equal(template.props.open, false);
  for (const line of ['힘들었던 경험은 ○○입니다.', '인턴십에서 XX 업무를 하며 △△가 어려웠습니다.', '저는 □□로 개선했고, 그 결과 ○○를 얻었습니다.']) assert.ok(text(template).includes(line), line);
  assert.equal(text(template.findAllByType('strong')[0]), '○○입니다.');
  // 소유자는 템플릿 글을 고쳐 서버(answer-templates)에 저장하고, 기본값으로 되돌릴 수 있다
  const section = name => view.root.find(n => n.type === 'section' && n.props['aria-label'] === `${name} 템플릿`);
  const button = (root, label) => root.find(n => n.type === 'button' && text(n) === label);
  await act(async () => button(section('두괄식 재정의'), '고치기').props.onClick());
  const area = section('두괄식 재정의').findByType('textarea');
  assert.ok(area.props.value.startsWith('나의 정의: **제가 생각하는 ○○이란'), '고치는 칸은 "라벨: 문장" 줄로 시작한다');
  await act(async () => area.props.onChange({ target: { value: '나의 정의: 제가 생각하는 책임감이란 끝까지 확인하는 것입니다.\n결과: 그 결과 ○○를 얻었습니다.' } }));
  await act(async () => section('두괄식 재정의').findByType('form').props.onSubmit({ preventDefault() {} }));
  assert.deepEqual(savedTemplates, { 'lead-redefine': [['나의 정의', '제가 생각하는 책임감이란 끝까지 확인하는 것입니다.'], ['결과', '그 결과 ○○를 얻었습니다.']] });
  assert.ok(text(section('두괄식 재정의')).includes('고침') && text(section('두괄식 재정의')).includes('끝까지 확인하는 것입니다.'));
  await act(async () => button(section('두괄식 재정의'), '기본값으로').props.onClick());
  assert.deepEqual(savedTemplates, { reset: true }, '모두 되돌리면 빈 문서 대신 표시만 남긴다');
  assert.ok(text(section('두괄식 재정의')).includes('제가 생각하는 ○○이란') && !text(section('두괄식 재정의')).includes('고침'));
  // 면접준비 방법: 서버 문서를 도식으로 그리고, 영상은 이 기기 파일을 골라야 장면 이동이 켜진다
  await act(async () => tabs.find(t => text(t) === '면접준비 방법').props.onClick());
  await act(async () => { await new Promise(r => setTimeout(r, 20)); });
  assert.ok(remote.calls.concat(requested).some(u => u.endsWith('/private/docs/interview-method')), '면접준비 방법은 서버 문서에서 받는다');
  const method = view.root.find(n => n.props['aria-label'] === '면접준비 방법' && n.type === 'article');
  assert.equal(text(method.findByType('h2')), '시험 안내');
  assert.equal(text(method.findByType('strong')), '순서');
  assert.deepEqual(method.findAll(n => n.type === 'section' && n.props.className === 'im-section').map(n => text(n.findByType('h3'))), ['첫 장', '둘째 장']);
  // 슬라이드 그림은 한 장씩 서버 문서로 받고, 그림 주소가 아닌 값은 그리지 않는다
  assert.ok(requested.some(u => u.endsWith('/private/docs/interview-method-slide-001')), '슬라이드는 서버 문서에서 받는다');
  assert.deepEqual(method.findAllByType('img').map(n => n.props.src), ['data:image/jpeg;base64,AAAA']);
  assert.ok(text(method).includes('슬라이드를 불러오지 못했어요'));
  assert.equal(method.findAll(n => n.props.className === 'im-flow').length, 1);
  assert.equal(method.find(n => n.props.className === 'im-flow').findAllByType('li').length, 2, '객체가 아닌 항목은 건너뛴다');
  assert.equal(method.findAll(n => n.props.className === 'im-chapters')[0].findAllByType('li').length, 1);
  assert.equal(method.find(n => n.props.className === 'im-bar-fill').props.style.width, '100%', '막대는 100%를 넘지 않는다');
  assert.ok(!text(method).includes('그리지 않는다'), '모르는 블록은 건너뛴다');
  assert.ok(text(method).includes('저는 ____입니다.'));
  assert.equal(view.root.findAll(n => n.props.className === 'ih-toolbar').length, 0, '면접준비 방법에서는 질문 도구 줄을 숨긴다');
  const chapter = method.find(n => n.type === 'button' && text(n).includes('첫 장면'));
  assert.equal(chapter.props.disabled, true, '영상을 고르기 전에는 장면 이동을 끈다');
  assert.ok(text(chapter).startsWith('1:05'));
  assert.equal(method.findAllByType('video').length, 0, '영상은 서버에서 받지 않는다');
  // 질문 추가, 수정 칸: 눌러서 답변에 넣는다. 쓰던 답은 지우지 않고 아래에 붙인다
  const { QuestionForm } = await server.ssrLoadModule('/src/components/InterviewCards.tsx');
  let form = { question: '질문', answer: '' };
  let formView;
  const draw = () => act(async () => {
    const el = React.createElement(QuestionForm, { title: '질문 추가', form, setForm: next => { form = next; }, onSubmit() {}, onCancel() {}, saving: false });
    if (formView) formView.update(el); else formView = TestRenderer.create(el);
  });
  const fill = async () => { await act(async () => formView.root.find(n => n.type === 'button' && text(n) === '두괄식 템플릿 넣기').props.onClick()); await draw(); };
  await draw();
  await act(async () => formView.root.find(n => n.type === 'button' && text(n) === '두 가지 템플릿 넣기').props.onClick());
  assert.ok(form.answer.startsWith('두 가지로 답변드리겠습니다.\n첫째, ○○입니다.') && !form.answer.includes('**'));
  form = { question: '질문', answer: '' };
  await draw();
  await fill();
  assert.equal(form.answer, '힘들었던 경험은 ○○입니다.\n인턴십에서 XX 업무를 하며 △△가 어려웠습니다.\n저는 □□로 개선했고, 그 결과 ○○를 얻었습니다.');
  form = { ...form, answer: '쓰던 답\n' };
  await draw();
  await fill();
  assert.ok(form.answer.startsWith('쓰던 답\n\n힘들었던 경험은'), '쓰던 답은 지우지 않는다');
  formView.unmount();

  // 이력서/포트폴리오: 기술별 3단계 문답과 개인 경험을 같은 탭에서 연습한다
  await act(async () => tabs.find(t => text(t).startsWith('이력서')).props.onClick());
  assert.ok(questions().includes('S3 적재는 어떻게 동작하나요?'));
  assert.equal(questions().length, PORTFOLIO_TECH_TOPICS.length + 1);
  for (const topic of PORTFOLIO_TECH_TOPICS) assert.ok(questions().includes(topic.levels[0].questions[0].q), '서버에서 받은 포트폴리오 기술 질문을 그린다');
  assert.equal(view.root.findAll(n => /ih-depth--[45]/.test(n.props.className || '')).length, 0);
  const k8s = view.root.find(n => n.type === 'article' && n.props.id === 'ih-portfolio-tech:sample-tech-1-0');
  await act(async () => k8s.find(n => n.type === 'button' && text(n) === '꼬리질문 2').props.onClick());
  assert.ok(text(k8s).includes('Depth 1') && text(k8s).includes('Depth 2') && text(k8s).includes('Depth 3'));
  await act(async () => k8s.findByProps({ className: 'ih-question-btn' }).props.onClick());
  for (const depth of [1, 2, 3]) {
    assert.ok(text(dialog()).includes(`Depth ${depth}`));
    assert.equal(q(), PORTFOLIO_TECH_TOPICS.find(topic => topic.id === 'sample-tech').levels[depth - 1].questions[0].q);
    if (depth < 3) await act(async () => dialog().find(n => n.type === 'button' && text(n) === '다음 →').props.onClick());
  }
  await act(async () => dialog().find(n => n.props['aria-label'] === '하나씩 보기 닫기').props.onClick());

  // 메뉴 바로가기와 동일한 URL에서 이력서와 포트폴리오만 보인다.
  await act(async () => view.unmount());
  await mount('/x?c=resume');
  assert.equal(questions().length, PORTFOLIO_TECH_TOPICS.length + 1);
  assert.ok(!questions().some(q => q.includes('JVM') || q === '자기소개'));
  const resumeCard = view.root.find(n => n.type === 'article' && n.props.id === 'ih-resume-deck:s3-1-0');
  await act(async () => resumeCard.find(n => n.type === 'button' && text(n) === '모범답안').props.onClick());
  assert.deepEqual(resumeCard.findAll(n => n.type === 'strong' && n.props.className === 'answer-core').map(text), ['객체 스토리지', '버킷']);
  assert.ok(!text(resumeCard).includes('**'));
  // 공식 질문 문서가 서버에 없으면 목록을 열지 않고 알린다. 핵심어 문서는 없어도 연다. 권한이 없으면 서버 문구를 보여 준다
  view.unmount();
  delete remote.docs['answer-cores']; forgetPrivate();
  await mount('/x?c=db');
  assert.ok(view.root.findAll(n => n.props.className === 'ih-question').length > 0);
  const reloadedIndex = view.root.find(n => n.type === 'article' && n.props.id === 'ih-tech:index-1-0');
  await act(async () => reloadedIndex.find(n => n.type === 'button' && text(n).startsWith('꼬리질문 1')).props.onClick());
  const reloadedFollow = reloadedIndex.find(n => n.type === 'li' && text(n).includes('복합 인덱스 순서를'));
  await act(async () => reloadedFollow.find(n => n.type === 'button' && text(n) === '답변 보기').props.onClick());
  assert.ok(text(reloadedFollow).includes('수정한 핵심 답변'), '새로 들어와도 저장한 개인 문답을 복원한다');
  view.unmount();
  delete remote.docs['interview-answers']; forgetPrivate();
  await mount('/x');
  assert.equal(view.root.findAll(n => n.props.className === 'ih-question').length, 0);
  assert.ok(text(view.toJSON()).includes('서버에 아직 자료가 없어요') && text(view.toJSON()).includes('공식 면접 질문과 답변'));
  assert.equal(view.root.findAll(n => n.type === 'article' && n.props['aria-label'] === '면접준비 방법').length, 0);
  view.unmount();
  // 질문 자료가 없어도 면접준비 방법은 따로 열린다
  await mount('/x?c=method');
  assert.ok(text(view.toJSON()).includes('서버에 아직 자료가 없어요'));
  assert.equal(text(view.root.find(n => n.type === 'article' && n.props['aria-label'] === '면접준비 방법').findByType('h2')), '시험 안내');
  view.unmount();
  remote.deny('interview-answers'); forgetPrivate();
  await mount('/x');
  assert.ok(text(view.root.find(n => n.props.role === 'alert')).includes('예시 권한 없음 문구'));
  assert.equal(view.root.findAll(n => n.props.className === 'ih-question').length, 0);
  view.unmount();
  remote.allow('interview-answers'); remote.docs['interview-answers'] = FIXTURES['interview-answers']; forgetPrivate();
  const shared = api.get;
  const withShared = other => async (url, options) => (Object.keys(FIXTURES).some(key => url.endsWith(`/private/docs/${key}`)) ? shared(url, options) : other(url));

  // 서버 문서를 못 받으면 목록을 열지 않는다(학습 완료 기록에서 질문이 빠지지 않게)
  api.get = withShared(async url => { if (url.includes('resume-deck')) throw new Error('down'); return { data: { data: [] } }; });
  await mount('/x');
  assert.ok(view.root.findAll(n => n.props.role === 'alert').length === 1);
  assert.equal(view.root.findAll(n => n.props.className === 'ih-question').length, 0);

  // 새 문서 키를 아직 모르는 서버(404)면 예전 자료로 연다. 권한 오류는 실패로 둔다
  view.unmount();
  const fail = status => Object.assign(new Error(String(status)), { response: { status } });
  api.get = withShared(async url => { if (url.includes('resume-deck')) throw fail(404); return { data: { data: url.includes('tech-interview') ? old : [] } }; });
  await mount('/x');
  assert.equal(view.root.findAll(n => n.props.role === 'alert').length, 0);
  assert.equal(view.root.findAllByProps({ className: 'ih-experience-stacks' }).length, 0, '기술 스택 자료가 없으면 빈 영역을 그리지 않는다');
  await act(async () => view.root.findAll(n => n.type === 'button' && text(n).startsWith('이력서')).at(0).props.onClick());
  assert.ok(view.root.findAll(n => n.props.className === 'ih-question').map(text).includes('무엇을 만들었나요?'));
  view.unmount();
  api.get = withShared(async url => { if (url.includes('resume-deck')) throw fail(403); return { data: { data: [] } }; });
  await mount('/x');
  assert.equal(view.root.findAll(n => n.props.role === 'alert').length, 1);
  // 인성 탭 편집: 지운 질문은 사라지고, 고친 질문은 바뀌고, 인성 탭에서 추가한 질문은 내용이 기술 같아도 인성에 남는다
  {
    const base = hub.chanungCards(CHANUNG_QUESTIONS, []).filter(c => c.category === 'personal');
    const [first, second] = base;
    const edited = hub.chanungCards(CHANUNG_QUESTIONS, [
      { id: first.id, deleted: true },
      { id: second.id, question: '고친 질문', answer: '고친 답' },
      { id: 'hub-x', added: true, stage: 1, category: '직접 추가', hub: 'personal', question: 'DB 트랜잭션 경험은?', answer: '' },
    ]);
    assert.ok(!edited.some(c => c.id === first.id), '삭제한 질문은 사라진다');
    assert.equal(edited.find(c => c.id === second.id).question, '고친 질문');
    assert.equal(edited.find(c => c.id === 'hub-x').category, 'personal');
  }
  // 기업별 면접: 서버 자료를 고르고, 이름이나 질문이 없는 기업은 뺀다. 질문 내용은 코드에 두지 않는다
  {
    const { normalizeCompanies, GROUPS } = await server.ssrLoadModule('/src/data/companyInterviews.ts');
    assert.deepEqual(GROUPS.map(g => g.id), ['mine', 'friend']);
    const list = normalizeCompanies({ companies: [
      { id: 'a', group: 'friend', name: ' 회사 ', questions: ['질문1', { q: '질문2', tag: '기술' }, { q: ' ' }] },
      { id: 'b', name: '', questions: ['x'] },
      { id: 'c', name: '빈 곳', questions: [] },
    ] });
    assert.equal(list.length, 1);
    assert.equal(list[0].name, '회사');
    assert.deepEqual(list[0].questions, [{ q: '질문1', tag: '' }, { q: '질문2', tag: '기술' }]);
    assert.deepEqual(normalizeCompanies(null), []);
  }
  console.log('interview hub ok');
} finally {
  view?.unmount();
  await server.close();
}

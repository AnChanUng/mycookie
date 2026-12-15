import assert from 'node:assert/strict';
import React from 'react';
import R, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { FIXTURES, mockPrivateApi, settle } from './private-fixtures.mjs';

// 기업 면접 준비 화면: 서버 문서(지어낸 예시 자료로 흉내)를 받아 면접 준비 화면과 같은 카드로 그리고,
// 정해진 공부 순서 한 줄로 늘어놓는지, 묶음 고르기, 답변 열기, 단계, 검색, 학습 완료, 끝없이 도는 하나씩 보기가 동작하는지 본다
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
  // 순서를 보려고 예시 문항에 종류를 더한다(뒤섞어 넣어도 정해진 순서로 나와야 한다)
  const extra = (id, category, q) => ({ id, category, q, cores: [], a: `${q} 답변`, followups: [] });
  const data = { ...FIXTURES['prep-plan'], SOURCE_LABELS: { 'essay:e-intro': '예시 대표 출처 · 예시 보조 출처' }, ESSAY_QUESTIONS: [extra('e-last', '마무리', '예시 마지막 질문'), ...FIXTURES['prep-plan'].ESSAY_QUESTIONS,
    extra('e-motive', '지원동기', '예시 지원동기 질문'), extra('e-trait', '자기소개', '예시 장점 질문'), extra('e-intro', '자기소개', '예시 자기소개 질문')] };
  const { forgetPrivate } = await server.ssrLoadModule('/src/hooks/usePrivateDoc.ts');
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const remote = mockPrivateApi(api);
  remote.docs['prep-plan'] = data;
  const { default: Page } = await server.ssrLoadModule('/src/pages/WooriFisPrepPage.tsx');
  const render = async query => {
    if (view) await act(async () => view.unmount());
    await act(async () => { view = R.create(React.createElement(MemoryRouter, { initialEntries: ['/w' + query] }, React.createElement(Page))); });
    await settle(act);
  };
  const button = (label, root = view.root) => root.findAllByType('button').find(b => text(b).startsWith(label));
  const click = async (label, root) => { const b = button(label, root); assert.ok(b, label); await act(async () => b.props.onClick()); };
  // 화면 코드에 기본으로 둔 프로젝트 주제 카드는 따로 센다(서버 문서로 만든 카드만 아래 검사 대상이다)
  const builtin = () => view.root.findAllByType('article').filter(a => String(a.props.id).startsWith('ih-builtin:'));
  const cards = () => view.root.findAllByType('article').filter(a => !String(a.props.id).startsWith('ih-builtin:'));
  const answers = () => view.root.findAll(n => n.props.className === 'ih-answer').length;
  const dialog = () => view.root.find(n => n.props.role === 'dialog');

  // 한 줄 순서: 자기소개 → 지원동기 → 이력서 내용(그 밖의 문항) → 프로젝트 경험 → 마지막 할 말 → 궁금한 것. CS와 발표는 없다
  await render('');
  // 화면 코드에 기본으로 둔 프로젝트 주제도 카드로 나온다
  const { PREP_TOPICS } = await server.ssrLoadModule('/src/data/prepTopics.ts');
  const total = data.ESSAY_QUESTIONS.length + data.PROJECT_TOPICS.length + 1;
  const questions = () => cards().map(c => text(c.findByProps({ className: 'ih-question' })));
  assert.ok(text(view.toJSON()).includes('예시 한 줄 소개'));
  assert.equal(cards().length, total);
  // 실전 보기에서는 일반 개념만 묻는 기본 질문을 접고, 전체 보기에서는 원래 질문이 돌아온다.
  const { focusCompanyCards, TARGETED_FOLLOWUPS, QUESTION_ALIASES } = await server.ssrLoadModule('/src/data/companyPractice.ts');
  const { withTargetedFollowups } = await server.ssrLoadModule('/src/data/planCards.ts');
  const demo = { id: 'project:sample', topic: 'AWS S3', question: '업로드 경험?', followups: [] };
  const enriched = withTargetedFollowups([demo], TARGETED_FOLLOWUPS);
  assert.ok(enriched[0].followups.some(f => f.question === 'AWS S3란 무엇인가요?' && f.depth === 1));
  assert.ok(enriched[0].followups.some(f => f.question.includes('100GB') && f.depth === 3));
  assert.equal(enriched[0].id, demo.id);
  const original = { id: 'builtin:example', topic: '암호화', builtin: true, followups: [{ id: 'f1', depth: 1 }, { id: 'f2', depth: 3 }] };
  assert.deepEqual(focusCompanyCards([original])[0].followups.map(f => f.id), ['f2']);
  assert.equal(focusCompanyCards([original], true)[0], original);
  const scope = { hiddenCards: [], hiddenQuestions: [] };
  assert.deepEqual(focusCompanyCards([original], false, scope)[0].followups.map(f => f.id), ['f1', 'f2']);
  assert.deepEqual(focusCompanyCards([original], false, { ...scope, hiddenQuestions: ['f2'] })[0].followups.map(f => f.id), ['f1']);
  assert.equal(focusCompanyCards([original], false, { ...scope, hiddenCards: [original.id] }).length, 0);
  const withSimilar = { ...demo, followups: [{ id: 'existing', question: 'Bucket, Object, Object Key란 무엇인가요?', depth: 1 }] };
  const enrichedSimilar = withTargetedFollowups([withSimilar], TARGETED_FOLLOWUPS, {}, QUESTION_ALIASES);
  assert.ok(enrichedSimilar[0].followups.some(f => f.duplicate));
  assert.ok(!focusCompanyCards(enrichedSimilar, false, scope)[0].followups.some(f => f.duplicate));
  assert.equal(focusCompanyCards(enrichedSimilar, true, scope), enrichedSimilar);

  assert.deepEqual(focusCompanyCards([{ ...demo, topic: '암호화' }, original]).map(c => c.id), [demo.id]);
  const showAll = view.root.findAllByType('label').find(l => text(l).includes('기존 공통 CS·중복 질문 포함')).findByType('input');
  assert.equal(showAll.props.checked, false);
  await act(async () => showAll.props.onChange({ target: { checked: true } }));
  // 기본 주제는 프로젝트 경험 묶음에 카드로 나오고, 고치고 지울 수 있다
  assert.equal(builtin().length, PREP_TOPICS.length);
  assert.ok(builtin().every(c => button('꼬리질문', c) && button('수정', c) && button('삭제', c)));
  {
    // 기본 카드와 그 꼬리질문을 고치면 고친 글만 문서의 BUILTIN_EDITS에 남고, 화면에는 고친 글이 보인다
    const cardsMod = await server.ssrLoadModule('/src/data/planCards.ts');
    const sample = [{ id: 'essay:example', question: '예시 질문', followups: [] }];
    const labelled = cardsMod.withSourceLabels(sample, { 'essay:example': '자소서 1번' });
    assert.equal(labelled[0].sourceLabel, '자소서 1번');
    assert.equal(labelled[0].question, sample[0].question);
    assert.equal(labelled[0].id, sample[0].id);
    assert.equal(cardsMod.filterPlan(labelled, { query: '자소서 1번' }).length, 1);
    const sources = { 'essay:example': ' 자소서 3번 · 이력서 1번 ' };
    const single = cardsMod.withSourceLabels(sample, sources);
    assert.equal(single[0].sourceLabel, '자소서 3번');
    assert.equal(single[0].id, sample[0].id);
    assert.equal(single[0].question, sample[0].question);
    assert.equal(cardsMod.filterPlan(single, { query: '이력서 1번' }).length, 1, '보조 출처도 검색할 수 있다');
    assert.equal(sources['essay:example'], ' 자소서 3번 · 이력서 1번 ', '원본 메타데이터를 수정하지 않는다');
    assert.equal(cardsMod.withSourceLabels(sample, { 'essay:example': ' · ' })[0].sourceLabel, undefined);
    // 삭제 또는 문서 교체 후 같은 ID의 기본 역질문에 이전 출처가 남지 않는다.
    const reversePlan = { ESSAY_QUESTIONS: [{ id: 'reverse', category: '역질문', q: '예시 역질문', a: '예시 답변' }], SOURCE_LABELS: { 'essay:reverse': '예시 출처', 'builtin:sample': '기본 질문 출처' } };
    const readPlan = plan => cardsMod.withSourceLabels(cardsMod.studyFlow(cardsMod.planData({ 'prep-plan': plan })), plan.SOURCE_LABELS).find(c => c.id === 'essay:reverse');
    assert.equal(readPlan(reversePlan).sourceLabel, '예시 출처');
    const deletedReverse = cardsMod.withoutCard(reversePlan, 'essay:reverse');
    assert.equal(readPlan(deletedReverse).fixed, true);
    assert.equal(readPlan(deletedReverse).sourceLabel, undefined);
    assert.deepEqual(deletedReverse.SOURCE_LABELS, { 'builtin:sample': '기본 질문 출처' });
    assert.equal(readPlan({ ...deletedReverse, SOURCE_LABELS: reversePlan.SOURCE_LABELS }).sourceLabel, undefined, '예전 문서에 남은 출처도 기본 역질문에는 붙이지 않는다');
    const recreated = cardsMod.withEdit(deletedReverse, 'essay:reverse', { question: '새 역질문', answer: '새 답변' });
    assert.equal(readPlan(recreated).sourceLabel, undefined);
    const replacedReverse = cardsMod.withReplaced(reversePlan, { questions: [], topics: [] }, 'new');
    assert.equal(readPlan(replacedReverse).sourceLabel, undefined);
    assert.deepEqual(replacedReverse.SOURCE_LABELS, { 'builtin:sample': '기본 질문 출처' });
    const first = cardsMod.withBuiltin([], PREP_TOPICS)[0];
    const next = cardsMod.withEdit(cardsMod.withEdit({ ESSAY_QUESTIONS: [] }, first.id, { question: '고친 질문', answer: '고친 답' }), first.followups[1].id, { question: '고친 꼬리', answer: '고친 꼬리 답' });
    assert.deepEqual(Object.keys(next.BUILTIN_EDITS), [first.id, first.followups[1].id]);
    const shown = cardsMod.withBuiltin([], PREP_TOPICS, next.BUILTIN_EDITS)[0];
    assert.deepEqual([shown.question, shown.answer, shown.followups[1].question, shown.followups[1].answer, shown.followups[1].depth], ['고친 질문', '고친 답', '고친 꼬리', '고친 꼬리 답', first.followups[1].depth]);
    assert.equal(shown.followups[0].answer, first.followups[0].answer, '고치지 않은 글은 그대로다');
    // 꼬리질문 id는 질문 글로 만들어 주제 안에서 겹치지 않고, 앞에 질문을 더해도 바뀌지 않는다
    for (const c of cardsMod.withBuiltin([], PREP_TOPICS)) assert.equal(new Set(c.followups.map(f => f.id)).size, c.followups.length, c.topic);
    const grown = PREP_TOPICS.map((t, i) => (i ? t : { ...t, levels: [{ depth: 1, questions: [{ q: '새 용어 질문', a: '답' }] }, ...t.levels] }));
    assert.equal(cardsMod.withBuiltin([], grown)[0].followups[1].id, first.followups[0].id);
    // 꼬리질문을 지우면 그 줄만 빠지고 뒤 꼬리질문의 id는 그대로다. 카드를 지우면 카드가 빠진다
    const cut = cardsMod.withoutFollowup(next, first.followups[0].id);
    const after = cardsMod.withBuiltin([], PREP_TOPICS, cut.BUILTIN_EDITS)[0];
    assert.equal(after.followups.length, first.followups.length - 1);
    assert.deepEqual([after.followups[0].id, after.followups[0].question], [first.followups[1].id, '고친 꼬리']);
    assert.equal(cardsMod.withBuiltin([], PREP_TOPICS, cardsMod.withoutCard(cut, first.id).BUILTIN_EDITS).length, PREP_TOPICS.length - 1);
    // 서버 문서의 꼬리질문도 지울 수 있다
    const doc = { ESSAY_QUESTIONS: [{ id: 'a', q: '질문', followups: [{ q: '하나' }, { q: '둘' }] }], PROJECT_TOPICS: [{ id: 'p', questions: [{ q: '대표' }, { q: '단계 하나' }, { q: '단계 둘' }] }] };
    const removedEssay = cardsMod.withoutFollowup(doc, 'essay:a-1');
    assert.deepEqual(removedEssay.ESSAY_QUESTIONS[0].followups, [{ deleted: true }, { q: '둘' }]);
    assert.deepEqual(cardsMod.planData({ 'prep-plan': removedEssay }).cards.essay[0].followups.map(f => [f.id, f.question]), [['essay:a-2', '둘']]);
    assert.equal(cardsMod.withoutFollowup(removedEssay, 'essay:a-1'), null);
    assert.equal(cardsMod.withEdit(removedEssay, 'essay:a-1', { question: '삭제됨', answer: '' }), null);
    assert.equal(cardsMod.withEdit(removedEssay, 'essay:a-2', { question: '수정', answer: '' }).ESSAY_QUESTIONS[0].followups[1].q, '수정');
    const removedProject = cardsMod.withoutFollowup(doc, 'project:p-1');
    assert.deepEqual(removedProject.PROJECT_TOPICS[0].questions, [{ q: '대표' }, { deleted: true }, { q: '단계 둘' }]);
    assert.deepEqual(cardsMod.planData({ 'prep-plan': removedProject }).cards.project[0].followups.map(f => [f.id, f.question]), [['project:p-2', '단계 둘']]);
    assert.equal(cardsMod.withoutFollowup(doc, 'essay:a-9'), null);
  }
  // 꼬리질문을 펼치면 줄마다 수정과 삭제 단추가 있다
  await click('꼬리질문', builtin()[0]);
  const followDeletes = builtin()[0].findAll(n => n.type === 'button' && String(n.props.className || '').includes('ih-follow-delete'));
  assert.ok(followDeletes.length > 0 && followDeletes.every(b => String(b.props['aria-label']).endsWith('삭제')));
  // 꼬리질문마다 학습 완료를 표시할 수 있고, 완료 숨기기를 켜면 완료한 꼬리질문이 빠지고 숨긴 수를 알려 준다
  {
    const follows = () => builtin()[0].findAll(n => n.type === 'li' && String(n.props.className || '').startsWith('ih-follow'));
    const before = follows().length;
    const box = follows()[0].find(n => n.type === 'input' && n.props.type === 'checkbox');
    assert.equal(box.props.checked, false);
    await act(async () => box.props.onChange());
    assert.equal(follows()[0].find(n => n.type === 'input').props.checked, true);
    assert.ok(text(builtin()[0]).includes('완료 1'));
    const hide = view.root.findAll(n => n.type === 'label' && text(n).includes('완료 숨기기'))[0].find(n => n.type === 'input');
    await act(async () => hide.props.onChange({ target: { checked: true } }));
    assert.equal(follows().length, before - 1);
    assert.ok(text(builtin()[0]).includes('완료한 꼬리질문 1개를 숨겼어요'));
    await act(async () => view.root.findAll(n => n.type === 'label' && text(n).includes('완료 숨기기'))[0].find(n => n.type === 'input').props.onChange({ target: { checked: false } }));
    await act(async () => follows()[0].find(n => n.type === 'input').props.onChange());
    assert.equal(follows()[0].find(n => n.type === 'input').props.checked, false);
  }
  await click('꼬리질문', builtin()[0]);
  assert.deepEqual(questions(), ['[예시 대표 출처] 예시 자기소개 질문', '예시 지원동기 질문', '예시 장점 질문', '예시 문항 질문 하나', '예시 문항 질문 둘',
    '예시 마지막 질문', '마지막으로 우리에게 궁금한 것이 있나요?', '예시 첫 질문', '예시 둘째 주제 질문']);
  assert.deepEqual(view.root.findAllByType('h2').map(h => text(h).replace(/\d+$/, '')), ['인성 질문', '자기소개서 질문']);
  assert.ok(!text(view.toJSON()).includes('예시 CS 질문') && !text(view.toJSON()).includes('예시 장 하나'));
  assert.equal(answers(), 0);
  // 질문을 먼저 볼 수 있게 답변 템플릿은 접은 상태로 시작한다
  assert.equal(view.root.find(n => n.props.className === 'ih-template').props.open, false);

  // 경력 카드: 주제 하나가 카드 하나, 나머지 질문은 꼬리질문이다
  const project = () => cards().find(c => text(c).includes('예시 첫 질문'));
  // 주제에 적어 둔 말하기 전 확인 글은 카드에 보여 주지 않는다
  assert.ok(!text(view.toJSON()).includes('말하기 전 확인'));
  await click('모범답안', project());
  assert.equal(answers(), 1);
  assert.ok(text(project()).includes('예시 첫 답변') && !text(project()).includes('예시 준비 메모'));
  await click('꼬리질문 2', project());
  assert.ok(text(project()).includes('예시 꼬리 질문 셋'));

  // 핵심어 가리기와 볼 단계
  const check = label => view.root.findAllByType('label').find(l => text(l).includes(label)).findByType('input');
  // 핵심어는 가린 채로 시작하고, 끄면 보인다
  assert.equal(check('핵심어 가리기').props.checked, true);
  assert.equal(view.root.findAll(n => n.props.className === 'ih-cores').length, 0);
  await act(async () => check('핵심어 가리기').props.onChange({ target: { checked: false } }));
  assert.ok(view.root.findAll(n => n.props.className === 'ih-cores').length > 0);
  await act(async () => check('핵심어 가리기').props.onChange({ target: { checked: true } }));
  assert.equal(view.root.findAll(n => n.props.className === 'ih-cores').length, 0);
  // 볼 단계는 여러 개 고를 수 있다. Depth 2만 고르면 그 단계 질문이 대표로 올라오고, 그 단계 질문이 없는 카드는 빠진다
  const depthBoxes = () => view.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox' && n.parent?.parent?.props.className === 'ih-seg');
  const depthState = () => depthBoxes().map(n => [text(n.parent), n.props.checked]);
  const pick = name => act(async () => depthBoxes().find(n => text(n.parent) === name).props.onChange());
  assert.deepEqual(depthState(), [['전체', true], ['Depth 1', false], ['Depth 2', false], ['Depth 3', false]]);
  await pick('Depth 2');
  assert.ok(cards().length > 0 && cards().length < total);
  assert.ok(questions().includes('예시 꼬리 질문 둘') && !questions().includes('예시 첫 질문'));
  await pick('Depth 2');
  await pick('Depth 1');
  assert.equal(cards().length, total);
  assert.ok(!questions().includes('예시 꼬리 질문 둘'));
  // 1과 2를 함께 고르면 1단계 대표 질문에 2단계 꼬리질문이 붙는다
  await pick('Depth 2');
  assert.deepEqual(depthState().filter(([, on]) => on).map(([name]) => name), ['Depth 1', 'Depth 2']);
  assert.equal(cards().length, total);
  await pick('전체');
  assert.equal(cards().length, total);

  // 왼쪽 메뉴: 묶음을 누르면 그 묶음만, 주소로도 고른다
  // 메뉴는 인성 질문과 자기소개서 질문 둘뿐이다. 예전 묶음 이름으로 들어온 주소는 그 묶음이 속한 쪽을 연다
  const menu = () => view.root.findAll(n => n.type === 'button' && String(n.props.className).includes('ih-tab')).map(t => text(t).replace(/\d+$/, ''));
  assert.deepEqual(menu(), ['전체', '인성 질문', '자기소개서 질문']);
  await click('자기소개서 질문');
  assert.equal(cards().length, data.PROJECT_TOPICS.length);
  await click('인성 질문');
  assert.equal(cards().length, total - data.PROJECT_TOPICS.length);
  await click('전체');
  assert.equal(cards().length, total);
  await render('?group=' + encodeURIComponent('프로젝트 경험'));
  assert.equal(cards().length, data.PROJECT_TOPICS.length);
  await render('?group=' + encodeURIComponent('이력서 내용'));
  assert.equal(cards().length, total - data.PROJECT_TOPICS.length);

  // 답변 글로도 찾는다
  await render('');
  const search = value => act(async () => view.root.findAllByType('input').find(i => i.props.type === 'search').props.onChange({ target: { value } }));
  await search('꼬리 답변 둘'); assert.equal(cards().length, 1);
  await search('없는 낱말'); assert.equal(cards().length, 0);
  await search('');

  // 학습 완료를 세고 숨긴다
  await act(async () => cards()[0].findByType('input').props.onChange());
  await act(async () => check('완료 숨기기').props.onChange({ target: { checked: true } }));
  assert.equal(cards().length, total - 1);
  assert.ok(text(view.root.find(n => n.props.className === 'ih-progress')).startsWith(`완료 1/${total + PREP_TOPICS.length}`));
  await act(async () => check('완료 숨기기').props.onChange({ target: { checked: false } }));

  // 하나씩 보기: 질문마다 한 장이고, 마지막 장 다음은 첫 장으로, 첫 장 이전은 마지막 장으로 돈다
  await click('하나씩 보기');
  assert.equal(text(dialog().findByProps({ className: 'ih-focus-q' })), '[예시 대표 출처] 예시 자기소개 질문');
  const count = () => text(dialog().find(n => n.props.className === 'ih-focus-count'));
  const pages = Number(count().split(' / ')[1]);
  assert.ok(pages > total && count().startsWith('1 /') && text(dialog()).includes('예시 자기소개 질문'));
  await click('← 이전', dialog());
  assert.equal(count(), `${pages} / ${pages}`);
  assert.ok(text(dialog()).includes('마지막으로 우리에게 궁금한 것이 있나요?'));
  await click('다음', dialog());
  assert.ok(count().startsWith('1 /') && text(dialog()).includes('예시 자기소개 질문'));
  await click('닫기', dialog());

  // 삭제: 확인을 받고 서버 문서에서 그 문항을 빼 저장한다. 화면에서도 바로 사라지고, 자리만 잡아 둔 카드에는 삭제 단추가 없다
  const puts = [];
  api.put = async (url, body) => { puts.push([url, body]); remote.docs['prep-plan'] = body.data; return { data: { updatedAt: '2026-01-02T00:00:00Z' } }; };
  const input = (root, type) => root.findAllByType(type)[0];
  const fill = async (form, question, answer) => {
    await act(async () => input(form, 'input').props.onChange({ target: { value: question } }));
    await act(async () => input(form, 'textarea').props.onChange({ target: { value: answer } }));
    await act(async () => form.props.onSubmit({ preventDefault() {} }));
    await settle(act);
  };
  const form = title => view.root.findAll(n => n.type === 'form' && n.props['aria-label'] === title)[0];
  // 하나씩 보기: 펼친 꼬리질문 체크와 삭제, 삭제 취소, 뒤 질문 완료 기록 보존.
  await act(async () => project().findByProps({ className: 'ih-question-btn' }).props.onClick());
  await click('꼬리질문 2', dialog());
  const focusFollows = () => dialog().findAll(n => n.type === 'li' && String(n.props.className || '').startsWith('ih-follow'));
  // 펼친 꼬리질문 안에서 바로 수정하면 서버와 다음 장이 함께 갱신된다.
  await click('수정', focusFollows()[0]);
  await fill(form('꼬리질문 수정'), '예시 꼬리 질문 둘', '**하나씩 보기에서 고친 답**');
  assert.equal(puts.at(-1)[1].data.PROJECT_TOPICS[0].questions[1].a, '**하나씩 보기에서 고친 답**');
  await click('다음', dialog());
  await click('답변 보기', dialog());
  assert.ok(text(dialog()).includes('하나씩 보기에서 고친 답'));
  // 현재 꼬리질문 장의 수정도 같은 실제 ID로 저장된다.
  await click('수정', dialog());
  await fill(form('질문 수정'), '예시 꼬리 질문 둘', '**한 장에서 다시 고친 답**');
  assert.equal(puts.at(-1)[1].data.PROJECT_TOPICS[0].questions[1].a, '**한 장에서 다시 고친 답**');
  assert.ok(text(dialog()).includes('한 장에서 다시 고친 답'));
  await click('← 이전', dialog());
  await click('꼬리질문 2', dialog());
  await click('답변 보기', focusFollows()[0]);
  assert.ok(text(focusFollows()[0]).includes('한 장에서 다시 고친 답'));
  puts.length = 0;

  const nextBox = () => focusFollows().find(n => text(n).includes('예시 꼬리 질문 셋')).findByType('input');
  await act(async () => nextBox().props.onChange());
  assert.equal(nextBox().props.checked, true);
  window.confirm = () => false;
  await click('삭제', focusFollows()[0]);
  assert.equal(puts.length, 0);
  assert.equal(focusFollows().length, 2);
  window.confirm = () => true;
  await click('삭제', focusFollows()[0]);
  await settle(act);
  assert.equal(puts.length, 1);
  assert.equal(focusFollows().length, 1);
  assert.equal(nextBox().props.checked, true);
  assert.deepEqual(puts[0][1].data.PROJECT_TOPICS[0].questions[1], { deleted: true });
  await click('닫기', dialog());
  // Depth 3으로 대표 위치에 올린 질문도 실제 꼬리질문만 삭제한다.
  await pick('Depth 3');
  const promoted = cards().find(c => text(c).includes('예시 꼬리 질문 셋'));
  assert.equal(promoted.findByType('input').props.checked, true);
  await act(async () => promoted.findByProps({ className: 'ih-question-btn' }).props.onClick());
  assert.ok(text(dialog()).includes('예시 꼬리 질문 셋'));
  await click('삭제', dialog());
  await settle(act);
  const remainingDialogs = view.root.findAll(n => n.props.role === 'dialog');
  if (remainingDialogs.length) await click('닫기', remainingDialogs[0]);
  assert.equal(puts.at(-1)[1].data.PROJECT_TOPICS.length, data.PROJECT_TOPICS.length);
  assert.deepEqual(puts.at(-1)[1].data.PROJECT_TOPICS[0].questions[2], { deleted: true });
  await pick('전체');
  assert.ok(project());
  puts.length = 0;
  // 역질문 자리(자료에 없을 때 자리만 잡아 두는 카드, 문항을 넣으면 그 문항)는 인성 질문의 맨 끝이다
  const reverse = () => cards().findLast(c => !text(c).includes('예시 첫 질문') && !text(c).includes('예시 둘째 주제 질문'));
  const trait = () => cards().find(c => text(c).includes('예시 장점 질문'));
  window.confirm = () => false;
  await click('삭제', trait());
  assert.equal(puts.length, 0);
  assert.ok(trait());
  window.confirm = () => true;
  await click('삭제', trait());
  await settle(act);
  assert.equal(puts.length, 1);
  assert.ok(puts[0][0].endsWith('/private/docs/prep-plan') && !puts[0][1].data.ESSAY_QUESTIONS.some(q => q.id === 'e-trait'));
  assert.equal(puts[0][1].data.PROJECT_TOPICS.length, data.PROJECT_TOPICS.length);
  assert.equal(cards().length, total - 1);
  assert.ok(!trait());
  assert.ok(!button('삭제', reverse()));
  await click('삭제', cards().find(c => text(c).includes('예시 첫 질문')));
  await settle(act);
  assert.equal(puts[1][1].data.PROJECT_TOPICS.length, data.PROJECT_TOPICS.length - 1);

  // 수정: 질문과 답변을 고쳐 저장한다. 자리만 잡아 둔 카드를 고치면 그 묶음의 새 문항으로 들어간다
  await click('수정', cards().find(c => text(c).includes('예시 지원동기 질문')));
  await fill(form('질문 수정'), '고친 지원동기 질문', '고친 답변');
  assert.equal(puts.at(-1)[1].data.ESSAY_QUESTIONS.find(q => q.id === 'e-motive').q, '고친 지원동기 질문');
  assert.equal(puts.at(-1)[1].data.ESSAY_QUESTIONS.find(q => q.id === 'e-motive').a, '고친 답변');
  assert.ok(questions().includes('고친 지원동기 질문') && !questions().includes('예시 지원동기 질문'));
  const before = cards().length;
  await click('수정', reverse());
  await fill(form('질문 수정'), '고친 역질문', '역질문 답변');
  assert.equal(cards().length, before);
  assert.ok(text(reverse()).includes('고친 역질문'));
  assert.ok(button('삭제', reverse()), '이제 진짜 문항이라 지울 수 있다');

  // 붙여 넣어 한 번에 추가: 글머리표 줄이 질문, 아래가 답변, 들여 쓴 글머리표는 꼬리질문. 제목으로 묶음을 고른다
  const { parseOutline } = await server.ssrLoadModule('/src/data/planCards.ts');
  assert.deepEqual(parseOutline('머리말\n* 가\n답 하나\n답 둘\n   * 가의 꼬리\n꼬리 답\n* 나'), { topics: [], questions: [
    { question: '가', answer: '답 하나\n답 둘', followups: [{ question: '가의 꼬리', answer: '꼬리 답' }] }, { question: '나', answer: '', followups: [] }] });
  // 번호가 붙은 주제와 Depth 줄: 들여 쓴 번호 줄이 대표 질문, 주제 아래 글머리표가 단계별 질문이다
  const outline = parseOutline(['* 머리말 노릇', '소속 하나', '   1. 대표 질문 하나?', '소속 둘', '   1. 대표 질문 둘?', '2. 묶음 제목', '1. 주제 하나', 'Depth 1', '   * 하나의 첫 단계?',
    'Depth 3', '   * 하나의 셋째 단계?', '2. 주제 둘', 'Depth 2', '   * 둘의 둘째 단계?', '* 다음 문항', '다음 답'].join('\n'));
  assert.deepEqual(outline.questions, [{ question: '다음 문항', answer: '다음 답', followups: [] }]);
  assert.deepEqual(outline.topics, [
    { title: '주제 하나', org: '소속 하나', questions: [{ question: '대표 질문 하나?', answer: '' }, { question: '하나의 첫 단계?', answer: '', depth: 1 }, { question: '하나의 셋째 단계?', answer: '', depth: 3 }] },
    { title: '주제 둘', org: '소속 둘', questions: [{ question: '대표 질문 둘?', answer: '' }, { question: '둘의 둘째 단계?', answer: '', depth: 2 }] }]);
  const beforePaste = cards().length;
  await click('붙여 넣어 한 번에 추가');
  const pasteForm = form('붙여 넣어 한 번에 추가');
  await act(async () => pasteForm.findByType('textarea').props.onChange({ target: { value: '* 마지막 할말 예시\n붙여 넣은 마지막 답\n* 붙여 넣은 그 밖의 질문\n그 밖의 답\n   * 붙여 넣은 꼬리\n꼬리 답' } }));
  assert.ok(text(form('붙여 넣어 한 번에 추가')).includes('질문 2개, 꼬리질문 1개'));
  await act(async () => form('붙여 넣어 한 번에 추가').props.onSubmit({ preventDefault() {} }));
  await settle(act);
  assert.equal(cards().length, beforePaste + 2);
  const pasted = puts.at(-1)[1].data.ESSAY_QUESTIONS.slice(-2);
  assert.deepEqual(pasted.map(q => [q.flow, q.q, q.a, q.followups.length]), [['closing', '마지막 할말 예시', '붙여 넣은 마지막 답', 0], ['resume', '붙여 넣은 그 밖의 질문', '그 밖의 답', 1]]);
  assert.ok(button('꼬리질문 1', cards().find(c => text(c).includes('붙여 넣은 그 밖의 질문'))));

  // 답변을 열어도 수정 버튼은 하나만 유지하고, 꼬리질문도 수정한다
  const topic = () => cards().find(c => text(c).includes('예시 둘째 주제 질문')) || cards().find(c => button('꼬리질문', c));
  const withFollow = () => cards().find(c => button('꼬리질문', c));
  await click('모범답안', withFollow());
  assert.ok(button('수정', withFollow()));
  assert.ok(!button('모범답안 수정', withFollow()));
  await click('꼬리질문', withFollow());
  const follow = withFollow().findAll(n => n.type === 'li' && String(n.props.className).startsWith('ih-follow'))[0];
  await click('수정', follow);
  await fill(form('꼬리질문 수정'), '고친 꼬리질문', '고친 꼬리 답변');
  assert.ok(JSON.stringify(puts.at(-1)[1].data).includes('고친 꼬리 답변') && JSON.stringify(puts.at(-1)[1].data).includes('고친 꼬리질문'));
  assert.ok(topic());

  // 추가: 묶음을 골라 넣으면 그 묶음 끝에 붙는다
  await click('+ 질문 추가');
  await act(async () => view.root.findAll(n => n.type === 'select' && n.props.value === 'resume')[0].props.onChange({ target: { value: 'intro' } }));
  await fill(form('질문 추가'), '새로 넣은 질문', '새 답변');
  assert.equal(cards().length, before + 3);
  assert.deepEqual(questions().slice(0, 2), ['[예시 대표 출처] 예시 자기소개 질문', '새로 넣은 질문']);
  assert.ok(button('+ 질문 추가'));

  // 붙여 넣으면서 지금 있는 문항을 모두 지우고 그 글만 남길 수 있다(묻고 나서 바꾼다)
  await click('붙여 넣어 한 번에 추가');
  await act(async () => form('붙여 넣어 한 번에 추가').findByType('textarea').props.onChange({ target: { value: '* 남길 질문\n남길 답' } }));
  await act(async () => form('붙여 넣어 한 번에 추가').findAll(n => n.type === 'input' && n.props.type === 'checkbox')[0].props.onChange({ target: { checked: true } }));
  assert.ok(button('모두 지우고 1개로 바꾸기', form('붙여 넣어 한 번에 추가')));
  window.confirm = () => false;
  const putsBefore = puts.length;
  await act(async () => form('붙여 넣어 한 번에 추가').props.onSubmit({ preventDefault() {} }));
  await settle(act);
  assert.equal(puts.length, putsBefore, '묻는 창에서 취소하면 저장하지 않는다');
  window.confirm = () => true;
  await act(async () => form('붙여 넣어 한 번에 추가').props.onSubmit({ preventDefault() {} }));
  await settle(act);
  const replaced = puts.at(-1)[1].data;
  assert.deepEqual([replaced.ESSAY_QUESTIONS.map(q => q.q), replaced.PROJECT_TOPICS, replaced.CS_QUESTIONS, replaced.WOORIFIS_META], [['남길 질문'], [], [], {}]);
  assert.deepEqual(questions(), ['남길 질문', '마지막으로 우리에게 궁금한 것이 있나요?']);
  remote.docs['prep-plan'] = data; forgetPrivate();

  // 단계별 질문 문서는 없어도 열린다(본 질문만 보인다). 준비 자료가 없거나 권한이 없으면 알린다
  delete remote.docs['prep-plan-depth']; forgetPrivate();
  await render('');
  assert.equal(cards().length, total);
  delete remote.docs['prep-plan']; forgetPrivate();
  await render('');
  assert.equal(cards().length, 0);
  assert.ok(text(view.toJSON()).includes('서버에 아직 자료가 없어요'));
  remote.deny('prep-plan'); forgetPrivate();
  await render('');
  assert.ok(text(view.root.findByProps({ role: 'alert' })).includes('예시 권한 없음 문구'));
  console.log('PASS: one ordered study flow, groups, depth, search, completion, looping focus, missing and denied states');
} finally {
  if (view) await act(async () => view.unmount());
  await server.close();
}

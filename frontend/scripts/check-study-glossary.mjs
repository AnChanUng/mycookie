import assert from 'node:assert/strict';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { initialGlossary, normalizeTerm, glossaryRows, saveTerm, reviewTerm, dueTerms, cleanSources, isMastered, setMastered } from '../src/data/studyGlossary.js';
import { normalizeCompanies } from '../src/data/companyInterviews.js';

const sample = initialGlossary();
assert.equal(normalizeTerm('  AWS  S3 '), normalizeTerm('aws s3'));
assert.throws(() => saveTerm(sample, { term: 'aws s3', answer: '예시' }), /이미 등록/);
assert.deepEqual(glossaryRows({ terms: [] }), []);
assert.throws(() => glossaryRows({ invalid: [] }));
assert.deepEqual(cleanSources([{ url: 'javascript:alert(1)' }, { url: '//example.org' }, { url: 'https://example.org', title: '참고' }]), [{ url: 'https://example.org', title: '참고' }]);
const now = 1_000_000_000;
let rows = saveTerm(sample, { term: '예시 용어', answer: '예시 답변' }, undefined, now);
const id = rows.at(-1).id;
assert.equal(rows.length, sample.length + 1);
assert.equal(dueTerms(rows, now, 3).length, 3);
rows = reviewTerm(rows, id, 'unknown', now);
assert.equal(rows.at(-1).dueAt, now + 600_000);
assert.ok(!dueTerms(rows, now).some(row => row.id === id));
rows = reviewTerm(rows, id, 'learning', now);
assert.equal(rows.at(-1).dueAt, now + 86_400_000);
for (const d of [1, 3, 7, 14, 14]) {
  rows = reviewTerm(rows, id, 'known', now);
  assert.equal(rows.at(-1).dueAt, now + d * 86_400_000);
}
assert.equal(saveTerm(rows, { term: '수정 용어', answer: '수정 답변' }, id, now).at(-1).rating, 'known');
const beforeMastered = rows.at(-1);
rows = setMastered(rows, id, true);
assert.ok(isMastered(rows.at(-1)));
assert.ok(!dueTerms(rows, now + 365 * 86_400_000, 20).some(r => r.id === id));
assert.throws(() => reviewTerm(rows, id, 'known', now), /체크를 해제/);
assert.equal(setMastered(rows, id, true).at(-1), rows.at(-1));
rows = setMastered(rows, id, false);
assert.equal(isMastered(rows.at(-1)), false);
assert.equal(rows.at(-1).streak, beforeMastered.streak);
assert.equal(rows.at(-1).lastReviewedAt, beforeMastered.lastReviewedAt);
assert.ok(dueTerms(rows, now, 20).some(r => r.id === id));

const companies = normalizeCompanies({ companies: [{ id: 'a', group: 'mine', name: '예시 회사', questions: [{ q: '같은 질문' }] }] },
  { INTERVIEW_TRACKS: [{ id: 'x', name: '예시 회사' }, { id: 'y', name: '다른 회사' }],
    TECHNICAL_INTERVIEW: [{ source: 'x', question: '같은 질문', answer: '답변' }, { source: 'x', question: '새 질문' }, { source: 'y', question: '지인 질문' }] });
assert.deepEqual(companies.map(c => [c.name, c.group, c.questions.length]), [['예시 회사', 'friend', 2], ['다른 회사', 'friend', 1]]);
assert.equal(companies[0].questions[0].answer, '답변');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.localStorage = { getItem: k => k === 'sync:account' ? JSON.stringify({ id: 'example', token: 'test-token' }) : null, setItem() {}, removeItem() {} };
globalThis.window = new EventTarget();
window.location = { href: 'http://localhost/', origin: 'http://localhost' };
globalThis.document = { activeElement: null };
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
let view;
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  let stored = null, failWrite = false;
  const docs = new Map();
  api.get = async url => ({ data: { data: url.endsWith('/study-glossary') ? stored : docs.get(url) ?? null } });
  api.put = async (url, body) => {
    if (failWrite) throw new Error('저장 실패');
    if (url.endsWith('/study-glossary')) stored = JSON.parse(JSON.stringify(body.data));
    else docs.set(url, body.data);
    return { data: { ok: true } };
  };
  const { GlossaryProvider, TodayGlossary, GlossaryCapture } = await server.ssrLoadModule('/src/components/StudyGlossary.jsx');
  const { default: Page } = await server.ssrLoadModule('/src/pages/StudyGlossaryPage.jsx');
  const { useCompanyPrepState } = await server.ssrLoadModule('/src/hooks/useCompanyPrepState.js');
  function PrepButton() {
    const model = useCompanyPrepState();
    return React.createElement('button', { onClick: () => model.setArchived('example', !model.archived('example')) }, model.archived('example') ? '복원' : '완료');
  }
  const render = async () => {
    if (view) await act(async () => view.unmount());
    await act(async () => { view = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(GlossaryProvider, null,
      React.createElement(TodayGlossary), React.createElement(Page),
      React.createElement(GlossaryCapture, { item: { id: 'sample', question: '예시 관련 질문' } }), React.createElement(PrepButton)))); });
    await act(async () => {});
  };
  const t = n => typeof n === 'string' ? n : (Array.isArray(n) ? n : n?.children || []).map(t).join('');
  const button = (label, root = view.root) => root.findAllByType('button').find(b => t(b) === label);
  const click = async (label, root) => { assert.ok(button(label, root), label); await act(async () => { await button(label, root).props.onClick(); }); };
  await render();
  assert.ok(t(view.toJSON()).includes('오늘의 복습 용어'));
  assert.ok(!view.root.findAllByProps({ className: 'gl-stats' }).length, '목록 탭의 개수와 중복되는 통계는 그리지 않는다');
  const cards = () => view.root.findAllByType('article');
  assert.equal(cards().length, sample.length);
  const s3 = () => cards().find(c => t(c).includes('AWS S3'));
  assert.ok(!s3().findAll(n => String(n.props.className).startsWith('gl-rating')).length, '복습 버튼이 보여 주는 상태를 배지로 반복하지 않는다');
  await click('모범답변 보기', s3());
  assert.ok(t(s3()).includes('AWS 객체 스토리지'));
  await click('잘 알아요', s3());
  assert.equal(stored.terms.find(r => r.id === sample[0].id).rating, 'known');
  assert.equal(cards().length, sample.length - 1);
  await click(`학습 중 (${sample.length})`);
  const complete = (card, checked) => act(async () => { await card.findByType('input').props.onChange({ target: { checked } }); });
  await complete(s3(), true);
  assert.equal(stored.terms.find(r => r.id === sample[0].id).mastered, true);
  assert.ok(!s3());
  assert.ok(!t(view.root.findByProps({ 'aria-label': '오늘의 복습 용어' })).includes('AWS S3'));
  await render();
  assert.ok(!s3());
  await click('학습 완료 (1)');
  assert.ok(s3().findByType('input').props.checked);
  assert.ok(!button('잘 알아요', s3()));
  await complete(s3(), false);
  assert.equal(stored.terms.find(r => r.id === sample[0].id).mastered, false);
  assert.equal(stored.terms.find(r => r.id === sample[0].id).rating, 'known');
  assert.ok(!s3());
  await click(`오늘 복습 (${sample.length})`);
  assert.ok(s3());
  assert.ok(t(view.root.findByProps({ 'aria-label': '오늘의 복습 용어' })).includes('AWS S3'));
  await click('잘 알아요', s3());
  await click('+ 용어 추가');
  const dialog = () => view.root.findByType('dialog');
  await act(async () => dialog().findAllByType('input')[0].props.onChange({ target: { value: '예시 DB 개념' } }));
  await act(async () => dialog().findByType('textarea').props.onChange({ target: { value: '예시 모범답변' } }));
  await act(async () => { dialog().findByType('form').props.onSubmit({ preventDefault() {} }); });
  await act(async () => {});
  assert.ok(stored.terms.some(r => r.term === '예시 DB 개념'));
  await render();
  assert.ok(stored.terms.some(r => r.term === '예시 DB 개념'));
  const added = () => cards().find(c => t(c).includes('예시 DB 개념'));
  await click('삭제', added());
  await click('취소', added());
  assert.ok(added());
  await click('삭제', added());
  await click('삭제 확인', added());
  assert.ok(!stored.terms.some(r => r.term === '예시 DB 개념'));
  await click('완료');
  assert.ok(docs.get('/private/docs/company-prep-state').archived.example);
  await click('복원');
  assert.equal(docs.get('/private/docs/company-prep-state').archived.example, undefined);
  failWrite = true;
  const before = JSON.stringify(stored);
  await click('모름', cards()[0]);
  assert.equal(JSON.stringify(stored), before);
  assert.ok(t(view.toJSON()).includes('저장 실패'));
  console.log('PASS: glossary scheduling, duplicates, source validation, linked interview grouping, create/review/delete, mastered hide/restore, persistence, archive/restore and failure');
} finally { if (view) await act(async () => view.unmount()); await server.close(); }

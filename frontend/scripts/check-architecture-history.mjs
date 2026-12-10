import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = Object.assign(new EventTarget(), {location: {host: 'test.invalid', pathname: '/', search: ''}});
globalThis.document = Object.assign(new EventTarget(), {referrer: ''});
globalThis.localStorage = {getItem: key => key === 'sync:account' ? JSON.stringify({id: 1, token: 'test'}) : null};
const drafts = new Map();
globalThis.sessionStorage = {getItem: key => drafts.get(key), setItem: (key,value) => drafts.set(key,value)};

const server = await createServer({server: {middlewareMode: true}, appType: 'custom'});
let view;
try {
  const {default: Page} = await server.ssrLoadModule('/src/pages/ArchitecturePractice.jsx');
  const {default: api} = await server.ssrLoadModule('/src/api.js');
  const q = {id: 'purchase', version: 1, title: '구매', scenario: '상황', answerFields: [], criteria: ['첫째','둘째','셋째']};
  const grade = flags => ({score: flags.filter(Boolean).length, outOf: flags.length,
    items: flags.map((met,i) => ({number: i+1, met, quote: met ? '구매' : ''}))});
  let submissions = 0;
  api.defaults.adapter = async config => {
    let data;
    if (config.url.endsWith('/questions')) data = [q];
    else if (config.url.endsWith('/history/first')) data = {question:'purchase',version:1,answer:'구매 답안',result:grade([true,false,false])};
    else if (config.method === 'post') {
      const body = JSON.parse(config.data);
      assert.equal(body.answer,'수정한 구매 답안');
      assert.equal(body.keepAnswer,false);
      submissions++;
      data = {status:'complete',result:grade([false,true,false])};
    } else throw Error(config.url);
    return {data,status:200,statusText:'OK',headers:{},config};
  };
  const h = React.createElement;
  await act(async () => {
    view = TestRenderer.create(h(MemoryRouter,{initialEntries:['/web/practical/architecture/purchase?attempt=first']},
      h(Routes,null,h(Route,{path:'/web/practical/architecture/:id',element:h(Page)}))));
  });
  const input = view.root.findByType('textarea');
  assert.equal(input.props.value,'구매 답안');
  await act(() => input.props.onChange({target:{value:'수정한 구매 답안'}}));
  await act(() => view.root.findAllByType('button').find(b => b.children.includes('답안 제출하고 채점받기')).props.onClick());
  const rendered = JSON.stringify(view.toJSON());
  for (const label of ['미충족 → 충족','충족 → 미충족','유지']) assert.ok(rendered.includes(label), label);
  assert.equal(submissions,1);
  await act(() => view.unmount());

  // Replay a recorded Gemini receipt locally; no provider or backend is contacted.
  const fixture = name => readFileSync(new URL('../../rag/architecture-grading/' + name, import.meta.url), 'utf8');
  const {answer} = JSON.parse(fixture('purchase-cache-v2.json')).find(row => row.id === 'C2');
  const {items} = JSON.parse(fixture('purchase-cache-v2-repeat.jsonl').split('\n').find(line => JSON.parse(line).id === 'C2'));
  const result = {score: 2, outOf: 4, items};
  const question = {...q, id:'cache', version:2, criteria:['관리자','캐시','결제','시험']};
  const context = '수정 커밋이 끝난 뒤 관리자와 일반 사용자의 새 요청은 기본 DB의 새 트랜잭션에서 가격을 읽는다.';
  const quote = items[2].quote;
  let posted = 0;
  api.defaults.adapter = async config => {
    let data;
    if (config.url.endsWith('/questions')) data = [question];
    else if (config.url.endsWith('/history/c2')) data = {question:'cache', version:2, answer, result};
    else if (config.method === 'post') {
      posted++;
      assert.equal(JSON.parse(config.data).answer, answer);
      data = {status:'complete', result};
    } else throw Error(config.url);
    return {data,status:200,statusText:'OK',headers:{},config};
  };
  await act(async () => {
    view = TestRenderer.create(h(MemoryRouter,{initialEntries:['/web/practical/architecture/cache?attempt=c2']},
      h(Routes,null,h(Route,{path:'/web/practical/architecture/:id',element:h(Page)}))));
  });
  function verifyEvidence(count) {
    const evidence = view.root.findAllByType('blockquote').filter(node => node.children[0] === quote);
    assert.equal(evidence.length, count);
    for (const node of evidence) {
      const details = node.parent.findByType('details');
      assert.equal(details.props.open, undefined);
      assert.deepEqual(details.findByType('summary').children, ['앞 문맥 보기']);
      assert.deepEqual(details.findByType('p').children, [context]);
    }
  }
  verifyEvidence(1);
  assert.equal(posted, 0);
  await act(() => view.root.findAllByType('button').find(b => b.children.includes('답안 제출하고 채점받기')).props.onClick());
  verifyEvidence(2);
  assert.equal(posted, 1);
  console.log('이전 답안·재작성 비교 및 기존 C2 이력·제출 결과의 앞 문맥 확인');
} finally {
  if (view) await act(() => view.unmount());
  await server.close();
}

import assert from 'node:assert/strict';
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
  console.log('이전 답안 조회, 재작성, 세 가지 항목 변화 확인');
} finally {
  if (view) await act(() => view.unmount());
  await server.close();
}

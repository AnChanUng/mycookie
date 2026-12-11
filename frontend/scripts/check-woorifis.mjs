import assert from 'node:assert/strict';import React from 'react';import R,{act} from 'react-test-renderer';import {MemoryRouter} from 'react-router-dom';import {createServer} from 'vite';
import {FIXTURES,mockPrivateApi,settle} from './private-fixtures.mjs';
// 기업 면접 준비 화면: 서버 문서(지어낸 예시 자료로 흉내)를 받아 네 영역을 그리고, 답변 열기, 단계 고르기, 검색이 동작하는지 본다
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};globalThis.window=new EventTarget();
const s=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});let v;const text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('');
try{
const data=FIXTURES['prep-plan'];
const {forgetPrivate}=await s.ssrLoadModule('/src/hooks/usePrivateDoc.js');
const {default:api}=await s.ssrLoadModule('/src/api.js');const remote=mockPrivateApi(api);
const {default:P}=await s.ssrLoadModule('/src/pages/WooriFisPrepPage.jsx');
const render=async q=>{if(v)await act(async()=>v.unmount());await act(async()=>{v=R.create(React.createElement(MemoryRouter,{initialEntries:['/w'+q]},React.createElement(P)));});await settle(act);};
const click=async label=>{const b=v.root.findAllByType('button').find(b=>text(b).includes(label));assert.ok(b,label);await act(async()=>b.props.onClick());};
await render('');assert.equal(v.root.findAllByProps({className:'wf-topic'}).length,data.PROJECT_TOPICS.length);assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,0);
assert.ok(text(v.toJSON()).includes('예시 한 줄 소개'));
await click('답변 보기');assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,1);assert.ok(text(v.root.findByProps({className:'prep-answer'})).includes('예시 첫 답변'));await click('답변 모두 숨기기');
await render('?section=essay');assert.equal(v.root.findAllByType('article').length,data.ESSAY_QUESTIONS.length);
await render('?section=cs');assert.equal(v.root.findAllByType('article').length,data.CS_QUESTIONS.length);
// 영역 단추의 CS 개수는 단계별 질문까지 합친 수다
assert.ok(text(v.root.findByProps({'aria-current':'page'})).endsWith(String(data.CS_QUESTIONS.length*3)));
await act(async()=>v.root.findByType('input').props.onChange({target:{value:'열쇠말'}}));assert.equal(v.root.findAllByType('article').length,1);
await act(async()=>v.root.findByType('input').props.onChange({target:{value:''}}));assert.equal(v.root.findAllByProps({className:'wf-depth-step'}).length,data.CS_QUESTIONS.length*2);
await click('Depth 1까지');assert.equal(v.root.findAllByProps({className:'wf-depth-step'}).length,0);
await render('?section=pt');assert.equal(v.root.findAllByType('article').length,data.PT_PLAN.slides.length+data.PT_PLAN.after.length);
await click('대본 보기');assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,1);
// 단계별 질문 문서는 없어도 열린다(본 질문만 보인다). 준비 자료가 없거나 권한이 없으면 알린다
delete remote.docs['prep-plan-depth'];forgetPrivate();await render('?section=cs');
assert.equal(v.root.findAllByType('article').length,data.CS_QUESTIONS.length);assert.equal(v.root.findAllByProps({className:'wf-depth-step'}).length,0);
delete remote.docs['prep-plan'];forgetPrivate();await render('');
assert.equal(v.root.findAllByProps({className:'wf-topic'}).length,0);assert.ok(text(v.toJSON()).includes('서버에 아직 자료가 없어요'));
remote.deny('prep-plan');forgetPrivate();await render('');
assert.ok(text(v.root.findByProps({role:'alert'})).includes('예시 권한 없음 문구'));
console.log('PASS: 4 sections from server documents, depth steps, search, optional, missing and denied states');
}finally{if(v)await act(async()=>v.unmount());await s.close();}

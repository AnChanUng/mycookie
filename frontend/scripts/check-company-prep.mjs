import assert from 'node:assert/strict';
import React from 'react';import R,{act} from 'react-test-renderer';import {MemoryRouter} from 'react-router-dom';import {createServer} from 'vite';
import {FIXTURES,mockPrivateApi,settle} from './private-fixtures.mjs';
// 직무 집중 준비 화면: 서버 문서(지어낸 예시 자료로 흉내)의 직무 질문과 개념 질문을 한 목록으로 그리는지 본다
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};globalThis.window=new EventTarget();
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});let v;
const text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('');
try{
const {default:Page,selectFocus,buildFocus}=await server.ssrLoadModule('/src/pages/DeloitteAiFocusPage.jsx');
const {default:Hub}=await server.ssrLoadModule('/src/pages/CompanyPrepPage.jsx');
const {forgetPrivate}=await server.ssrLoadModule('/src/hooks/usePrivateDoc.js');
const {default:api}=await server.ssrLoadModule('/src/api.js');
const remote=mockPrivateApi(api);
const built=buildFocus(FIXTURES);
const focus=FIXTURES['prep-focus'].FOCUS_QUESTIONS.length;
const concepts=FIXTURES['interview-answers'].CHANUNG_QUESTIONS.filter(q=>q.id==='cu-rag'||q.id.endsWith('-concept')).length;
assert.equal(built.all.length,focus+concepts);assert.equal(built.focusCount,focus);assert.equal(built.conceptCount,concepts);
const total=selectFocus(built.all,'전체','').length;assert.equal(total,focus+concepts);
assert.equal(selectFocus(built.all,'예시 영역 둘','열쇠말').length,1);
assert.deepEqual(built.all.find(q=>q.id==='cu-rag').cores,['예시 핵심어'],'개념 질문에는 서버에서 받은 핵심어가 붙는다');
const mount=async()=>{await act(async()=>{v=R.create(React.createElement(MemoryRouter,null,React.createElement(Page)));});await settle(act);};
await mount();
assert.equal(v.root.findAllByType('article').length,total);assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,0);
await act(async()=>v.root.findAllByProps({className:'prep-answer-toggle'})[0].props.onClick());
assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,1);
assert.ok(text(v.root.findByProps({className:'prep-answer'})).includes('예시 직무 답변 하나'));
await act(async()=>v.root.findByType('input').props.onChange({target:{value:'no-such-question-xyz'}}));assert.equal(v.root.findAllByType('article').length,0);
// 핵심어 문서는 없어도 열고, 질문 문서가 없거나 권한이 없으면 알린다
await act(async()=>v.unmount());delete remote.docs['answer-cores'];forgetPrivate();await mount();
assert.equal(v.root.findAllByType('article').length,total);
await act(async()=>v.unmount());delete remote.docs['prep-focus'];forgetPrivate();await mount();
assert.equal(v.root.findAllByType('article').length,0);assert.ok(text(v.toJSON()).includes('서버에 아직 자료가 없어요'));
await act(async()=>v.unmount());remote.deny('prep-focus');forgetPrivate();await mount();
assert.ok(text(v.root.findByProps({role:'alert'})).includes('예시 권한 없음 문구'));
await act(async()=>v.unmount());await act(async()=>{v=R.create(React.createElement(MemoryRouter,null,React.createElement(Hub)));});
assert.ok(v.root.findAllByType('a').some(a=>a.props.href==='/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9'));
console.log('PASS: company link, server documents (ready, optional, missing, denied), answers hidden, toggle, search');
}finally{if(v)await act(async()=>v.unmount());await server.close();}

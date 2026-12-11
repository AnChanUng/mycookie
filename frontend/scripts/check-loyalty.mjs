import assert from 'node:assert/strict';import React from 'react';import R,{act} from 'react-test-renderer';import {MemoryRouter} from 'react-router-dom';import {createServer} from 'vite';
import {FIXTURES,mockPrivateApi,settle} from './private-fixtures.mjs';
// 기업 집중 준비 화면: 서버 문서(지어낸 예시 자료로 흉내)의 카드를 그리고, 설명 가리기, 핵심어 가리기, 영역 고르기가 동작하는지 본다
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};globalThis.window=new EventTarget();
const s=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});let v;const text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('');
try{const {default:P}=await s.ssrLoadModule('/src/pages/DeloitteLoyaltyPage.jsx');
const {forgetPrivate}=await s.ssrLoadModule('/src/hooks/usePrivateDoc.js');
const {default:api}=await s.ssrLoadModule('/src/api.js');const remote=mockPrivateApi(api);
const {LOYALTY_CARDS:cards,REVIEW_CARDS:reviews}=FIXTURES['prep-company'];
const mount=async()=>{await act(async()=>{v=R.create(React.createElement(MemoryRouter,null,React.createElement(P)));});await settle(act);};
await mount();assert.equal(v.root.findAllByType('article').length,cards.length+reviews.length);assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,0);
async function click(label){const b=v.root.findAllByType('button').find(b=>text(b)===label);assert.ok(b,label);await act(async()=>b.props.onClick());}
await click('설명·말하기 예시 보기');assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,1);assert.ok(text(v.root.findByProps({className:'prep-answer'})).includes('예시 설명 하나'));
await click('설명 모두 숨기기');await click('핵심어 가리고 복습');assert.equal(v.root.findAllByProps({className:'prep-core'}).length,1);await click('핵심어 보이기');
await click('예시 영역 둘');assert.equal(v.root.findAllByType('article').length,cards.filter(c=>c.category==='예시 영역 둘').length+reviews.length);
await act(async()=>v.unmount());delete remote.docs['prep-company'];forgetPrivate();await mount();
assert.equal(v.root.findAllByType('article').length,0);assert.ok(text(v.toJSON()).includes('서버에 아직 자료가 없어요'));
await act(async()=>v.unmount());remote.deny('prep-company');forgetPrivate();await mount();
assert.ok(text(v.root.findByProps({role:'alert'})).includes('예시 권한 없음 문구'));
console.log('PASS: server cards and review cards, hidden answers, recall toggle, category filter, missing and denied states');
}finally{if(v)await act(async()=>v.unmount());await s.close();}

import assert from 'node:assert/strict';import React from 'react';import R,{act} from 'react-test-renderer';import {MemoryRouter} from 'react-router-dom';import {createServer} from 'vite';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;const s=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});let v;const text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('');
try{
const data=await s.ssrLoadModule('/src/data/woorifisInterview.js');
const all=JSON.stringify([data.PROJECT_TOPICS,data.ESSAY_QUESTIONS,data.CS_QUESTIONS,data.PT_PLAN,data.WOORIFIS_META]);
assert.ok(!all.includes('·'),'가운뎃점 없이');
assert.equal(data.PROJECT_TOPICS.length,8);assert.ok(data.ESSAY_QUESTIONS.length>=10);assert.ok(data.CS_QUESTIONS.length>=40);
assert.equal(data.PT_PLAN.slides.reduce((n,x)=>n+x.seconds,0),300,'PT는 5분');
const {CS_DEPTH}=await s.ssrLoadModule('/src/data/woorifisCsDepth.js');assert.ok(!JSON.stringify(CS_DEPTH).includes('·'));
for(const q of data.CS_QUESTIONS)assert.equal(CS_DEPTH[q.id]?.length,2,'CS depth 2, 3: '+q.id);
assert.ok(data.PROJECT_TOPICS.every(t=>t.questions.every(x=>[1,2,3].includes(x.d))),'경력 질문 depth');
const {default:P}=await s.ssrLoadModule('/src/pages/WooriFisPrepPage.jsx');
const render=async q=>{if(v)await act(async()=>v.unmount());await act(async()=>{v=R.create(React.createElement(MemoryRouter,{initialEntries:['/w'+q]},React.createElement(P)));});};
const click=async label=>{const b=v.root.findAllByType('button').find(b=>text(b).includes(label));assert.ok(b,label);await act(async()=>b.props.onClick());};
await render('');assert.equal(v.root.findAllByProps({className:'wf-topic'}).length,8);assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,0);
await click('답변 보기');assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,1);await click('답변 모두 숨기기');
await render('?section=essay');assert.equal(v.root.findAllByType('article').length,data.ESSAY_QUESTIONS.length);
await render('?section=cs');assert.equal(v.root.findAllByType('article').length,data.CS_QUESTIONS.length);
await act(async()=>v.root.findByType('input').props.onChange({target:{value:'세마포어'}}));assert.ok(v.root.findAllByType('article').length>=1);
await act(async()=>v.root.findByType('input').props.onChange({target:{value:''}}));assert.equal(v.root.findAllByProps({className:'wf-depth-step'}).length,data.CS_QUESTIONS.length*2);
await click('Depth 1까지');assert.equal(v.root.findAllByProps({className:'wf-depth-step'}).length,0);
await render('?section=pt');assert.equal(v.root.findAllByType('article').length,data.PT_PLAN.slides.length+data.PT_PLAN.after.length);
await click('대본 보기');assert.equal(v.root.findAllByProps({className:'prep-answer'}).length,1);
console.log('PASS: 4 sections, '+JSON.stringify(data.WOORIFIS_COUNTS));
}finally{if(v)await act(async()=>v.unmount());await s.close();}

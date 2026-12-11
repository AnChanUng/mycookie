import assert from 'node:assert/strict';
import React from 'react';
import Renderer,{act} from 'react-test-renderer';
import {MemoryRouter,Routes,Route,useLocation,useNavigate} from 'react-router-dom';
import {createServer} from 'vite';
import {readFile} from 'node:fs/promises';
import {FIXTURES,mockPrivateApi,settle} from './private-fixtures.mjs';
// 경험 정리 화면: 서버 문서(지어낸 예시 자료로 흉내)를 받아 그리고, 분류, 조직, 검색으로 걸러 보는지 확인한다
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};globalThis.window=new EventTarget();
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
let view,loc,nav;
const text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('');
try{
 const {default:Page,filterExperiences}=await server.ssrLoadModule('/src/pages/ExperiencePage.jsx');
 const {forgetPrivate}=await server.ssrLoadModule('/src/hooks/usePrivateDoc.js');
 const {default:api}=await server.ssrLoadModule('/src/api.js');const remote=mockPrivateApi(api);
 const {EXPERIENCES:all}=FIXTURES.experiences;const N=all.length;
 assert.ok(filterExperiences(all,'전체','예시 꼬리표나','전체').some(e=>e.id==='sample-b'));
 assert.equal(filterExperiences(all,'예시 분류 하나','','예시 조직 가').length,1);
 assert.equal(filterExperiences(all,'예시 분류 둘','꼬리표나','전체').length,0);
 // 서버에 자료가 없거나 권한이 없으면 알리고, 자료를 받으면 그린다
 const open=async()=>{await act(async()=>{view=Renderer.create(React.createElement(MemoryRouter,null,React.createElement(Page)));});await settle(act);};
 delete remote.docs.experiences;await open();
 assert.equal(view.root.findAllByType('article').length,0);assert.ok(text(view.toJSON()).includes('서버에 아직 자료가 없어요'));
 await act(async()=>view.unmount());remote.deny('experiences');await open();
 assert.ok(text(view.root.findByProps({role:'alert'})).includes('예시 권한 없음 문구'));
 await act(async()=>view.unmount());remote.allow('experiences');remote.docs.experiences=FIXTURES.experiences;forgetPrivate();await open();
 assert.equal(view.root.findAllByType('article').length,N);
 const click=async label=>{const b=view.root.findAllByType('button').find(b=>text(b)===label);assert.ok(b,label);await act(async()=>b.props.onClick());};
 assert.equal(view.root.findAllByProps({className:'experience-detail'}).length,0);
 await click('모두 펼치기');assert.equal(view.root.findAllByProps({className:'experience-detail'}).length,N);
 await click('모두 접기');assert.equal(view.root.findAllByProps({className:'experience-detail'}).length,0);
 await act(async()=>view.root.findByType('input').props.onChange({target:{value:'꼬리표나'}}));
 assert.equal(view.root.findAllByType('article').length,1);
 await act(async()=>view.root.findByType('input').props.onChange({target:{value:'no-match-xyz'}}));
 assert.equal(view.root.findAllByType('article').length,0);
 await click('필터 초기화');assert.equal(view.root.findAllByType('article').length,N);
 const category=view.root.findAllByType('button').find(b=>text(b)==='예시 분류 둘1');
 await act(async()=>category.props.onClick());assert.equal(view.root.findAllByType('article').length,1);
 const title=view.root.findByType('h3').findByType('button');
 await act(async()=>title.props.onClick());assert.equal(view.root.findAllByProps({className:'experience-detail'}).length,1);
 await act(async()=>view.unmount());
 const {default:Entry}=await server.ssrLoadModule('/src/components/PracticeEntry.jsx');
 function Probe(){loc=useLocation();nav=useNavigate();return null;}
 await act(async()=>{view=Renderer.create(React.createElement(MemoryRouter,{initialEntries:['/previous','/chanung/experience?x=1#batch'],initialIndex:1},React.createElement(Probe),React.createElement(Routes,null,React.createElement(Route,{path:'/chanung/experience',element:React.createElement(Entry,{suffix:'/experience'})}),React.createElement(Route,{path:'*',element:React.createElement(Page)}))));});await settle(act);
 assert.equal(loc.pathname,'/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/experience');
 assert.equal(loc.search,'?x=1');assert.equal(loc.hash,'#batch');
 await act(async()=>nav(-1));assert.equal(loc.pathname,'/previous');
 const app=await readFile('src/App.jsx','utf8');assert.ok(app.includes('path="chanung/experience"'));assert.ok(app.includes('ExperiencePage'));
 console.log('PASS: server experiences (missing, denied, ready), category/company/search filters, empty reset, expand/collapse, opaque route and back navigation');
}finally{if(view)await act(async()=>view.unmount());await server.close();}

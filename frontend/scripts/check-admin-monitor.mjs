import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {MemoryRouter} from 'react-router-dom';
import {createServer} from 'vite';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.localStorage={getItem:()=>null};
globalThis.sessionStorage={getItem:()=>null};
globalThis.window=new EventTarget();
const server=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
const text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('');
let view;
try {
 const {default:api}=await server.ssrLoadModule('/src/api.ts');
 const {default:Admin}=await server.ssrLoadModule('/src/pages/AdminPage.tsx');
 let denied=false;
 api.defaults.adapter=async config=>{
   if(config.url==='/admin/usage'&&denied) throw {response:{status:401}};
   const summary={views:20,visitors:10,exams:4};
   const data=config.url==='/admin/usage'?{days:config.params.days,range:summary,today:summary,week:summary,all:{...summary,views:12345},newToday:2,active:1,studying:1,daily:[],hours:Array(24).fill(0),devices:[],pages:[],clicks:[],solves:[],scores:[],exams:[],visitors:[],referrers:[],recent:[],server:{events:20}}
    :config.url==='/public/metrics'?{registeredAccounts:12,asOf:'2026-11-27T00:00:00Z'}
    :config.url==='/admin/reports'?{open:2,last7d:2,total:2,items:[],top:[]}:null;
   return {data,status:200,statusText:'OK',headers:{},config};
 };
 const mount=async()=>act(async()=>{view=TestRenderer.create(React.createElement(MemoryRouter,null,React.createElement(Admin,{viaLogin:true})));});
 await mount();
 assert.equal(view.root.findAllByProps({'aria-label':'모니터링 메뉴'}).length,1);
 // 첫 탭은 대시보드: 방문자 수 카드 네 장(오늘, 7일, 30일, 누적)과 그래프가 한 화면에 있다
 const dash=view.root.findByProps({'aria-label':'대시보드'});
 for(const label of ['오늘 방문자','최근 7일 방문자','최근 30일 방문자','누적 방문자','지금 공부 중','일별 방문자','많이 본 페이지','유입 경로']) assert.ok(text(dash).includes(label),label);
 assert.equal(dash.findAll(n=>n.type==='article'&&n.props.className==='ad-kpi').length,4);
 assert.ok(text(dash).includes('처리 안 된 제보')&&text(dash).includes('2건'));
 const button0=label=>view.root.findAll(n=>n.type==='button'&&text(n)===label)[0];
 await act(()=>button0('조회').props.onClick());
 assert.ok(text(dash).includes('일별 조회'));
 await act(()=>button0('이용 분석').props.onClick());
 assert.ok(text(view.toJSON()).includes('많이 클릭한 기능'));
 const totalViews=()=>text(view.root.findByProps({className:'admin-total-views'}));
 assert.ok(totalViews().includes('전체 조회수 12,345회'));
 const button=label=>view.root.findAll(n=>n.type==='button'&&text(n)===label)[0];
 // 스테이징 바로가기는 서버 정보를 못 받아도 보인다
 assert.ok(view.root.findByProps({'aria-label':'바로가기'}).findAllByType('a').some(a=>a.props.href==='https://staging.mycookie.dev'));
 // 모든 탭이 대시보드 카드를 쓰고, 예전 숫자 칸은 남지 않는다
 for(const name of ['개요','풀이','방문자']){await act(()=>button(name).props.onClick());assert.ok(view.root.findAll(n=>n.type==='article'&&String(n.props.className).includes('ad-card')).length,name);assert.equal(view.root.findAllByProps({className:'exam-stats'}).length,0,name);}
 await act(()=>button('개요').props.onClick());
 assert.ok(text(view.toJSON()).includes('일별 추이'));
 await act(()=>button('방문자').props.onClick());
 assert.ok(view.root.findByProps({'aria-label':'모니터링 메뉴'}));
 await act(()=>button('이용 분석').props.onClick());
 await act(()=>button('최근 7일').props.onClick());
 assert.ok(text(view.toJSON()).includes('최근 7일, 반복 조회 포함'));
 assert.ok(button('최근 7일').props['aria-pressed']);
 assert.ok(totalViews().includes('전체 조회수 12,345회'));
 assert.equal(view.root.findAllByProps({className:'admin-public-metrics'}).length,1);
 await act(()=>view.unmount());view=null;
 denied=true;await mount();
 assert.ok(text(view.toJSON()).includes('관리자 권한이 없거나'));
 assert.ok(text(view.toJSON()).includes('자료를 갱신하지 못했습니다.'));
 assert.ok(!text(view.toJSON()).includes('자료를 불러오는 중입니다.'));
 assert.equal(view.root.findAllByProps({'aria-label':'이용 분석'}).length,0);
 assert.equal(view.root.findAllByProps({className:'admin-total-views'}).length,0);
 console.log('PASS: 관리자 전체 셸·메뉴·탭·기간 선택·접힌 공개 지표·권한 오류');
} finally {if(view)await act(()=>view.unmount());await server.close();}

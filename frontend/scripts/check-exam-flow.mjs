import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';
import { BANKS } from '../src/data/examQuestions.ts';

// In-memory test doubles only: no browser, user storage, or live backend is accessed.
const memory = () => { const values=new Map(); return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),clear:()=>values.clear(),key:i=>[...values.keys()][i],get length(){return values.size;}}; };
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.localStorage=memory();
globalThis.sessionStorage=memory();
globalThis.window=Object.assign(new EventTarget(),{location:{search:'?resume=1',pathname:'/exam/pearl',host:'test.invalid'},scrollTo:()=>{},matchMedia:()=>({matches:false})});
globalThis.document=Object.assign(new EventTarget(),{referrer:''});
globalThis.confirm=()=>true;
globalThis.alert=()=>{};
const originalError=console.error;
const errors=[];
console.error=(...args)=>{if(String(args[0]).startsWith('react-test-renderer is deprecated'))return;errors.push(args.join(' '));originalError(...args);};
const server=await createServer({server:{middlewareMode:true},appType:'custom'});
let view;
const text=node=>typeof node==='string'?node:(node?.children||[]).map(text).join('');
const button=label=>view.root.findAllByType('button').find(b=>text(b)===label);
const click=async b=>{assert.ok(b,'button missing');assert.ok(!b.props.disabled,'button disabled');await act(()=>b.props.onClick());};
const stored=()=>JSON.parse(localStorage.getItem('exam-progress:pearl'));
try {
 const {default:api}=await server.ssrLoadModule('/src/api.ts');
 const requests=[];
 api.defaults.adapter=async config=>{requests.push(config.url);return {data:{},status:200,statusText:'OK',headers:{},config};};
 const {CompanyExam}=await server.ssrLoadModule('/src/pages/exam/CompanyExam.tsx');
 const {default:ReviewCard}=await server.ssrLoadModule('/src/pages/exam/ReviewCard.tsx');
 const {MemoryRouter}=await import('react-router-dom');
 const bank=BANKS.find(b=>b.key==='pearl');
 const mount=async()=>{await act(()=>{view=TestRenderer.create(React.createElement(MemoryRouter,null,React.createElement(CompanyExam,{company:bank})));});};
 const seed=(mode,ids)=>localStorage.setItem('exam-resume:pearl',JSON.stringify({mode,sec:'net',ids,idx:0,answers:{},revealed:{},texts:{},peeked:{},elapsed:0}));
 seed('practice',bank.questions.map(q=>q.id));await mount();
 // Bookmark state persists without being treated as an answered question.
 await click(view.root.findAllByType('button').find(b=>b.props.title==='북마크 (나중에 다시 보기)'));
 assert.equal(stored().marks.pa01.on,true);assert.deepEqual(stored().stats,{});
 for(let i=0;i<50;i++) {
  const q=bank.questions[i];assert.ok(text(view.toJSON()).includes(q.q));
  const correct=i%2===0;
  if(q.kind) {
   await act(()=>view.root.findByType('textarea').props.onChange({target:{value:'테스트 답안 '+i}}));
   await click(button('답안 확인'));
   assert.ok(text(view.toJSON()).includes(q.ans));
   for(const point of q.pts)assert.ok(text(view.toJSON()).includes(point));
   await click(button(correct?'맞았어요':'틀렸어요'));
  } else {
   const opts=view.root.findAllByType('button').filter(b=>(b.props.className||'').split(' ').includes('exam-opt'));
   await click(opts[correct?q.a:(q.a+1)%5]);
   assert.ok(text(view.toJSON()).includes(q.explanation));
   assert.ok(view.root.findAllByType('button').filter(b=>(b.props.className||'').split(' ').includes('exam-opt')).every(b=>b.props.disabled));
  }
  assert.ok(text(view.toJSON()).includes(q.e));
  assert.equal(stored().stats[q.id].last,correct?'r':'w');
  assert.equal(stored().stats[q.id].c+stored().stats[q.id].w,1);
  if(i===5){ // saved answers and explanation must survive unmount/remount
   await act(()=>view.unmount());await mount();
   assert.ok(text(view.toJSON()).includes(q.explanation));
   assert.equal(JSON.parse(localStorage.getItem('exam-resume:pearl')).idx,5);
  }
  await click(button(i===49?'결과 보기':'다음'));
 }
 assert.equal(stored().history.at(-1).score,25);assert.equal(stored().history.at(-1).total,50);
 assert.equal(localStorage.getItem('exam-resume:pearl'),null);
 assert.ok(text(view.toJSON()).includes('채점 결과'));
 assert.ok(button('틀린 25문제 바로 다시 풀기'));
 await click(button('틀린 25문제 바로 다시 풀기'));
 assert.equal(JSON.parse(localStorage.getItem('exam-resume:pearl')).ids.length,25);
 await act(()=>view.unmount());
 // Exam mode must defer recording until submission, including self-graded essays.
 localStorage.clear();seed('exam',['pa01','pa41']);await mount();
 await click(button('1GET, PUT, DELETE'));assert.equal(stored(),null);
 await click(button('다음'));await click(button('답안 확인'));await click(button('맞았어요'));
 assert.equal(stored(),null);await click(button('제출하고 채점'));
 assert.equal(stored().history[0].score,2);assert.equal(stored().stats.pa41.c,1);
 await act(()=>view.unmount());
 // Old time limits no longer submit exams. Only manual submission records results.
 localStorage.clear();seed('exam',['pa01','pa41']);
 await act(()=>{view=TestRenderer.create(React.createElement(MemoryRouter,null,React.createElement(CompanyExam,{company:{...bank,minutes:0}})));});
 await act(async()=>{await new Promise(resolve=>setTimeout(resolve,1100));});
 assert.equal(stored(),null,'No automatic submission at the former deadline');
 assert.ok(!view.root.findAllByType('span').some(n=>(n.props.className||'').split(' ').includes('timer')));
 assert.equal(JSON.parse(localStorage.getItem('exam-resume:pearl')).elapsed,undefined,'Elapsed time is no longer measured');
 await click(button('다음'));
 await click(button('제출하고 채점'));
 assert.equal(stored().history[0].score,0);assert.equal(stored().history[0].total,2);
 assert.equal(stored().stats.pa41.last,'w');assert.equal(localStorage.getItem('exam-resume:pearl'),null);
 await act(()=>view.unmount());
 // 중간에 그만둬도 출제한 문제 수로 나눈다. 답하지 않은 문제는 오답으로 쌓지 않는다
 localStorage.clear();seed('exam',bank.questions.map(q=>q.id));await mount();
 await click(button('1GET, PUT, DELETE'));await click(button('그만두기'));
 assert.equal(stored().history[0].score,1);assert.equal(stored().history[0].total,50);assert.equal(stored().history[0].asked,true);
 assert.deepEqual(Object.keys(stored().stats),['pa01']);
 assert.ok(text(view.toJSON()).includes('1/ 50문제 (2%)'));
 await act(()=>view.unmount());
 // 풀던 답안이 있으면 바로가기로 덮어쓰지 않고 먼저 묻는다
 const resumed=()=>JSON.parse(localStorage.getItem('exam-resume:pearl'));
 const visit=search=>{window.location.search=search;window.history={state:null,replaceState:(_s,_t,url)=>{window.location.search=url.includes('?')?url.slice(url.indexOf('?')):'';}};};
 localStorage.clear();seed('exam',bank.questions.map(q=>q.id));visit('?resume=1');await mount();
 await click(button('1GET, PUT, DELETE'));
 assert.ok(view.root.findAllByProps({role:'status'}).some(n=>text(n)==='정답'),'채점 결과를 화면 낭독기에 알린다');
 await act(()=>view.unmount());
 const area=bank.questions[0].sec;
 for(const link of ['?start=exam','?sec='+area,'?q=pa02']){
  visit(link);await mount();
  assert.ok(text(view.toJSON()).includes('풀던 문제가 있어요'),link);
  assert.deepEqual(Object.keys(resumed().answers),['pa01'],link+' keeps the saved answers');
  assert.equal(window.location.search,'','바로가기 값은 한 번만 쓴다');
  await act(()=>view.unmount());
 }
 visit('?sec='+area);await mount();await click(button('이어서 풀기 1 / 50'));
 assert.ok(text(view.toJSON()).includes('답변 1'));assert.equal(resumed().mode,'exam');
 await act(()=>view.unmount());
 // 문제집 첫 화면에서 새로 시작할 때도 묻고, 취소하면 그대로 둔다
 visit('');await mount();globalThis.confirm=()=>false;await click(button('모의고사 시작하기'));
 assert.deepEqual(Object.keys(resumed().answers),['pa01']);globalThis.confirm=()=>true;
 await act(()=>view.unmount());
 // 새로 시작을 고르면 그 영역을 열고, 새로고침해도 풀던 답이 남는다
 visit('?sec='+area);await mount();await click(button('지우고 새로 시작'));
 assert.equal(resumed().mode,'practice');assert.deepEqual(resumed().answers,{});
 await click(button('1GET, PUT, DELETE'));await act(()=>view.unmount());await mount();
 assert.equal(Object.keys(resumed().answers).length,1);assert.ok(button('이어서 풀기 1 / '+resumed().ids.length+'→'));
 // 다른 계정으로 바뀐 뒤에는 앞 계정의 답안을 적지 않는다
 await act(()=>view.unmount());localStorage.setItem('sync:records-owner','user:1');visit('?resume=1');await mount();
 localStorage.setItem('sync:records-owner','user:2');localStorage.removeItem('exam-resume:pearl');
 await act(()=>view.unmount());assert.equal(resumed(),null);
 // 두 탭에서 같은 문제집을 풀어도 서로의 기록을 지우지 않는다
 const {useExamProgress,recordAnswer:record}=await server.ssrLoadModule('/src/hooks/useExamProgress.ts');
 localStorage.clear();const tabs=[];
 const Tab=({i})=>{tabs[i]=useExamProgress('pearl');return null;};
 await act(()=>{view=TestRenderer.create(React.createElement(React.Fragment,null,React.createElement(Tab,{i:0}),React.createElement(Tab,{i:1})));});
 await act(()=>tabs[0].save(prev=>({...prev,stats:record(prev.stats,'pa01',true)})));
 await act(()=>tabs[1].save(prev=>({...prev,stats:record(prev.stats,'pa02',false)})));
 assert.deepEqual(Object.keys(stored().stats).sort(),['pa01','pa02']);
 await act(()=>window.dispatchEvent(Object.assign(new Event('storage'),{key:'exam-progress:pearl'})));
 assert.deepEqual(Object.keys(tabs[0].data.stats).sort(),['pa01','pa02'],'다른 탭의 풀이가 화면에도 합쳐진다');
 await act(()=>view.unmount());
 // 첫 화면은 틀린 문제가 있을 때만 문제 데이터를 불러온다
 const {hasOpenWrong}=await server.ssrLoadModule('/src/bankRecords.ts');
 assert.equal(hasOpenWrong(),true);
 await act(()=>{localStorage.setItem('exam-progress:pearl',JSON.stringify({stats:record({},'pa01',true)}));});assert.equal(hasOpenWrong(),false);
 localStorage.clear();assert.equal(hasOpenWrong(),false);
 // 예전에 1 / 1로 저장된 기록도 시험의 문제 수로 보여 준다
 const {examSize,scorePct}=await server.ssrLoadModule('/src/bankRecords.ts');
 const ibk=BANKS.find(b=>b.key==='ibkit'),old={mode:'set',sec:ibk.sets[0].key,score:1,total:1};
 assert.equal(scorePct(old,examSize(ibk,old)),Math.round(100/ibk.questions.filter(q=>q.set===old.sec).length));
 // 문제가 추가돼도 끝까지 푼 점수는 내려가지 않는다. 표시가 없는 예전 기록은 추가되기 전의 문제 수로 본다
 assert.equal(scorePct({score:50,total:50,asked:true},80),100);
 const ai=BANKS.find(b=>b.key==='ai');assert.ok(ai.questions.length>97);
 assert.equal(scorePct({score:97,total:97},examSize(ai,{mode:'exam',score:97,total:97})),100);
 assert.equal(examSize(ai,{mode:'exam',score:1,total:1}),ai.questions.length);
 // 정답률은 문제마다 처음 푼 결과로 한 번만 센다. 2문제 중 1문제를 맞힌 뒤 어느 문제를 다시 풀어도 50%다
 const {recordAnswer}=await server.ssrLoadModule('/src/hooks/useExamProgress.ts');
 const {collectLearning}=await server.ssrLoadModule('/src/learningStats.ts');
 const rateOf=stats=>{localStorage.clear();localStorage.setItem('exam-progress:pearl',JSON.stringify({stats}));return collectLearning(null).rate;};
 const two=recordAnswer(recordAnswer({},'pa01',true),'pa02',false);
 assert.equal(rateOf(two),50);
 for(const id of ['pa01','pa02'])for(const ok of [true,false])assert.equal(rateOf(recordAnswer(two,id,ok)),50);
 assert.equal(rateOf({pa01:{c:2,w:0,last:'r',at:1},pa02:{c:0,w:1,last:'w',at:1}}),50,'예전 기록도 문제 수로 센다');
 // 서비스기업 분류는 기업별 목록에서 숨겼으므로 /exam으로 돌려보낸다(문제집은 /exam/pearl로 바로 열 수 있다).
 const {default:ExamList}=await server.ssrLoadModule('/src/pages/ExamListPage.tsx');
 const {Routes,Route}=await import('react-router-dom');
 await act(()=>{view=TestRenderer.create(React.createElement(MemoryRouter,{initialEntries:['/exam/category/tech']},React.createElement(Routes,null,React.createElement(Route,{path:'/exam/category/:category',element:React.createElement(ExamList)}),React.createElement(Route,{path:'/exam',element:'exam-home'}))));});
 assert.equal(text(view.toJSON()),'exam-home');
 await act(()=>view.unmount());
 // Review states: right, wrong, unanswered for all 50 questions.
 for(const q of bank.questions) for(const a of [undefined,q.kind?'r':q.a,q.kind?'w':(q.a+1)%5]) {
  await act(()=>{view=TestRenderer.create(React.createElement(ReviewCard,{q,a,sections:bank.sections}));});
  assert.ok(text(view.toJSON()).includes(q.e));
  assert.ok(!view.root.findAllByType('a').some(a=>String(a.props.href).startsWith('/question/')));
  await act(()=>view.unmount());
 }
 const {default:Similar}=await server.ssrLoadModule('/src/components/SimilarQuestion.tsx');
 const q=bank.questions.find(q=>q.id==='pa19');
 await act(()=>{view=TestRenderer.create(React.createElement(Similar,{q}));});
 await click(view.root.findByType('button'));
 let opts=view.root.findAllByType('button').filter(b=>(b.props.className||'').includes('exam-opt'));
 assert.ok(opts.length>=4);await click(opts[0]);
 // 해설은 항상 보이고, 상세 해설은 있는 문제만 붙는다(상세 해설이 없는 문제은행도 있다)
 const similarEx=view.root.findByProps({className:'exam-similar-ex'});
 assert.ok(text(similarEx).trim().length>10,'similar question shows its explanation');
 if(button('하나 더')) {await click(button('하나 더'));opts=view.root.findAllByType('button').filter(b=>(b.props.className||'').includes('exam-opt'));assert.ok(opts.every(b=>!b.props.disabled));}
 await act(()=>view.unmount());view=null;
 assert.ok(requests.every(url=>url==='/track'),'Unexpected backend API invocation');
 assert.deepEqual(errors,[],'React errors');
 console.log('Interaction tests passed: 50 answers, resume, result/25 wrong retry, deferred exam scoring, timeout/unanswered, bookmarks, hidden service category redirect, 150 review states, similar-question retry. Live network disabled.');
} finally {
 if(view)await act(()=>view.unmount());
 await server.close();console.error=originalError;
}

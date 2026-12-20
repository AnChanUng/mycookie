import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v))};};
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.localStorage=memory();globalThis.sessionStorage=memory();
globalThis.window=Object.assign(new EventTarget(),{location:{host:'test.invalid'}});
globalThis.document=Object.assign(new EventTarget(),{hidden:false,referrer:''});
const RealDate=Date;
let now=RealDate.parse('2026-11-23T14:59:59Z');
globalThis.Date=class extends RealDate {constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}};
class Stream {
 static instances=[];
 constructor(url){this.url=url;this.listeners={};Stream.instances.push(this);}
 addEventListener(name,callback){this.listeners[name]=callback;}
 emit(data){this.listeners.messages({data:JSON.stringify(data)});}
 close(){this.closed=true;}
}
globalThis.EventSource=Stream;
const originalError=console.error,errors=[];
console.error=(...a)=>{if(!String(a[0]).startsWith('react-test-renderer is deprecated'))errors.push(a.join(' '));};
const server=await createServer({server:{middlewareMode:true},appType:'custom'});
let view;
const text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('');
const originalTimeout=setTimeout;
let midnight;
try {
 const {default:api}=await server.ssrLoadModule('/src/api.ts');
 let deferred;let duelRequest;
 const posts=[];
 const presenceRequests=[];
 let roles=[];let deleteFails=false;const deletes=[];
 api.defaults.adapter=async config=>{
  if(config.url==='/auth/me')return {data:{nickname:'계정',roles},status:200,statusText:'OK',headers:{},config};
  if(config.method==='delete'&&config.url.startsWith('/lounge/messages/')){
   deletes.push({url:config.url,authorization:config.headers.Authorization});
   if(deleteFails)throw Object.assign(new Error('forbidden'),{config,response:{status:403,data:{code:'ROLE_REQUIRED',error:'이 페이지를 볼 권한이 없어요.'}}});
   return {data:{id:Number(config.url.split('/').pop()),nickname:'상대',text:'',deleted:true,reactions:{},at:new Date().toISOString(),visitor:'other000'},status:200,statusText:'OK',headers:{},config};
  }
  if(config.url==='/duels'){duelRequest=JSON.parse(config.data);return {data:{code:'ABC234'},status:200,statusText:'OK',headers:{},config};}
  if(config.url==='/lounge/presence') { presenceRequests.push(config.method); return {data:{self:'self',participants:[{id:'self',nickname:'나'},{id:'other',nickname:'상대'}]},status:200,statusText:'OK',headers:{},config}; }
  if(config.method==='post') {posts.push(JSON.parse(config.data));return new Promise((resolve,reject)=>{deferred={resolve:data=>resolve({data,status:200,statusText:'OK',headers:{},config}),reject};});}
  return {data:{messages:[],epoch:1,online:2},status:200,statusText:'OK',headers:{},config};
 };
 const {default:Chat}=await server.ssrLoadModule('/src/components/LoungeChat.tsx');
 globalThis.setTimeout=(fn,delay,...args)=>{const id=originalTimeout(fn,delay,...args);if(delay===1000)midnight={fn,id};return id;};
 const props={open:true,online:2,onOnline(){},onUnread(){},onClose(){}};
 await act(()=>{view=TestRenderer.create(React.createElement(MemoryRouter,null,React.createElement(Chat,{...props,open:false})));});
 assert.ok(presenceRequests.includes('post'),'closed chat registers site presence');
 await act(()=>view.update(React.createElement(MemoryRouter,null,React.createElement(Chat,props))));
 await act(()=>view.update(React.createElement(MemoryRouter,null,React.createElement(Chat,{...props,open:false}))));
 assert.ok(!presenceRequests.includes('delete'),'closing chat retains site presence');
 await act(()=>view.update(React.createElement(MemoryRouter,null,React.createElement(Chat,props))));
 const stream=Stream.instances.at(-1);assert.ok(stream.url.endsWith('/lounge/stream'));
 const input=()=>view.root.findByProps({'aria-label':'메시지'});
 const send=async value=>{await act(()=>input().props.onChange({target:{value}}));await act(()=>view.root.findByProps({className:'lounge-form'}).props.onSubmit({preventDefault(){}}));};
 await send('즉시 보이기');
 assert.ok(text(view.toJSON()).includes('전송 중…'));assert.ok(text(view.toJSON()).includes('즉시 보이기'));assert.equal(input().props.value,'');
 const posted=posts[0];
 await act(()=>deferred.reject(new Error('network')));
 assert.ok(text(view.toJSON()).includes('전송 실패'));
 await act(()=>{view.root.findAllByType('button').find(b=>text(b)==='재시도').props.onClick();});
 assert.equal(posts[1].clientId,posted.clientId,'retry uses the same idempotency key');
 await act(()=>input().props.onChange({target:{value:'작성 중인 다음 글'}}));
 const confirmed={id:1,clientId:posted.clientId,nickname:posted.nickname,visitor:posted.visitorId.slice(0,8),text:posted.text,at:new Date().toISOString()};
 await act(()=>stream.emit({messages:[confirmed],epoch:1,online:2}));
 assert.equal(view.root.findAllByProps({className:'lounge-bubble'}).length,1,'stream echo replaces optimistic bubble');
 await act(()=>deferred.resolve(confirmed));
 assert.equal(view.root.findAllByProps({className:'lounge-bubble'}).length,1,'HTTP confirmation is deduplicated');
 assert.equal(input().props.value,'작성 중인 다음 글');
 // A stream-confirmed send stays successful even if its HTTP response is lost.
 await send('응답만 유실');
 const second={...confirmed,id:2,clientId:posts.at(-1).clientId,text:'응답만 유실'};
 await act(()=>stream.emit({messages:[confirmed,second],epoch:1,online:2}));
 await act(()=>deferred.reject(new Error('response lost')));
 assert.equal(view.root.findAllByProps({role:'alert'}).length,0);
 // Server-pushed deletion applies immediately.
 await act(()=>stream.emit({messages:[],epoch:2,online:2}));
 assert.equal(view.root.findAllByProps({className:'lounge-bubble'}).length,0);
 await act(()=>stream.emit({messages:[confirmed],epoch:3,online:2}));
 assert.ok(!midnight,'no midnight clearing timer: history stays after the day changes');
 assert.equal(view.root.findAllByProps({className:'lounge-bubble'}).length,1,'conversation history keeps showing');
 // 기록 시작일(2026-11-22) 이전 글은 목록에 올리지 않는다
 await act(()=>stream.emit({messages:[{...confirmed,id:90,text:'기록 시작 전',at:'2026-11-21T14:59:59.000Z'}],epoch:3,online:2}));
 assert.equal(view.root.findAllByProps({className:'lounge-bubble'}).length,0,'messages before the history start are not shown');
 await act(()=>stream.emit({messages:[confirmed],epoch:4,online:2}));
 const beforeChallenge=posts.length;
 await act(async()=>{
  view.root.findAllByType('button').find(b=>text(b)==='대결 신청').props.onClick();
  for(let i=0;i<400&&posts.length===beforeChallenge;i++)await new Promise(resolve=>originalTimeout(resolve,5));
 });
 assert.ok(duelRequest,text(view.toJSON()).slice(-1600));
 assert.equal(duelRequest.questionIds.length,10);assert.equal(new Set(duelRequest.questionIds).size,10);assert.equal(duelRequest.open,false);
 assert.ok(posts.at(-1).text.includes('상대님'));assert.ok(posts.at(-1).text.includes('/duel/ABC234'));
 assert.ok(text(view.toJSON()).includes('내 대결 방 입장'));
 await act(()=>deferred.resolve({...confirmed,id:3,clientId:posts.at(-1).clientId,text:posts.at(-1).text,at:new Date().toISOString()}));
 // 관리자가 지운 글은 내용 없이 자리 표시로 보이고, 반응을 달 수 없다
 const deleteButtons=()=>view.root.findAll(n=>n.type==='button'&&String(n.props['aria-label']||'').endsWith('메시지 삭제'));
 const placeholders=()=>view.root.findAll(n=>n.type==='span'&&n.props.className==='lounge-bubble deleted');
 const other={id:7,nickname:'상대',visitor:'other000',text:'지울 글',at:new Date().toISOString(),reactions:{}};
 await act(()=>stream.emit({messages:[other,{...other,id:8,text:'',deleted:true}],epoch:5,online:2}));
 assert.equal(placeholders().length,1);assert.equal(text(placeholders()[0]),'관리자가 지운 메시지예요');
 assert.equal(view.root.findAllByProps({role:'toolbar'}).length,1,'no reaction picker on a deleted message');
 // 로그인하지 않았거나 관리 권한이 없는 계정에는 삭제 단추가 없다
 assert.equal(deleteButtons().length,0,'guests see no delete button');
 const signIn=async(token,granted)=>{roles=granted;localStorage.setItem('sync:account',JSON.stringify({token,nickname:'계정'}));
  await act(async()=>{window.dispatchEvent(new Event('sync:change'));await new Promise(resolve=>originalTimeout(resolve,20));});};
 await signIn('member-token',['TEAM']);
 assert.equal(deleteButtons().length,0,'accounts without the admin role see no delete button');
 await signIn('admin-token',['ADMIN']);
 assert.equal(deleteButtons().length,1,'admin sees a delete button on each message that is not deleted');
 assert.equal(deleteButtons()[0].props['aria-label'],'상대님의 메시지 삭제');
 const confirms=[];let answer=false;
 window.confirm=message=>{confirms.push(message);return answer;};
 await act(async()=>{await deleteButtons()[0].props.onClick();});
 assert.equal(confirms.length,1);assert.equal(deletes.length,0,'cancelling the confirmation sends nothing');
 answer=true;deleteFails=true;
 await act(async()=>{await deleteButtons()[0].props.onClick();});
 assert.deepEqual(deletes.at(-1),{url:'/lounge/messages/7',authorization:'Bearer admin-token'});
 assert.equal(text(view.root.findByProps({role:'alert'})),'이 페이지를 볼 권한이 없어요.','a failed delete is reported');
 assert.equal(placeholders().length,1,'a failed delete leaves the message');
 deleteFails=false;
 await act(async()=>{await deleteButtons()[0].props.onClick();});
 assert.equal(placeholders().length,2,'a deleted message turns into a placeholder');assert.equal(deleteButtons().length,0);
 assert.ok(!text(view.toJSON()).includes('지울 글'));assert.equal(view.root.findAllByProps({role:'alert'}).length,0);
 for(const label of [...confirms,'관리자가 지운 메시지예요'])assert.ok(!label.includes('·'));
 // 끊기면 조회로 바꿨다가, 다시 붙어 놓친 글만 받아도(목록 전체 없이) 실시간으로 돌아온다. 조회로 이미 받은 글은 두 번 그리지 않는다
 const send1=(name,data)=>act(()=>stream.listeners[name]({data:JSON.stringify(data)}));
 const polls=[],realInterval=globalThis.setInterval;
 globalThis.setInterval=(fn,delay,...args)=>{polls.push(delay);return realInterval(fn,delay,...args);};
 const bubbles=()=>view.root.findAllByProps({className:'lounge-bubble'}).length;
 await act(()=>stream.onerror());
 assert.ok(polls.includes(3000),'a lost stream falls back to polling');polls.length=0;
 const before=bubbles();   // 조회가 epoch 1의 목록을 받아 온 뒤의 글 수
 const missed={...other,id:20,clientId:'missed-20',text:'놓친 글'};
 await send1('message',{message:missed,epoch:1});await send1('message',{message:missed,epoch:1});
 await send1('presence',{online:2,participants:[]});
 assert.equal(bubbles(),before+1,'a missed message is drawn once');
 assert.ok(polls.length&&!polls.includes(3000),'a resumed stream stops the fast polling');polls.length=0;
 await send1('full',{pollMs:3000});
 assert.ok(polls.includes(3000)&&stream.closed,'a full stream keeps polling');
 globalThis.setInterval=realInterval;
 await act(()=>view.unmount());view=null;assert.ok(stream.closed);
 assert.deepEqual(errors,[]);
 console.log('Lounge passed: immediate pending display, failure/retry, idempotency key reuse, SSE/HTTP deduplication, draft preservation, live deletion, admin-only delete button with confirmation and failure notice, deleted placeholder, history kept across days, history start, reconnect resume without duplicates, disconnect cleanup. No live network.');
} finally {
 if(view)await act(()=>view.unmount());
 await server.close();console.error=originalError;globalThis.Date=RealDate;globalThis.setTimeout=originalTimeout;
}

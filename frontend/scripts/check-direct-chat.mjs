import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const values = new Map();
globalThis.localStorage = { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v) };
globalThis.sessionStorage = globalThis.localStorage;
globalThis.window = Object.assign(new EventTarget(), { location: { host: 'test.invalid', href: 'https://test.invalid/' } });
// 처음에는 붙지 않는 웹소켓으로 HTTP 방식을 확인하고, 뒤에서 붙인다
const sockets = [];
globalThis.WebSocket = class { sent = []; constructor(url) { this.url = url; sockets.push(this); } send(x) { this.sent.push(JSON.parse(x)); } close() { this.closed = true; } };
globalThis.document = Object.assign(new EventTarget(), { hidden: false });
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const text = n => typeof n === 'string' ? n : (n?.children || []).map(text).join('');
let view;
try {
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const { default: Direct } = await server.ssrLoadModule('/src/components/DirectChat.tsx');
  const props = { participants: [{id:'other',nickname:'친구'}], self:'self' };
  await act(() => { view = TestRenderer.create(React.createElement(MemoryRouter,null,React.createElement(Direct,props))); });
  assert.ok(text(view.toJSON()).includes('로그인하고 이용하기'));
  await act(() => view.unmount());
  values.set('sync:account', JSON.stringify({token:'test-token',nickname:'나'}));
  let friendship = 'received', rows = [], failed = false;
  const posts = [], calls = [];
  api.defaults.adapter = async config => {
    assert.equal(config.headers.Authorization, 'Bearer test-token');
    calls.push(config.method + ' ' + config.url);
    const body = config.data ? JSON.parse(config.data) : null;
    if (config.url.endsWith('/friend')) { friendship = body.action === 'accept' ? 'friends' : 'none'; }
    if (config.method === 'post' && config.url.endsWith('/messages')) {
      posts.push(body);
      if (!failed) { failed = true; throw new Error('lost response'); }
      rows = [{id:1,mine:true,text:body.text,at:new Date().toISOString(),reactions:[]}];
      return {data:rows[0],status:200,statusText:'OK',headers:{},config};
    }
    const data = config.url === '/direct/members' ? [] : config.url === '/direct' ? [{id:1,nickname:'친구',friendship,unread:0}] : config.url.endsWith('/messages') ? rows : {ok:true};
    return {data,status:200,statusText:'OK',headers:{},config};
  };
  await act(() => { view = TestRenderer.create(React.createElement(MemoryRouter,null,React.createElement(Direct,props))); });
  const button = label => view.root.findAllByType('button').find(b => text(b) === label);
  await act(() => button('수락').props.onClick());
  // 대화를 열고 ⋯(친구 관리) 메뉴에서 친구 삭제가 보이면 수락된 것이다
  await act(() => view.root.findAll(n => n.type === 'button' && String(n.props.className || '').includes('direct-row'))[0].props.onClick());
  await act(() => view.root.findByProps({'aria-label':'친구 관리'}).props.onClick());
  assert.ok(button('친구 삭제'));
  await act(() => view.root.findByProps({'aria-label':'친구 관리'}).props.onClick());
  const input = () => view.root.findByProps({'aria-label':'1:1 메시지'});
  await act(() => input().props.onChange({target:{value:'안녕하세요'}}));
  const submit = () => view.root.findByType('form').props.onSubmit({preventDefault(){}});
  await act(submit);
  assert.equal(input().props.value,'안녕하세요');
  await act(submit);
  assert.equal(posts.length,2);
  assert.equal(posts[0].clientId,posts[1].clientId);
  assert.equal(input().props.value,'');
  assert.ok(text(view.toJSON()).includes('안녕하세요'));
  // 웹소켓: 토큰은 주소가 아니라 첫 메시지로 보내고, 붙으면 HTTP 조회 없이 보내고 받는다
  const socket = sockets.at(-1);
  assert.equal(sockets.filter(s => !s.closed).length, 1, '연결은 하나만 쓴다');
  assert.equal(socket.url, 'wss://test.invalid/api/v1/direct/socket');
  socket.onopen();
  assert.deepEqual(socket.sent.shift(), { type:'auth', token:'test-token' });
  const push = frame => act(async () => { socket.onmessage({ data: JSON.stringify(frame) }); });
  await push({ type:'ready' });
  assert.deepEqual(socket.sent.shift(), { type:'read', threadId:1, last:1, ref:'1' });
  await push({ type:'done', ref:'1', result:{} });
  calls.length = 0;
  await push({ type:'message', threadId:1, message:{ id:2, mine:false, text:'바로 도착', at:new Date().toISOString(), reactions:[] } });
  assert.ok(text(view.toJSON()).includes('바로 도착'));
  assert.equal(socket.sent.shift().type, 'read');
  await push({ type:'message', threadId:9, message:{ id:3, mine:false, text:'다른 대화', at:new Date().toISOString(), reactions:[] } });
  assert.ok(!text(view.root.findByProps({ className:'direct-messages lounge-list' })).includes('다른 대화'), '다른 대화의 메시지는 섞이지 않는다');
  rows = [...rows, { id:2, mine:false, text:'바로 도착', at:new Date().toISOString(), reactions:[{ emoji:'👍', count:1, mine:false }] }];
  await push({ type:'reactions', threadId:1 });
  await push({ type:'done', ref:socket.sent.shift().ref, result:{} });
  assert.deepEqual(calls.filter(c => c.endsWith('/messages')), ['get /direct/1/messages'], '반응은 한 번만 다시 읽는다');
  calls.length = 0;
  assert.ok(text(view.toJSON()).includes('👍1'));
  await push({ type:'ping' });
  assert.deepEqual(socket.sent.shift(), { type:'pong' });
  // 보내기: 답과 알림이 둘 다 와도 한 번만 보이고, 거절하면 쓴 글이 남는다
  await act(() => input().props.onChange({target:{value:'소켓으로'}}));
  await act(async () => { submit(); });
  // 보내는 동안 이어 쓴 글은 앞의 메시지와 섞이지 않는다
  await act(() => input().props.onChange({target:{value:'이어 쓴 글'}}));
  let frame = socket.sent.shift();
  assert.equal(frame.type, 'send');
  const sent = { id:4, mine:true, text:'소켓으로', at:new Date().toISOString(), reactions:[] };
  await push({ type:'message', threadId:1, message:sent });
  await push({ type:'done', ref:frame.ref, result:sent });
  assert.equal(input().props.value, '이어 쓴 글');
  assert.equal(view.root.findAllByProps({ className:'lounge-bubble' }).filter(b => text(b) === '소켓으로').length, 1);
  await act(() => input().props.onChange({target:{value:'너무 빠름'}}));
  await act(async () => { submit(); });
  await push({ type:'failed', ref:socket.sent.shift().ref, error:'잠시 후 다시' });
  assert.equal(input().props.value, '너무 빠름');
  assert.ok(text(view.toJSON()).includes('잠시 후 다시'));
  assert.deepEqual(calls.filter(c => c !== 'post /direct/members'), [], '연결된 동안 메시지마다 HTTP로 조회하거나 보내지 않는다');
  const { applyDirect } = await server.ssrLoadModule('/src/directSocket.ts');
  const list = [{ id:1, nickname:'가', friendship:'friends', unread:0, lastAt:'2026-01-01T00:00:02Z', lastText:'앞' }, { id:2, nickname:'나', friendship:'none', unread:0 }];
  const news = (threadId, at, more) => ({ type:'message', threadId, message:{ id:9, mine:false, text:'새 말', at, reactions:[] }, ...more });
  assert.deepEqual(applyDirect(list, news(2, '2026-01-01T00:00:03Z', { unread:1 })).map(t => [t.id, t.unread, t.lastText]), [[2, 1, '새 말'], [1, 0, '앞']], '새 메시지가 온 대화가 맨 위로 온다');
  assert.equal(applyDirect(list, news(1, '2026-01-01T00:00:01Z', { unread:3 }))[0].lastText, '앞', '늦게 온 예전 메시지는 미리보기를 바꾸지 않는다');
  assert.equal(applyDirect([{ ...list[0], unread:4 }], { type:'read', threadId:1, unread:0 })[0].unread, 0);
  assert.equal(applyDirect(list, { type:'threads' }), null);
  // 답을 기다리다 끊기면 같은 clientId로 HTTP로 보낸다
  await act(async () => { submit(); });
  frame = socket.sent.shift();
  await act(async () => { socket.onclose(); await new Promise(r => setTimeout(r, 20)); });
  assert.equal(posts.at(-1).clientId, frame.clientId);
  assert.equal(input().props.value, '');
  // 실패하는 사이 이어 쓴 글이 있으면 합치지 않고, 못 보낸 글은 같은 clientId로 따로 다시 보낸다
  const oldAdapter = api.defaults.adapter;
  let gate;
  const block = () => { api.defaults.adapter = config => config.method === 'post' && config.url.endsWith('/messages') ? new Promise((_, no) => { gate = () => no(new Error('offline')); }) : oldAdapter(config); };
  block();
  await act(() => input().props.onChange({target:{value:'먼저 쓴 글'}}));
  await act(async () => { submit(); await new Promise(r => setTimeout(r, 20)); });
  await act(() => input().props.onChange({target:{value:'나중 글'}}));
  await act(async () => { gate(); await new Promise(r => setTimeout(r, 20)); });
  assert.equal(input().props.value, '나중 글');
  assert.ok(text(view.toJSON()).includes('보내지 못한 메시지: 먼저 쓴 글'));
  api.defaults.adapter = oldAdapter;
  const count = posts.length;
  await act(async () => { button('다시 보내기').props.onClick(); await new Promise(r => setTimeout(r, 20)); });
  assert.equal(posts.length, count + 1);
  assert.equal(posts.at(-1).text, '먼저 쓴 글');
  assert.ok(posts.at(-1).clientId);
  assert.ok(!button('다시 보내기'));
  assert.equal(input().props.value, '나중 글');
  // 보내는 중에 목록으로 나가도 실패한 글을 보여 준다
  block();
  await act(async () => { submit(); await new Promise(r => setTimeout(r, 20)); });
  await act(() => view.root.findByProps({'aria-label':'목록으로'}).props.onClick());
  await act(async () => { gate(); await new Promise(r => setTimeout(r, 20)); });
  assert.ok(text(view.toJSON()).includes('보내지 못한 메시지: 나중 글'));
  console.log('Direct chat passed: guest login, friend acceptance, private message, failed draft and retry idempotency, websocket push, send, refusal and HTTP fallback. No live network.');
} finally { if(view) await act(() => view.unmount()); await server.close(); }

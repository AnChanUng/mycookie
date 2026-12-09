import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { submit } from './submission.mjs';
import { selectiveGrade } from './grade.mjs';

const answer = '같은 주문 번호면 저장된 영수증을 반환한다.';
function item(number, met=false, review=false) {
  return { number, met, review, quote:met ? '저장된 영수증' : '' };
}
function provider(t, replies) {
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY='test-only';
  t.after(()=>{ if(key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY=key; });
  const inputs=[];
  t.mock.method(globalThis,'fetch',async(_,req)=>{
    inputs.push(JSON.parse(JSON.parse(req.body).contents[0].parts[0].text));
    const items=await replies(inputs.length,inputs.at(-1));
    return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(items)}]}}]})};
  });
  return inputs;
}
async function folder(t) {
  const directory=await mkdtemp(join(tmpdir(),'mycookie-grades-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  return directory;
}
test('재전송·동시 요청은 한 번 과금되고 본문 변경은 충돌한다',async t=>{
  const directory=await folder(t);
  let entered, release;
  const started=new Promise(r=>{entered=r});
  const gate=new Promise(r=>{release=r});
  const inputs=provider(t,async()=>{entered(); await gate; return [item(1),item(2),item(3,true),item(4)];});
  const request={id:'purchase',answer,submissionId:'my-order',directory};
  const first=submit(request);
  await started;
  const duplicates = Array.from({length: 19}, () => submit(request));
  try {
    await assert.rejects(submit({...request,answer:'다른 답안'}),/동일 제출/);
  } finally {release();}
  assert.equal((await first).score,1);
  for (const result of await Promise.all(duplicates)) {
    assert.equal(result.score, 1);
    assert.equal(result.reused, true);
    assert.equal(result.callsThisRequest, 0);
  }
  const repeated=await submit(request);
  assert.equal(repeated.reused,true);
  assert.equal(repeated.callsThisRequest,0);
  assert.equal(inputs.length,1);
});
test('첫 요청에 응답이 없으면 재전송 시 추가 호출을 막는다',async t=>{
  const directory=await folder(t);
  const inputs=provider(t,()=>{throw Error('모의 전송 후 타임아웃');});
  const request={id:'purchase',answer,directory};
  await assert.rejects(submit(request),/타임아웃/);
  assert.equal((await submit(request)).status,'pending_confirmation');
  assert.equal(inputs.length,1);
});
test('불확실한 항목만 추가 호출에 넣고 나머지 점수는 보존한다',async t=>{
  const inputs=provider(t,(n)=>n===1 ? [item(1),item(2),item(3,false,true),item(4)] : [item(3,true)]);
  const result=await selectiveGrade('purchase',answer);
  assert.equal(result.score,1);
  assert.equal(result.calls.length,2);
  assert.deepEqual(inputs[1].criteria.map(c=>c.number),[3]);
  assert.equal(inputs[1].examples[0].questionId,'purchase');
  assert.deepEqual(inputs[0].examples,[]);
});
test('두 번째로도 모호하면 점수 보류',async t=>{
  provider(t,n=>n===1 ? [item(1),item(2),item(3,false,true),item(4)] : [item(3,false,true)]);
  const result=await selectiveGrade('purchase',answer);
  assert.equal(result.score,null);
  assert.equal(result.status,'needs_review');
});
test('검색 결과 없음은 감점하지 않고 보류한다',async t=>{
  const inputs=provider(t,()=>[item(1),item(2),item(3,false,true),item(4)]);
  const result=await selectiveGrade('purchase','Ω');
  assert.equal(result.score,null);
  assert.equal(inputs.length,1);
});

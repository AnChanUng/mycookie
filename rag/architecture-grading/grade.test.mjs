import test from 'node:test';
import assert from 'node:assert/strict';
import { grade } from './grade.mjs';

test('유효한 인용만 점수로 확정하고 참고 사례는 같은 문항 안에서만 전달한다', async t => {
  const answer = '같은 주문 번호면 기존 영수증을 반환한다.';
  const oldKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-placeholder';
  t.after(() => {
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
  });
  let items = [1,2,3,4].map(number=>({number, met:number===3, quote:number===3?'기존 영수증을 반환한다.':''}));
  const inputs = [];
  t.mock.method(globalThis,'fetch',async (_,request)=>{
    inputs.push(JSON.parse(JSON.parse(request.body).contents[0].parts[0].text));
    return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(items)}]}}]})};
  });
  await assert.rejects(grade('purchase',' '));
  await assert.rejects(grade('unknown',answer));
  assert.equal(inputs.length,0);
  assert.equal((await grade('purchase',answer)).score,1);
  assert.deepEqual(inputs[0].examples,[]);
  assert.equal((await grade('purchase',answer,true)).referenceIds.length,1);
  assert.equal(inputs[1].examples[0].questionId,'purchase');
  assert.equal(inputs.length,2);
  assert.equal('expected' in inputs[1],false);
  items[2].quote='학생이 쓰지 않은 구절';
  await assert.rejects(grade('purchase',answer),/판정 보류/);
  items = [];
  await assert.rejects(grade('purchase',answer),/판정 보류/);
});

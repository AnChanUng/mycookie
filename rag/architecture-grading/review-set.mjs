import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { read, questions } from './packet.mjs';

const pairs = read('contrast-set.json');
const key = (id,variant) => createHash('sha256').update(id+'/'+variant).digest('hex').slice(0,10);
const tasks = pairs.flatMap(({id,variants})=>variants.map(({answer,expected},variant)=>({
  caseId:key(id,variant),question:questions.find(q=>q.id===id),answer,expected
})));
if(process.argv[2]==='blind') {
  const sheet=tasks.map(({caseId,question,answer})=>({caseId,scenario:question.scenario,
    criteria:question.criteria,answer,labels:[null,null,null,null]}));
  console.log(JSON.stringify(sheet.sort((a,b)=>a.caseId.localeCompare(b.caseId)),null,2));
} else if(process.argv[2]==='report') {
  const records=readFileSync(process.argv[3],'utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
  const gold=new Map(tasks.map(t=>[t.caseId,t.expected]));
  if(process.argv[4]) {
    const reviews=JSON.parse(readFileSync(process.argv[4],'utf8').replace(/^\uFEFF/,''));
    if(reviews.length!==tasks.length || new Set(reviews.map(r=>r.caseId)).size!==tasks.length ||
      !reviews.every(r=>gold.has(r.caseId) && Array.isArray(r.labels) && r.labels.length===4 &&
        r.labels.every(v=>v===0||v===1))) throw Error('누락·중복·미확정 검수표');
    for(const r of reviews)gold.set(r.caseId,r.labels);
  }
  for(const mode of ['direct','example','selective']) {
    const subset=records.filter(r=>r.mode===mode);
    const ok=subset.filter(r=>!r.error);
    if(!ok.length)continue;
    const unique=new Set(ok.map(r=>key(r.id,r.variant)));
    if(unique.size!==ok.length)throw Error('같은 조건의 성공 결과가 중복됨');
    let exact=0,over=0,under=0,held=0;
    for(const r of ok){
      const g=gold.get(key(r.id,r.variant));
      if(r.predicted.every((v,i)=>v===g[i]))exact++;
      r.predicted.forEach((v,i)=>{if(v===null)held++;else if(v>g[i])over++;else if(v<g[i])under++;});
    }
    const delays=ok.map(r=>r.ms).sort((a,b)=>a-b);
    console.log(JSON.stringify({mode,completed:ok.length,planned:tasks.length,exact,over,under,held,
      requestErrors:subset.length-ok.length,successfulTrialCalls:ok.reduce((a,r)=>a+r.calls,0),
      successfulTrialTokens:ok.reduce((a,r)=>a+r.tokens,0),p95ms:delays[Math.ceil(.95*delays.length)-1]}));
  }
} else throw Error('사용법: node review-set.mjs blind | report <실험 jsonl> [사람 합의 검수표 json]');

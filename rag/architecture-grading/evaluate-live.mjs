// Live, opt-in. One Gemini request per synthetic submission. No automatic retries.
import { readFileSync } from 'node:fs';
import { grade } from './grade.mjs';
const suite=process.argv[2], mode=process.argv[3];
if(!['evaluation','holdout','paired'].includes(suite)||!['direct','example'].includes(mode)) throw Error('사용법: node evaluate-live.mjs holdout|evaluation|paired direct|example [행번호 ...]');
const rows=JSON.parse(readFileSync(new URL(suite+'.json',import.meta.url),'utf8'));
const selected=process.argv.slice(4).map(Number);
if(selected.some(i=>!Number.isInteger(i)||i<1||i>rows.length)) throw Error('행번호 범위 오류');
let pass=0,total=0;
for(const [idx,row] of rows.entries()){
  if(selected.length&&!selected.includes(idx+1))continue;
  if(total > 0) await new Promise(resolve=>setTimeout(resolve,13000));
  total++;
  try {
    const result=await grade(row.questionId,row.answer,mode==='example');
    const predicted=result.items.map(i=>Number(i.met));
    const ok=predicted.every((v,i)=>row.expected[i]===v);
    if(ok)pass++;
    console.log(JSON.stringify({row:idx+1,id:row.questionId,expected:row.expected,predicted,ok,model:result.model,...(!ok?{items:result.items}:{})}));
  } catch(e){console.log(JSON.stringify({row:idx+1,error:e.message}));if(e.message.includes('HTTP'))break;}
}
console.log(JSON.stringify({pass,total}));if(pass!==total)process.exitCode=1;

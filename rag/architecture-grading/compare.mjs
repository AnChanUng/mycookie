// Opt-in; writes each completed synthetic trial before starting the next one.
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
import { read } from './packet.mjs';
import { grade, selectiveGrade } from './grade.mjs';
import { performance } from 'node:perf_hooks';

const [output, ...modes] = process.argv.slice(2);
if (!output || !modes.length || new Set(modes).size !== modes.length || modes.some(m => !['direct','example','selective'].includes(m))) {
  throw Error('사용법: node compare.mjs <새 실험 또는 이어쓸 jsonl 경로> direct example selective');
}
const pairs = read('contrast-set.json');
const records = existsSync(output) ? readFileSync(output,'utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
let errors = 0;
for (const pair of pairs) {
  for (const [variant,row] of pair.variants.entries()) {
    for (const mode of modes) {
      if (records.some(r => !r.error && r.id===pair.id && r.variant===variant && r.mode===mode)) continue;
      const start = performance.now();
      let observation;
      try {
        const result = mode === 'selective' ? await selectiveGrade(pair.id,row.answer) :
          await grade(pair.id,row.answer,mode==='example');
        const calls = result.calls ?? [{usage:result.usage}];
        const predicted = result.items.map(i=>i.review ? null : Number(i.met));
        observation = { exact:predicted.every((v,i)=>v===row.expected[i]), predicted, expected:row.expected,
          calls:calls.length,tokens:calls.reduce((n,c)=>n+c.usage.totalTokenCount,0) };
      } catch(error) {
        observation = {error:error.message};
        errors++;
      }
      const entry = {id:pair.id,variant,mode,...observation,ms:Math.round(performance.now()-start)};
      appendFileSync(output,JSON.stringify(entry)+'\n');
      console.log(JSON.stringify(entry));
      if (entry.error?.includes('429') || errors >= 3) process.exit(1);
      await new Promise(resolve=>setTimeout(resolve,7000));
    }
  }
}
if(errors)process.exitCode=1;

import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { read, questions, documents, indexed, retrieve, packet } from './packet.mjs';
import { submit } from './submission.mjs';
import { gradingInput } from './grade.mjs';
function check() {
  const tests = read('retrieval-tests.json');
  const evaluation = read('evaluation.json');
  assert.equal(new Set(questions.map(q => q.id)).size, questions.length);
  assert.equal(new Set(documents.map(d => d.id)).size, documents.length);
  for (const d of documents) assert(questions.some(q => q.id === d.questionId && q.version === d.version));
  for (const q of questions) {
    assert.equal(q.criteria.length, 4);
    assert.equal(documents.filter(d => d.questionId === q.id && d.version === q.version).length, 2);
    assert.equal(evaluation.filter(e => e.questionId === q.id && e.version === q.version).length, 4);
  }
  const holdout = read('holdout.json');
  const paired = read('paired.json');
  assert.equal(new Set(holdout.map(e => e.questionId)).size, questions.length);
  for (const e of holdout) assert(!documents.some(d => d.text === e.answer));
  for (const e of [...evaluation, ...holdout, ...paired]) {
    assert(questions.some(q => q.id === e.questionId && q.version === e.version));
    assert(e.expected.length === 4 && e.expected.every(x => [0,1].includes(x)));
    assert.equal(packet(e.questionId,e.answer,false).references.length,0);
    for(const d of packet(e.questionId,e.answer,true).references) assert.equal(d.questionId,e.questionId);
  }
  const contrast = read('contrast-set.json');
  const known = new Set([...evaluation,...holdout,...paired].map(row => row.answer));
  for (const doc of documents) known.add(doc.text);
  for (const pair of contrast) {
    assert(questions.some(q => q.id === pair.id));
    assert.equal(pair.variants.length,2);
    for (const variant of pair.variants) {
      assert(!known.has(variant.answer));
      known.add(variant.answer);
      assert.equal(variant.expected.length,4);
      assert(variant.expected.every(x => x === 0 || x === 1));
    }
  }
  let global = 0, scoped = 0, extraChars = 0;
  const misses = [];
  for(const t of tests) {
    const expected = documents.find(d => d.id === t.expected);
    assert.equal(expected?.questionId,t.questionId);
    if(retrieve(t.answer,indexed)[0]?.doc.id === t.expected) global++;
    const result = packet(t.questionId,t.answer,true);
    if(result.references[0]?.id === t.expected) scoped++;
    else misses.push([t.questionId,t.expected,result.references[0]?.id]);
    extraChars += JSON.stringify(result).length - JSON.stringify(packet(t.questionId,t.answer,false)).length;
  }
  console.log(JSON.stringify({questions:questions.length,referenceCases:documents.length,
    labeledAnswers:evaluation.length,holdout:holdout.length,paired:paired.length,probes:tests.length,globalHit1:global,scopedHit1:scoped,
    meanExtraCharacters:Math.round(extraChars/tests.length),misses},null,2));
}
const [action,id,option] = process.argv.slice(2);
if(action === 'test') check();
else if(action === 'question' && questions.some(q=>q.id===id)) console.log(JSON.stringify(questions.find(q=>q.id===id),null,2));
else if (action === 'grade') {
  const args = process.argv.slice(4);
  const modeFlag = args[0];
  const mode = modeFlag === '--example' ? 'example' : modeFlag === '--selective' ? 'selective' : 'direct';
  if (mode !== 'direct') args.shift();
  if (args.length && (args.length !== 2 || args[0] !== '--submission')) throw Error('사용법: grade <id> [--example|--selective] [--submission ID]');
  const result = await submit({ id, answer:readFileSync(0,'utf8'), mode, submissionId:args[1] });
  console.log(JSON.stringify(result,null,2));
}
else if(action === 'packet' && [undefined,'--example'].includes(option)) console.log(JSON.stringify(gradingInput(id,readFileSync(0,'utf8'),option === '--example'),null,2));
else {console.error('사용법: node prototype.mjs test | question <id> | grade <id> [--example|--selective] [--submission ID] | packet <id> [--example] (표준 입력: 학생 답안)');process.exitCode=1;}

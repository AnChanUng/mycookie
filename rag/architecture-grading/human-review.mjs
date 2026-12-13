import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { questions } from './packet.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const save = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', {flag: 'wx'});
const labels = ['met', 'alternative', 'absent', 'incorrect'];
function check(ok, message) {
  if (!ok) throw Error(message);
}
const [command, directory, ...files] = process.argv.slice(2);
const path = name => join(directory, name + '.json');

function prepare() {
  check(files.length, '작성된 답안지 경로가 필요합니다.');
  const cases = new Map();
  for (const file of files) {
    for (const row of read(file)) {
      const q = questions.find(q => q.id === row.id && q.version === row.version);
      check(q && typeof row.answer === 'string', '문항 버전 또는 답안 형식 오류');
      // 실제 채점은 원문을 그대로 쓰므로 앞뒤 공백을 지우지 않고, 빈 답안인지 볼 때만 지운다
      const answer = row.answer;
      if (!answer.trim()) continue;
      const id = createHash('sha256').update(JSON.stringify([q.id, q.version, answer])).digest('hex').slice(0, 20);
      cases.set(id, {id, question: q.id, version: q.version, scenario: q.scenario, criteria: q.criteria, answer});
    }
  }
  check(cases.size, '작성된 답안이 없습니다.');
  mkdirSync(directory);
  const rows = [...cases.values()];
  save(path('cases'), rows);
  const sheets = rows.map(row => ({...row, labels: row.criteria.map(() => null)}));
  save(path('review-a'), sheets);
  save(path('review-b'), [...sheets].reverse());
  save(path('model'), rows.map(({id, question, criteria}) => ({id, question, met: criteria.map(() => null)})));
}

function indexed(name, cases, field, allowed) {
  const rows = read(path(name));
  const map = new Map(rows.map(row => [row.id, row[field]]));
  check(rows.length === cases.length && map.size === cases.length, name + ' 답안 수 오류');
  for (const {id, criteria} of cases) {
    const values = map.get(id);
    check(Array.isArray(values) && values.length === criteria.length && values.every(v => allowed.includes(v)), name + ' 항목 오류 ' + id);
  }
  return map;
}

function reconcileOrReport() {
  const cases = read(path('cases'));
  const a = indexed('review-a', cases, 'labels', labels);
  const b = indexed('review-b', cases, 'labels', labels);
  if (command === 'reconcile') {
    save(path('consensus'), cases.map(row => {
      const left = a.get(row.id), right = b.get(row.id);
      return {...row, reviewerA: left, reviewerB: right, labels: left.map((v,i) => v === right[i] ? v : null)};
    }));
    return;
  }
  const truth = indexed('consensus', cases, 'labels', labels);
  const model = indexed('model', cases, 'met', [true, false, null]);
  function summarize(rows) {
    const stats = {cases: rows.length, scored: 0, exactCases: 0, assessedItems: 0, correctItems: 0,
      humanAgreed: 0, humanItems: 0, rejectedAlternatives: 0, alternatives: 0, unsupportedGrants: 0, absent: 0};
    for (const {id} of rows) {
      const pred = model.get(id), expected = truth.get(id);
      const scored = pred.every(v => v !== null);
      check(scored || pred.every(v => v === null), '모델 결과는 전체 입력 또는 전체 null이어야 합니다.');
      let exact = true;
      expected.forEach((v,i) => {
        const left = a.get(id)[i], right = b.get(id)[i];
        if (left === right) {
          check(left === v, '이미 합의한 항목이 변경되었습니다.');
          stats.humanAgreed++;
        }
        stats.humanItems++;
        if (!scored) return;
        stats.assessedItems++;
        if (pred[i] === ['met','alternative'].includes(v)) stats.correctItems++;
        else exact = false;
        if (v === 'alternative') { stats.alternatives++; if (!pred[i]) stats.rejectedAlternatives++; }
        if (v === 'absent') { stats.absent++; if (pred[i]) stats.unsupportedGrants++; }
      });
      if (scored) { stats.scored++; if (exact) stats.exactCases++; }
    }
    return stats;
  }
  console.log(JSON.stringify({total: summarize(cases), byQuestion: Object.fromEntries(
    [...new Set(cases.map(row => row.question))].map(q => [q, summarize(cases.filter(row => row.question === q))]))}, null, 2));
}

try {
  check(directory, '사용법: node human-review.mjs form|prepare|reconcile|report 경로 [답안지 ...]');
  if (command === 'form') save(resolve(directory), questions.map(({id,version,title,scenario,answerFields}) =>
    ({id, version, title, scenario, answerFields, answer: ''})));
  else if (command === 'prepare') prepare();
  else if (['reconcile','report'].includes(command)) reconcileOrReport();
  else throw Error('지원하지 않는 명령입니다.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

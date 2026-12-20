// 트러블슈팅 기록마다 공부 단계(lv1~lv5)와 공부할 것이 있는지, 필요한 칸이 채워졌는지 확인한다
import assert from 'node:assert/strict';
import { TROUBLES } from '../src/data/troubleLog.ts';
import { TROUBLE_LEVELS } from '../src/data/troubleLevels.ts';

const ids = TROUBLES.map(t => t.id);
assert.equal(new Set(ids).size, ids.length, '기록 id가 겹칩니다');
assert.deepEqual(ids.filter(id => !TROUBLE_LEVELS[id]), [], 'troubleLevels.ts에 단계가 없는 기록');
assert.deepEqual(Object.keys(TROUBLE_LEVELS).filter(id => !ids.includes(id)), [], '기록이 없는 단계');
for (const t of TROUBLES) {
  const [level, study] = TROUBLE_LEVELS[t.id];
  assert.ok([1, 2, 3, 4, 5].includes(level) && study, `${t.id}: 단계와 공부할 것`);
  assert.match(t.date, /^\d{4}-\d{2}-\d{2}$/, `${t.id}: 날짜`);
  for (const key of ['title', 'category', 'area', 'symptom', 'cause', 'fix', 'lesson']) assert.ok(t[key], `${t.id}: ${key}`);
  assert.ok(['solved', 'open', 'note'].includes(t.status), `${t.id}: status`);
  assert.ok(!JSON.stringify([t, study]).includes('\u00b7'), `${t.id}: 가운뎃점 대신 쉼표를 쓴다`);
}
const count = [5, 4, 3, 2, 1].map(lv => `lv${lv} ${ids.filter(id => TROUBLE_LEVELS[id][0] === lv).length}`);
console.log(`PASS: 트러블슈팅 ${ids.length}건 (${count.join(', ')})`);

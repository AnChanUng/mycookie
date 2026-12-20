// 기술 공부 자료의 모양을 확인한다: 겹치는 id, 빈 칸, 가운뎃점, 너무 짧거나 긴 모범답안
import assert from 'node:assert/strict';
import { TECH_STUDY, techStudyCards } from '../src/data/techStudy.ts';

const items = TECH_STUDY.flatMap(c => c.items);
assert.equal(new Set(TECH_STUDY.map(c => c.id)).size, TECH_STUDY.length, '분야 id가 겹칩니다');
assert.equal(new Set(items.map(i => i.id)).size, items.length, '질문 id가 겹칩니다');
assert.ok(!JSON.stringify(TECH_STUDY).includes('\u00b7'), '가운뎃점 대신 쉼표를 쓴다');
for (const category of TECH_STUDY) {
  assert.ok(category.name && category.stack && category.items.length, `${category.id}: 이름, 기술, 질문`);
  for (const item of category.items) {
    for (const key of ['topic', 'question', 'note', 'answer']) assert.ok(item[key]?.trim(), `${item.id}: ${key}`);
    assert.ok(item.answer.split('\n').length >= 3, `${item.id}: 결론, 설명, 경험을 나눠 쓴다`);
    assert.ok(item.answer.length <= 600, `${item.id}: 말로 하기에 너무 긴 답안(${item.answer.length}자)`);
    assert.ok(item.followups.length && item.followups.every(f => f.length === 2 && f[0].endsWith('?') && f[1]), `${item.id}: 꼬리질문`);
  }
}
const cards = TECH_STUDY.flatMap(techStudyCards);
const ids = cards.flatMap(c => [c.id, ...c.followups.map(f => f.id)]);
assert.equal(new Set(ids).size, ids.length, '카드와 꼬리질문 id가 겹칩니다');
console.log(`PASS: 기술 공부 ${TECH_STUDY.length}개 분야, 질문 ${cards.length}개, 꼬리질문 ${ids.length - cards.length}개`);

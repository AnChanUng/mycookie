// 기술 공부 자료의 모양을 확인한다: 겹치는 id, 빈 칸, 가운뎃점, 너무 짧거나 긴 모범답안, 분야가 빠진 카드
import assert from 'node:assert/strict';
import { TECH_CATEGORIES } from '../src/data/interviewHub.ts';
import { TECH_STUDY } from '../src/data/techStudy.ts';
import { ITEM_PLACE, STUDY_CARDS, STUDY_CATEGORIES } from '../src/data/techStudyDeck.ts';
import { seoFor, sitemapPaths } from '../src/seo.ts';

// 누구나 보는 화면이라 검색에 연다
assert.equal(seoFor('/backend-interview').index, true);
assert.ok(sitemapPaths().includes('/backend-interview'));

const items = TECH_STUDY.flatMap(c => c.items);
assert.equal(new Set(TECH_STUDY.map(c => c.id)).size, TECH_STUDY.length, '묶음 id가 겹칩니다');
for (const item of items) {
  for (const key of ['topic', 'question', 'note', 'answer']) assert.ok(item[key]?.trim(), `${item.id}: ${key}`);
  assert.ok(item.answer.split('\n').length >= 3, `${item.id}: 결론, 설명, 경험을 나눠 쓴다`);
  assert.ok(item.answer.length <= 600, `${item.id}: 말로 하기에 너무 긴 답안(${item.answer.length}자)`);
  assert.ok(item.followups.length && item.followups.every(f => f.length === 2 && f[0].endsWith('?') && f[1]), `${item.id}: 꼬리질문`);
}
for (const id of Object.keys(ITEM_PLACE)) assert.ok(items.some(i => i.id === id), `ITEM_PLACE에 없는 질문: ${id}`);

const ids = STUDY_CARDS.flatMap(c => [c.id, ...c.followups.map(f => f.id)]);
assert.equal(new Set(ids).size, ids.length, '카드와 꼬리질문 id가 겹칩니다');
assert.ok(!JSON.stringify(STUDY_CARDS).includes('\u00b7'), '가운뎃점 대신 쉼표를 쓴다');
assert.ok(STUDY_CARDS.every(c => c.answer && c.followups.every(f => f.answer)), '모범답안이 빈 질문');
const shown = STUDY_CATEGORIES.map(c => c.id);
assert.equal(new Set(shown).size, shown.length, '왼쪽 메뉴에 겹친 분야');
assert.ok(TECH_CATEGORIES.every(c => shown.includes(c.id)), '왼쪽 메뉴에 빠진 분야');
for (const card of STUDY_CARDS) assert.ok(shown.includes(card.category), `${card.id}: 분야가 없습니다`);
for (const c of STUDY_CATEGORIES) {
  const own = STUDY_CARDS.filter(card => card.category === c.id);
  assert.ok(own.length, `${c.name}: 질문이 없습니다`);
  console.log(`${c.name}: 기본 ${own.filter(x => !x.did).length}, 경험 ${own.filter(x => x.did).length}`);
}
console.log(`PASS: ${STUDY_CATEGORIES.length}개 분야, 대표 질문 ${STUDY_CARDS.length}개(경험 ${items.length}개), 꼬리질문 ${ids.length - STUDY_CARDS.length}개`);

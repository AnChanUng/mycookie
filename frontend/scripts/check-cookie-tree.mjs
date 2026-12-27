import assert from 'node:assert/strict';
import { COOKIES, PREVIEW_ID, nextCookie, openCount, treeOnHome } from '../src/data/cookieTree.ts';
import { BACKEND_TOPICS } from '../src/data/backendQuestions.ts';

assert.equal(COOKIES.length, 7);
assert.equal(new Set(COOKIES.map(c => c.ornament)).size, 7);
assert.equal(nextCookie(0, 0), 0);
assert.equal(nextCookie(7, 7), 1);
for (let i = 0; i < COOKIES.length; i++) {
  assert.equal(nextCookie(7, i), i + 1);
  assert.equal(nextCookie(i, i), i);
  if (i) assert.ok(COOKIES[i].y <= COOKIES[i - 1].y);
}
const ids = [PREVIEW_ID, ...COOKIES.map(c => c.id)];
assert.equal(new Set(ids).size, 8);
for (const id of ids) {
  const topic = BACKEND_TOPICS.find(t => t.id === id);
  for (const level of [0, 1]) {
    const item = topic?.levels[level]?.questions[0];
    assert.ok(item?.q && item.answer, id + ' 대표 질문 또는 꼬리 질문 누락');
  }
}

const start = Date.UTC(2026, 11, 27, 15);
const end = Date.UTC(2027, 0, 3, 15);
assert.equal(openCount(start - 1), 0);
assert.equal(openCount(start), 7);
assert.equal(openCount(end - 1), 7);
assert.equal(treeOnHome(end - 1), true);
assert.equal(treeOnHome(end), false);
console.log('일곱 문제 동시 공개와 홈 공지 종료 확인');

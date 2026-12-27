import assert from 'node:assert/strict';
import { COOKIES, PREVIEW_ID, cookieDate, cookieTime, nextCookie, openCount, treeOnHome } from '../src/data/cookieTree.ts';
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

const start = Date.UTC(2026, 11, 27, 13);
const midnight = Date.UTC(2026, 11, 31, 15);
const end = Date.UTC(2027, 0, 1, 15);
assert.equal(cookieTime(1), start);
assert.equal(openCount(start - 1), 0);
assert.equal(openCount(start), 1);
for (let day = 2; day <= 5; day++) {
  const release = Date.UTC(2026, 11, 26 + day, 9);
  assert.equal(cookieTime(day), release);
  assert.equal(openCount(release - 1), day - 1);
  assert.equal(openCount(release), day);
}
assert.equal(cookieTime(6), midnight);
assert.equal(cookieTime(7), midnight);
assert.equal(openCount(midnight - 1), 5);
assert.equal(openCount(midnight), 7);
assert.equal(cookieDate(1, true), '12월 27일 오후 10시');
assert.equal(cookieDate(3, true), '12월 29일 오후 6시');
assert.equal(cookieDate(7, true), '1월 1일 자정');
assert.equal(openCount(Date.UTC(2027, 1, 1)), 7);
assert.equal(treeOnHome(start - 1), false);
assert.equal(treeOnHome(start), true);
assert.equal(treeOnHome(end - 1), true);
assert.equal(treeOnHome(end), false);
console.log('쿠키 트리 공개 시각, 홈 노출 기간, 면접 질문과 답변 확인 완료');

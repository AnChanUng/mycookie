import assert from 'node:assert/strict';
import { recordDailyAnswer, dailyWrongRows, dailySummary } from '../src/dailyPracticeRecords.ts';

// 학습 메일 연습 문제 풀이 기록: 틀리면 오답에 들어가고, 다시 맞히면 빠진다
const data = {};
const storage = { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
const q = { title: '제목', prompt: '질문', options: ['a', 'b', 'c', 'd'], answer: 2, explanation: ['해설'] };

recordDailyAnswer(3, 1, '주제', q, false, 100, storage);
recordDailyAnswer(3, 2, '주제', q, true, 200, storage);
recordDailyAnswer(4, 1, '다른 주제', q, false, 300, storage);
let rows = dailyWrongRows(storage);
assert.deepEqual(rows.map(r => r.id), ['4.1', '3.1'], '최근에 틀린 순서');
assert.equal(dailySummary(storage).seen, 3);
assert.equal(dailySummary(storage).open, 2);

recordDailyAnswer(3, 1, '주제', q, true, 400, storage);
rows = dailyWrongRows(storage);
assert.deepEqual(rows.map(r => r.id), ['4.1'], '다시 맞히면 오답에서 빠진다');
assert.equal(JSON.parse(data['daily-practice:v1'])['3.1'].w, 1, '틀린 횟수는 남는다');

// 다른 기기에서 틀려 이어 받은 기록(exam-progress:daily)은 본문 없이 제목만으로 넣고, 다른 기기에서 나중에 맞힌 문제는 뺀다
data['exam-progress:daily'] = JSON.stringify({ stats: {
  '9.1': { last: 'w', at: 900, theme: '받은 주제', title: '받은 제목' },
  '4.1': { last: 'r', at: 950 },
  '3.2': { last: 'w', at: 800, theme: '주제', title: '제목' },
  '3.1': { last: 'w', at: 50 },
  '이상한 값': { last: 'w', at: 990 },
} });
rows = dailyWrongRows(storage);
assert.deepEqual(rows.map(r => [r.id, !!r.question]), [['9.1', false], ['3.2', true]], '받은 오답은 본문 없이, 여기서 맞힌 뒤 다른 기기에서 틀린 문제는 여기 본문으로');
assert.deepEqual([rows[0].day, rows[0].title, rows[0].theme], [9, '받은 제목', '받은 주제']);
// 여기서도 틀렸고 다른 기기에서 더 나중에 또 틀렸으면 한 번만 넣고, 시각은 나중 것을 따른다
recordDailyAnswer(5, 1, '주제', q, false, 100, storage);
recordDailyAnswer(6, 1, '주제', q, false, 500, storage);
data['exam-progress:daily'] = JSON.stringify({ stats: { '5.1': { last: 'w', at: 900 } } });
assert.deepEqual(dailyWrongRows(storage).map(r => [r.id, r.at, !!r.question]), [['5.1', 900, true], ['6.1', 500, true], ['4.1', 300, true]]);
data['exam-progress:daily'] = '깨진 값';
assert.deepEqual(dailyWrongRows(storage).map(r => r.id), ['6.1', '4.1', '5.1'], '깨진 이어 받은 기록은 건너뛴다');
delete data['exam-progress:daily'];

data['daily-practice:v1'] = '깨진 값';
assert.deepEqual(dailyWrongRows(storage), [], '깨진 저장값은 빈 목록');
console.log('daily practice records ok');


// '내 학습'이 읽는 문제집 기록(exam-progress:daily)에도 같은 풀이가 남는다
import { DAILY_BANK, recordDailyStat } from '../src/dailyPracticeRecords.ts';
assert.equal(DAILY_BANK, 'daily');
let stats = recordDailyStat(undefined, 7, 2, '네트워크', '문제 제목', false, 500);
stats = recordDailyStat(stats, 7, 2, '네트워크', '문제 제목', true, 600);
assert.deepEqual(stats['7.2'], { c: 1, w: 1, first: 'w', last: 'r', at: 600, theme: '네트워크', title: '문제 제목' }, '횟수와 마지막 결과, 제목, 주제');
stats = recordDailyStat(stats, 7, 3, '네트워크', '다른 문제', false, 700);
assert.equal(stats['7.3'].last, 'w');
assert.equal(Object.keys(stats).length, 2, '다른 문항은 따로 센다');
console.log('daily progress stats ok');

// 메일 보기 링크(?pick=)와 채점 화면 문제 목록: 오늘의 문제가 0번, 연습 문제가 1~5번
import { dailyItems, mailPick } from '../src/dailyPracticeRecords.ts';
const main = { title: '메일 문제', options: ['a', 'b', 'c', 'd'], answer: 3 };
const items = dailyItems({ question: main, practice: [q, q, q, q, q] });
assert.deepEqual(items.map(i => [i.index, i.mail]), [[0, true], [1, false], [2, false], [3, false], [4, false], [5, false]]);
assert.deepEqual(dailyItems({ practice: [q] }).map(i => i.index), [1], '예전 응답(오늘의 문제 없음)은 연습 문제만');
assert.equal(mailPick('1', items[0]), 0);
assert.equal(mailPick('4', items[0]), 3);
for (const bad of [null, '', '0', '5', '9', 'x', '1.5', '-1', '12']) assert.equal(mailPick(bad, items[0]), null, `잘못된 pick ${bad}`);
assert.equal(mailPick('1', items[1]), null, '연습 문제에는 메일 보기를 적용하지 않는다');
recordDailyAnswer(9, 0, '주제', { ...main, code: 'int x;' }, false, 900, storage);
assert.equal(JSON.parse(data['daily-practice:v1'])['9.0'].question.code, 'int x;', '오답노트에 코드도 남긴다');
console.log('mail pick ok');

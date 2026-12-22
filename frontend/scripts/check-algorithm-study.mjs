// 알고리즘 스터디 묶음을 읽고 주차별, 사람별로 나누는 규칙을 확인한다(이름은 예시 값)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STUDY_BUNDLE, groupByWeek, parseStudy, problemWeeks, safeUrl, sourceUrl, weekLabel } from '../src/algorithmStudy.ts';
import { seoFor, sitemapPaths } from '../src/seo.ts';

const entry = (author, week, alts = []) => ({ author, authorName: author, week, variant: null, source: `${author}/a b.java`, lines: 1, code: 'x', review: null, committedAt: '', alts });
const data = { generatedAt: '2026-01-01', tags: [], authors: [{ id: 'a' }, { id: 'b' }], problems: [
  { key: 'swea/1', entries: [entry('a', 2), entry('b', 10)] },
  { key: 'swea/2', entries: [entry('a', 1, [entry('a', 2)])] },
  { key: 'swea/3', entries: [entry('b', null)] },
] };
const study = parseStudy(`window.STUDY_DATA = ${JSON.stringify(data)};\n`);
const shape = groups => groups.map(g => [g.week, g.problems.map(p => p.key)]);
assert.deepEqual(shape(groupByWeek(study)), [['1', ['swea/2']], ['2', ['swea/1', 'swea/2']], ['10', ['swea/1']], ['pccp', ['swea/3']]], '숫자 순, PCCP는 마지막');
assert.deepEqual(shape(groupByWeek(study, 'b')), [['10', ['swea/1']], ['pccp', ['swea/3']]], '고른 사람이 푼 회차만');
assert.deepEqual(problemWeeks(study.problems[1]), ['1', '2'], '다시 푼 회차도 센다');
assert.deepEqual([weekLabel('3'), weekLabel('pccp')], ['3주차', 'PCCP']);
assert.throws(() => parseStudy('<html></html>'), /study bundle/);
assert.throws(() => parseStudy('window.STUDY_DATA = {"problems":1};'), /study bundle/);
assert.equal(safeUrl('javascript:alert(1)'), null);
assert.ok(sourceUrl('a/b c.java').endsWith('/a/b%20c.java'));
assert.equal(seoFor('/algorithm').index, false);
assert.equal(seoFor('/algorithm/swea/1').index, false);
assert.equal(seoFor('/algo').index, true, '기존 /algo는 그대로 검색에 연다');
assert.ok(!sitemapPaths().includes('/algorithm'));
const csp = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers.flatMap(h => h.headers).find(h => h.key === 'Content-Security-Policy').value;
assert.ok(csp.match(/connect-src ([^;]+)/)[1].includes(new URL(STUDY_BUNDLE).origin), 'CSP가 풀이 자료를 막는다');
console.log('Algorithm study passed: weekly and per-person groups, parsing, links, noindex, CSP.');

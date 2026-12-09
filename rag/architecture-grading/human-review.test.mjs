import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

test('independent decisions, missing model results and both error types', t => {
  const dir = mkdtempSync(join(tmpdir(), 'review-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const script = fileURLToPath(new URL('human-review.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], {encoding: 'utf8'});
  const ok = (...args) => {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const form = join(dir, 'form.json'), round = join(dir, 'round');
  const read = file => JSON.parse(readFileSync(file, 'utf8'));
  const write = (file, value) => writeFileSync(file, JSON.stringify(value));
  ok('form', form);
  const items = read(form);
  items[0].answer = '테스트 답안 A';
  items[1].answer = '테스트 답안 B';
  write(form, items);
  ok('prepare', round, form, form);
  const file = name => join(round, name + '.json');
  for (const name of ['review-a','review-b']) {
    const rows = read(file(name));
    assert.equal(rows.length, 2);
    for (const row of rows) row.labels.fill('met');
    const first = rows.find(row => row.question === items[0].id);
    first.labels[0] = name === 'review-a' ? 'alternative' : 'absent';
    first.labels[1] = 'absent';
    write(file(name), rows);
  }
  ok('reconcile', round);
  const consensus = read(file('consensus'));
  assert.equal(consensus[0].labels[0], null);
  assert.notEqual(run('report', round).status, 0);
  consensus[0].labels[0] = 'alternative';
  write(file('consensus'), consensus);
  const model = read(file('model'));
  model[0].met.fill(true);
  model[0].met[0] = false;
  write(file('model'), model);
  const {total} = JSON.parse(ok('report', round));
  assert.equal(total.scored, 1);
  assert.equal(total.exactCases, 0);
  assert.equal(total.humanItems - total.humanAgreed, 1);
  assert.deepEqual([total.rejectedAlternatives,total.alternatives,total.unsupportedGrants,total.absent], [1,1,1,1]);
});

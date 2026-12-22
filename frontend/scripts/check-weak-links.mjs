// 오답노트가 내린 화면으로 보내지 않는지 확인한다: 문제집 주소가 App.tsx에서 다른 곳으로 넘기는 주소면 안 되고, 내린 문제집은 목록에서 뺀다
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const redirected = [...read('../src/App.tsx').matchAll(/<Route path="([^"]+)" element=\{<Navigate /g)].map(m => `/${m[1]}`);
assert.ok(redirected.includes('/ncs'), '넘겨 주는 주소를 읽지 못했다');

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { ACCOUNT_BANKS, RETIRED_BANKS, bankPath, summarizeAccount } = await server.ssrLoadModule('/src/accountRecords.ts');
  for (const bank of ACCOUNT_BANKS) {
    const path = bankPath(bank);
    assert.ok(!redirected.some(r => (r.endsWith('/*') ? path.startsWith(r.slice(0, -1)) : r === path)), `${bank.key}: 내린 주소 ${path}로 보낸다`);
  }
  for (const key of RETIRED_BANKS) assert.ok(ACCOUNT_BANKS.some(b => b.key === key), `${key}: 푼 기록이 계정 집계에서 빠졌다`);
  const { rows, wrong } = summarizeAccount({ ncs: { stats: { x: { c: 0, w: 1, last: 'w', at: 1 } } } });
  assert.deepEqual([rows.length, wrong, rows[0].path], [1, 1, '/weak'], '내린 문제집의 오답은 남아 있어야 한다');
  assert.match(read('../src/pages/WeakPage.tsx'), /s\.banks\.filter\(b => !b\.retired\)/);
} finally {
  await server.close();
}
console.log('Weak note links passed: no bank links to a retired page, retired records are kept.');

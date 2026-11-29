// 서버 검색(GET /api/v1/search)용 문제 색인. 검색 화면(/search)이 찾는 문제은행과 같은 범위의 문제를
// 문제은행 키, 문제 번호, 제목, 검색할 글(문제, 보기, 정답, 해설, 토픽)만 뽑아 백엔드에 넘긴다.
// 서버가 뜰 때 이 파일을 PostgreSQL search_documents 테이블에 넣는다(docs/search.md). 문제은행을 고친 뒤 다시 실행한다.
//   node --import ./scripts/extensionless-loader.mjs scripts/export-search-bank.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { COMPANIES, NCS, allQuestions } from '../src/data/examQuestions.js';

const banks = [...COMPANIES.filter(c => c.ready), NCS];
const clean = s => String(s).replace(/\s+/g, ' ').trim();

const rows = banks.flatMap(bank => allQuestions(bank).map(q => {
  const title = clean(q.q || q.topic || '').slice(0, 200);
  const body = [q.topic, q.ctx, q.code, q.q, ...(q.o || []), q.ans, ...(q.pts || []), q.e]
    .filter(Boolean).map(clean).join('\n');
  if (!q.id || !title) throw new Error(`색인할 수 없는 문제: ${bank.key}:${q.id}`);
  return { bank: bank.key, id: String(q.id), title, body };
}));
const keys = rows.map(r => `${r.bank}:${r.id}`);
if (new Set(keys).size !== keys.length) throw new Error('문제은행 키와 번호가 겹칩니다.');

const path = new URL('../../backend/src/main/resources/search-bank.json', import.meta.url);
const output = JSON.stringify(rows) + '\n';
if (process.argv.includes('--check')) {
  // JSON 안의 줄바꿈은 \n으로 적히므로, Windows 체크아웃에서 붙는 파일 끝 CR만 걸러서 비교한다
  if (readFileSync(path, 'utf8').replace(/\r\n/g, '\n') !== output) throw new Error('search-bank.json을 다시 만들어 주세요.');
  console.log(`search-bank.json 최신 (${rows.length}문제)`);
} else {
  writeFileSync(path, output);
  console.log(`search-bank.json에 ${rows.length}문제를 썼습니다.`);
}

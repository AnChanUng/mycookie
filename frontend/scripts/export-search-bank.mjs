// 서버 검색(GET /api/v1/search)용 색인. 검색 화면(/search)이 찾는 문제은행 문제와 전공노트, 웹노트를
// 종류(question, note, web), 묶음 키, 번호, 제목, 검색할 글, 화면 링크만 뽑아 백엔드에 넘긴다.
// 서버가 뜰 때 이 파일을 PostgreSQL search_documents 테이블에 넣는다(docs/search.md). 문제은행을 고친 뒤 다시 실행한다.
//   node --import ./scripts/extensionless-loader.mjs scripts/export-search-bank.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { COMPANIES, NCS, allQuestions } from '../src/data/examQuestions.js';
import { CS_NOTES } from '../src/data/csNotes.js';
import { WEB_ESSENTIALS } from '../src/data/webEssentials.js';

const banks = [...COMPANIES.filter(c => c.ready), NCS];
// 도우미에 전달할 수 있는 자체 제작 공개 연습 문제집만 선정한다.
const chatbotBanks = new Set(["practical", "java", "spring", "spring-practice", "webnote"]);
const clean = s => String(s).replace(/\s+/g, ' ').trim();

const rows = banks.flatMap(bank => allQuestions(bank).map(q => {
  const title = clean(q.q || q.topic || '').slice(0, 200);
  const body = [q.topic, q.ctx, q.code, q.q, ...(q.o || []), q.ans, ...(q.pts || []), q.e]
    .filter(Boolean).map(clean).join('\n');
  if (!q.id || !title) throw new Error(`색인할 수 없는 문제: ${bank.key}:${q.id}`);
  const row = { kind: 'question', bank: bank.key, id: String(q.id), title, body };
  if (!chatbotBanks.has(bank.key)) return row;
  const studyContext = [q.ctx, q.code, q.q, ...(q.o || []).map((option, i) => (i + 1) + '. ' + option)]
    .filter(Boolean).join('\n');
  const studyAnswer = [Number.isInteger(q.a) ? '정답은 ' + (q.a + 1) + '번입니다.' : q.ans, q.e]
    .filter(Boolean).join('\n\n');
  if (!studyContext || !studyAnswer) throw new Error(`도우미에서 설명할 수 없는 문제: ${bank.key}:${q.id}`);
  return { ...row, studyContext, studyAnswer };
}));

// 노트는 질문과 모범답안을 넣고, 화면의 그 문답으로 바로 가는 링크(#번호)를 단다. 본문은 너무 길지 않게 자른다
const NOTE_BODY = 3000;
const noteRow = (kind, bank, page) => entry => {
  const title = clean(entry.title || entry.question || '').slice(0, 200);
  const body = [entry.question, entry.answer].filter(Boolean).map(s => clean(String(s).replace(/[*`#>]+/g, ''))).join('\n').slice(0, NOTE_BODY);
  if (!entry.id || !title) throw new Error(`색인할 수 없는 노트: ${bank}:${entry.id}`);
  return { kind, bank, id: String(entry.id), title, body, url: `${page}#${entry.id}` };
};
rows.push(
  ...CS_NOTES.flatMap(subject => subject.items.map(noteRow('note', 'notes', '/notes'))),
  ...WEB_ESSENTIALS.items.map(noteRow('web', 'web-essentials', '/web-essentials')),
);
const keys = rows.map(r => `${r.bank}:${r.id}`);
if (new Set(keys).size !== keys.length) throw new Error('묶음 키와 번호가 겹칩니다.');

const path = new URL('../../backend/src/main/resources/search-bank.json', import.meta.url);
const output = JSON.stringify(rows) + '\n';
if (process.argv.includes('--check')) {
  // JSON 안의 줄바꿈은 \n으로 적히므로, Windows 체크아웃에서 붙는 파일 끝 CR만 걸러서 비교한다
  if (readFileSync(path, 'utf8').replace(/\r\n/g, '\n') !== output) throw new Error('search-bank.json을 다시 만들어 주세요.');
  console.log(`search-bank.json 최신 (${rows.length}건)`);
} else {
  writeFileSync(path, output);
  console.log(`search-bank.json에 ${rows.length}건을 썼습니다.`);
}

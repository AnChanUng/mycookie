// 검색 로봇용 정적 HTML. 빌드 뒤(dist) 공개 화면마다 제목, 설명, 본문 글을 담은 HTML을 만든다.
// 사람이 열면 React가 #root를 그대로 다시 그리므로 화면은 같고, 로봇은 자바스크립트 없이도 본문을 읽는다.
//   node --import ./scripts/extensionless-loader.mjs scripts/prerender-seo.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT, PAGES, SITE_NAME, SITE_URL, seoFor, shareImage } from '../src/seo.ts';
import { WEB_ESSENTIALS } from '../src/data/webEssentials.ts';
import { CS_NOTES } from '../src/data/csNotes.ts';
import { STUDY_CARDS, STUDY_CATEGORIES } from '../src/data/techStudyDeck.ts';
import { companyDescription, companyPath, companyTitle, indexedCompanies } from '../src/data/examQuestions.ts';
import { questionPages } from './question-pages.mjs';

const dist = new URL('../dist/', import.meta.url);
const template = readFileSync(new URL('index.html', dist), 'utf8');

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
// 모범답안 마크다운을 문단 · 목록 · 코드로 옮긴다
function answerHtml(md) {
  return String(md || '').split(/\n\s*\n/).map(block => {
    const lines = block.split('\n');
    if (block.startsWith('```')) return `<pre>${esc(lines.filter(l => !l.startsWith('```')).join('\n'))}</pre>`;
    if (lines.every(l => /^\s*([-*]|\d+\.)\s+/.test(l))) return `<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*([-*]|\d+\.)\s+/, ''))}</li>`).join('')}</ul>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}
const questions = questionPages();
const pathOf = new Map(questions.map(q => [q.id, q.path]));
// 허브 본문의 질문 제목은 질문 페이지로 잇는다
const qa = items => items.map(it => `<article><h3>${pathOf.has(it.id) ? `<a href="${pathOf.get(it.id)}">${esc(it.question || it.title)}</a>` : esc(it.question || it.title)}</h3>${answerHtml(it.answerMarkdown || it.answer)}</article>`).join('');
const nav = `<nav><ul>${PAGES.filter(([p]) => seoFor(p).index).map(([p, name]) => `<li><a href="${p}">${esc(name)}</a></li>`).join('')}</ul></nav>`;

const BODY = {
  '/': `<h1>개발자 올인원 학습 플랫폼 마이쿠키</h1>
<p>마이쿠키는 개발자 올인원 학습 플랫폼입니다. 컴공 전공 공부와 웹개발 공부, 백엔드 공부를 무료로 할 수 있습니다. 운영체제, 네트워크, 데이터베이스, 자료구조, 알고리즘 같은 CS 전공 지식을 기술면접 질문과 모범답안으로 정리하고, 기업별 전공필기와 코딩테스트까지 한곳에서 준비할 수 있습니다.</p>
<h2>무엇을 공부할 수 있나요</h2><ul>
<li><a href="/cs">오늘의 CS 5문제</a>: 매일 하나의 컴퓨터공학 개념과 객관식 5문제</li>
<li><a href="/notes">전공노트</a>: 운영체제, 네트워크, 데이터베이스, Java, Spring 면접 정리 ${CS_NOTES.reduce((n, s) => n + s.items.length, 0)}개</li>
<li><a href="/web-essentials">웹 필수지식 ${WEB_ESSENTIALS.items.length}문답</a>: HTTP, REST, 쿠키와 세션, JWT, 트랜잭션, 인덱스 등 웹개발과 백엔드 공부 핵심</li>
<li><a href="/backend-interview">백엔드 면접 총정리</a>: Java, Spring, DB부터 배포와 운영까지 질문과 모범답안, 꼬리질문</li>
<li><a href="/exam">기업별 전공필기</a>와 <a href="/topics">주제별 통합 문제집</a></li>
<li><a href="/duel">실시간 CS 대결</a>과 <a href="/interview">면접 공통질문 연습</a></li></ul>`,
  '/web-essentials': `<h1>웹개발 · 백엔드 공부: 웹 필수지식 ${WEB_ESSENTIALS.items.length}문답</h1><p>${esc(WEB_ESSENTIALS.description)}</p>${qa(WEB_ESSENTIALS.items)}`,
  '/backend-interview': `<h1>백엔드 면접 총정리</h1><p>신입 백엔드 개발자 면접 질문과 모범답안, 꼬리질문을 분야별로 모았습니다.</p>${STUDY_CATEGORIES.map(c => `<section><h2>${esc(c.name)}</h2>${STUDY_CARDS.filter(card => card.category === c.id).map(card => `${qa([card])}${card.followups.map(f => `<h4>${esc(f.question)}</h4>${answerHtml(f.answer)}`).join('')}`).join('')}</section>`).join('')}`,
  '/notes': `<h1>전공노트: 컴퓨터공학 · 백엔드 면접 정리</h1><p>컴퓨터공학 전공 공부와 백엔드 공부에 필요한 핵심 개념을 면접 답변 형태로 정리했습니다.</p>${CS_NOTES.map(s => `<section><h2>${esc(s.title)}</h2>${qa(s.items)}</section>`).join('')}`,
};

// 기업 문제집 본문: 화면 위쪽 소개와 같은 내용(문항 수, 출제 범위, 출처 성격, 과목)을 담는다
function companyBody(c) {
  const sections = Object.values(c.sections || {});
  return `<h1>${esc(companyTitle(c))}</h1><p>${esc(c.meta)}</p><p>${esc(c.lede)}</p>`
    + (c.source ? `<h2>${esc(c.source.label)}</h2><p>${esc(c.source.detail)}</p>` : '')
    + (sections.length ? `<h2>과목 구성</h2><ul>${sections.map(s => `<li>${esc(s.name)}${s.sub ? `: ${esc(s.sub)}` : ''}${s.count ? ` (${s.count}문항)` : ''}</li>`).join('')}</ul>` : '')
    + (c.setsDescription ? `<p>${esc(c.setsDescription)}</p>` : '');
}

function page(path, override) {
  const { title, description, index } = override || seoFor(path);
  const url = SITE_URL + (path === '/' ? '/' : path);
  const base = override?.body || BODY[path] || `<h1>${esc(title.replace(` | ${SITE_NAME}`, ''))}</h1><p>${esc(description)}</p>`;
  // 허브 화면(/exam, /web 등)에는 소속 문제집 링크를 달아 로봇이 따라갈 수 있게 한다
  const children = override ? [] : indexedCompanies().filter(c => companyPath(c).startsWith(`${path}/`));
  const body = base + (children.length ? `<h2>문제집</h2><ul>${children.map(c => `<li><a href="${companyPath(c)}">${esc(companyTitle(c))}</a></li>`).join('')}</ul>` : '');
  let html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(description)}`)
    .replace(/(<meta name="keywords" content=")[^"]*/, `$1${esc(DEFAULT.keywords)}`)
    .replace(/(<meta name="robots" content=")[^"]*/, `$1${index ? 'index, follow' : 'noindex, nofollow'}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(title)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(description)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${esc(title)}`)
    .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${esc(description)}`)
    .replace('<div id="root"></div>', `<div id="root"><main class="seo-static">${body}${nav}</main></div>`);
  if (path === '/cookie-tree') {
    html = html.replaceAll(shareImage('/'), shareImage(path))
      .replace(/(<meta property="og:image:alt" content=")[^"]*/, '$1' + esc(title));
  }
  return html;
}

const paths = ['/', ...PAGES.map(([p]) => p)];
for (const path of paths) {
  const file = path === '/' ? 'index.html' : `${path.slice(1)}.html`;
  writeFileSync(new URL(file, dist), page(path));
}
// 기업 문제집(/exam/cu 등)도 주소마다 HTML을 만든다. 없으면 nginx가 홈 HTML을 내보내 제목과 정규 주소가 홈으로 읽힌다
const companies = indexedCompanies();
for (const c of companies) {
  const path = companyPath(c);
  const file = new URL(`${path.slice(1)}.html`, dist);
  mkdirSync(new URL('.', file), { recursive: true });
  writeFileSync(file, page(path, { title: `${companyTitle(c)} | ${SITE_NAME}`, description: companyDescription(c), index: true, body: companyBody(c) }));
}
// 질문 하나하나(/notes/:id, /web-essentials/:id)도 HTML을 만든다. 같은 과목의 다른 질문으로 이어 로봇과 사람이 따라갈 수 있게 한다
function questionBody(q) {
  const related = questions.filter(o => o.group === q.group && o.id !== q.id).slice(0, 8);
  return `<p><a href="${q.hub}">${esc(q.hubName)}</a> › ${esc(q.subject)}</p><h1>${esc(q.question || q.title)}</h1>`
    + `<h2>모범답안</h2>${answerHtml(q.answer)}`
    + (related.length ? `<h2>${esc(q.subject)} 다른 질문</h2><ul>${related.map(o => `<li><a href="${o.path}">${esc(o.title)}</a></li>`).join('')}</ul>` : '');
}
for (const q of questions) {
  const file = new URL(`${q.path.slice(1)}.html`, dist);
  mkdirSync(new URL('.', file), { recursive: true });
  writeFileSync(file, page(q.path, { title: `${q.pageTitle} | ${SITE_NAME}`, description: q.description, index: true, body: questionBody(q) }));
}
console.log(`검색용 HTML ${paths.length + companies.length + questions.length}개를 만들었습니다(질문 ${questions.length}개 포함).`);

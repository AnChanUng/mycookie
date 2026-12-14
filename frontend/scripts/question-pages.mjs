// 질문 하나하나의 검색용 페이지 목록. prerender-seo.mjs(정적 HTML)와 export-sitemap.mjs(사이트맵)가 같이 쓴다
import { CS_NOTES } from '../src/data/csNotes.ts';
import { WEB_ESSENTIALS } from '../src/data/webEssentials.ts';
import { notePath, questionDescription, questionTitle, webEssentialPath } from '../src/questionSeo.ts';

export function questionPages() {
  const notes = CS_NOTES.flatMap(section => section.items.map(e => ({
    id: e.id, path: notePath(e.id), title: e.title, question: e.question, answer: e.answerMarkdown || e.answer,
    subject: section.title, group: section.id, hub: '/notes', hubName: '전공노트',
  })));
  const web = WEB_ESSENTIALS.items.map(e => ({
    id: e.id, path: webEssentialPath(e.id), title: e.title, question: e.question, answer: e.answerMarkdown || e.answer,
    subject: e.topic, group: e.topic, hub: '/web-essentials', hubName: '웹 필수지식',
  }));
  return [...notes, ...web].map(p => ({
    ...p,
    pageTitle: questionTitle(p.title, p.hub === '/notes' ? p.subject : p.hubName),
    description: questionDescription(p.answer),
  }));
}

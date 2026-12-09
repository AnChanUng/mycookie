// Node.js 18+, no dependencies. Run from any directory.
import { readFileSync } from 'node:fs';


const shared = new Set(['questions.json','grading-notes.json','contract.json']);
const read = name => JSON.parse(readFileSync(new URL(shared.has(name) ? '../../backend/src/main/resources/architecture-grading/' + name : name, import.meta.url), 'utf8'));
const questions = read('questions.json');
const documents = read('references.json');
const version = 1;

function terms(text) {
  const words = text.toLowerCase().match(/[가-힣]+|[a-z0-9]+/g) ?? [];
  return new Set(words.flatMap(word => [word, ...(/^[가-힣]/.test(word)
    ? Array.from({length: word.length - 1}, (_, i) => word.slice(i, i + 2)) : [])]));
}
const indexed = documents.map(doc => ({doc, tokens: terms(doc.label + ' ' + doc.text)}));

function retrieve(answer, candidates) {
  const query = terms(answer);
  const ranked = candidates.map(({doc, tokens}) => {
    let hits = 0;
    for (const token of query) if (tokens.has(token)) hits++;
    return {doc, score: hits / Math.sqrt(Math.max(1, query.size * tokens.size))};
  });
  return ranked.filter(row => row.score > 0).sort((a,b) =>
    b.score - a.score || a.doc.id.localeCompare(b.doc.id));
}

function packet(id, answer, includeExample) {
  const question = questions.find(q => q.id === id && q.version === version);
  if (!question) throw Error('알 수 없는 문항 또는 버전');
  if (!answer.trim()) throw Error('학생 답안을 입력하세요.');
  const candidates = indexed.filter(x => x.doc.questionId === id && x.doc.version === version);
  const references = includeExample ? retrieve(answer, candidates).slice(0, 1).map(x => x.doc) : [];
  return {
    question, references, answer
  };
}

export { read, questions, documents, indexed, retrieve, packet };

// 문제집별 풍부한 해설. 문항 id는 문제집끼리 겹칠 수 있어(c01, d01 등) id가 아니라 문제 문장, 코드, 보기를 합친 값으로 찾는다.
// 각 항목: wrong(오답 보기별 이유, 기존 해설이 이미 보기마다 짚는 문제집은 생략), fix(바로잡은 코드), tips(더 알아 둘 점)
import { PRACTICAL_QUESTIONS } from './practicalQuestions';
import { PRACTICAL_DETAILS } from './practicalDetails';
import { JAVA_QUESTIONS } from './javaQuestions';
import { JAVA_DETAILS } from './javaDetails';
import { SPRING_PRACTICE_QUESTIONS } from './springPracticeQuestions';
import { SPRING_PRACTICE_DETAILS } from './springPracticeDetails';
import { SPRING_QUESTIONS } from './springQuestions';
import { SPRING_DETAILS } from './springDetails';
import { SSAFY_DB_QUESTIONS } from './ssafyDbQuestions';
import { SSAFY_DB_DETAILS } from './ssafyDbDetails';
import { WEB_NOTE_QUESTIONS } from './webNoteQuestions';
import { WEB_NOTE_DETAILS } from './webNoteDetails';
import { CS_NOTE_QUESTIONS } from './csNoteQuestions';
import { CS_NOTE_DETAILS } from './csNoteDetails';
import { AI_CORE_QUESTIONS, AI_CORE_DETAILS } from './aiCoreQuestions';
import { AI_OFFICIAL_QUESTIONS, AI_OFFICIAL_DETAILS } from './aiOfficialQuestions';

// 문제집 key, 문항 목록, 해설 묶음
export const DETAIL_SOURCES = [
  ['practical', PRACTICAL_QUESTIONS, PRACTICAL_DETAILS],
  ['java', JAVA_QUESTIONS, JAVA_DETAILS],
  ['spring-practice', SPRING_PRACTICE_QUESTIONS, SPRING_PRACTICE_DETAILS],
  ['spring', SPRING_QUESTIONS, SPRING_DETAILS],
  ['ssafydb', SSAFY_DB_QUESTIONS, SSAFY_DB_DETAILS],
  ['webnote', WEB_NOTE_QUESTIONS, WEB_NOTE_DETAILS],
  ['csnote', CS_NOTE_QUESTIONS, CS_NOTE_DETAILS],
  ['ai', AI_CORE_QUESTIONS, AI_CORE_DETAILS],
  ['ai-official', AI_OFFICIAL_QUESTIONS, AI_OFFICIAL_DETAILS],
];

// 문장만으로는 겹친다("다음 코드가 출력하는 값은?" 등). 코드와 보기까지 합쳐 문항을 구분한다
const keyOf = q => [q.q, q.code || '', ...(q.o || [])].join('\n---\n');
const byQuestion = new Map();
const addSources = sources => {
  for (const [, questions, details] of sources)
    for (const q of questions) if (details[q.id]) byQuestion.set(keyOf(q), details[q.id]);
};
addSources(DETAIL_SOURCES);

// 기업별 문제집 해설은 양이 많아 따로 불러온다. 불러온 뒤에는 detailFor가 그 해설까지 찾는다
let moreSources = null;
let loading = null;
export const moreDetailsLoaded = () => moreSources !== null;
// 동시에 불러도 한 번만 받는다. 실패하면 기억을 지워 다음에 펼칠 때 다시 시도한다
export const loadMoreDetails = () => (loading ||= import('./companyDetails').then(m => {
  moreSources = m.COMPANY_DETAIL_SOURCES;
  addSources(moreSources);
  return moreSources;
}, error => {
  loading = null;
  throw error;
}));

/** 문항(복사본 포함)에 맞는 풍부한 해설. 없으면 undefined */
export const detailFor = q => (q?.q ? byQuestion.get(keyOf(q)) : undefined);

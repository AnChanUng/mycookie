// 검사용으로 지어낸 작은 예시 자료. 실제 자료가 아니다(실제 자료는 서버에만 있다).
// 화면이 서버 문서를 받아 그리는지 확인할 때 api.get 모의 응답으로 쓴다.
// 문서 모양은 서버 문서와 같다(문서 하나 = 이름 붙은 값 묶음).
const question = (id, category, text, more = {}) => ({ id, category, question: text, answer: `예시 답변입니다. ${text}에 답하는 예시 핵심어 문장.`, ...more });

const CHANUNG_QUESTIONS = [
  question('cu-intro', '인성', '자기소개', { original: true }),
  question('cu-motivation', '인성', '예시 지원 동기 질문'),
  question('cu-project', '자소서꼬리질문', '예시 프로젝트 질문'),
  question('cu-resignation', '인성', '예시 이직 사유 질문'),
  question('cu-last', '인성', '마지막 할말'),
  question('cu-rag', '기술', '예시 개념 질문 하나', { topic: '예시 주제 가' }),
  question('cu-vectordb-concept', '기술', '예시 개념 질문 둘', { topic: '예시 주제 나' }),
  question('cu-chunk-size-concept', '기술', '예시 개념 질문 셋', { topic: '예시 주제 나' }),
];
const INTERVIEW_STAGES = [
  { title: '예시 단계 하나', ids: ['cu-intro', 'cu-motivation'] },
  { title: '예시 단계 둘', ids: ['cu-project', 'pf-sample-1', 'pf-sample-2', 'pf-other-1'] },
  { title: '예시 단계 셋', ids: ['cu-resignation', 'cu-last'] },
];
const PORTFOLIO_GROUPS = [
  { id: 'sample', title: '예시 묶음 하나', questions: [
    { id: 'pf-sample-1', depth: 1, question: '예시 꼬리질문 하나', hint: '예시 준비 포인트 하나' },
    { id: 'pf-sample-2', depth: 2, question: '예시 꼬리질문 둘', hint: '예시 준비 포인트 둘', answer: '예시 꼬리 답변 둘' },
  ] },
  { id: 'other', title: '예시 묶음 둘', questions: [
    { id: 'pf-other-1', depth: 3, question: '예시 꼬리질문 셋', hint: '예시 준비 포인트 셋' },
  ] },
];

const topic = (id, title) => ({ id, title, levels: [1, 2, 3].map(depth => ({ depth, questions: [{ q: `${title} 예시 질문 ${depth}단계`, answer: `${title} 예시 답변 ${depth}단계` }] })) });

const experience = (id, category, org, title, tags) => ({
  id, category, org, title, tags, core: ['예시 핵심 하나', '예시 핵심 둘'],
  situation: `${title} 예시 상황`, role: '예시 역할', why: '예시 선택 이유', actions: [`${title} 예시 행동 하나`, `${title} 예시 행동 둘`],
  result: '예시 결과', lesson: '예시 배운 점', questions: [`${title} 예시 꼬리질문 하나`, `${title} 예시 꼬리질문 둘`, `${title} 예시 꼬리질문 셋`],
  check: [`${title} 예시 확인 내용`], sources: [{ label: '예시 출처', url: `/example/${id}` }],
});

const bankQuestion = (id, sec, text) => ({ id, sec, topic: '예시 주제', q: text, o: ['예시 보기 하나', '예시 보기 둘', '예시 보기 셋', '예시 보기 넷'], a: 0, e: '예시 해설입니다.' });

export const FIXTURES = {
  'interview-answers': { CHANUNG_CATEGORIES: ['인성', '자소서꼬리질문', '기술'], INTERVIEW_STAGES, CHANUNG_QUESTIONS },
  'portfolio-followups': { PORTFOLIO_GROUPS },
  'answer-cores': { ANSWER_CORES: { 'cu-intro': ['예시 핵심어'], 'cu-rag': ['예시 핵심어'], 'cu-vectordb-concept': ['예시 핵심어'] } },
  'interview-snapshots': { versions: [{
    id: 'example_ver1', savedOn: '2026-01-01', description: '예시 보관본',
    categories: ['인성', '자소서꼬리질문', '기술'], stages: INTERVIEW_STAGES, portfolioGroups: PORTFOLIO_GROUPS,
    questions: CHANUNG_QUESTIONS.map(q => (q.id === 'cu-intro' ? { ...q, answer: '예시 보관본 답변입니다.' } : q)),
  }] },
  'portfolio-topics': { PORTFOLIO_TECH_TOPICS: [topic('sample-tech', '예시 기술 하나'), topic('other-tech', '예시 기술 둘')] },
  experiences: {
    EXPERIENCE_CATEGORIES: ['예시 분류 하나', '예시 분류 둘'],
    EXPERIENCES: [
      experience('sample-a', '예시 분류 하나', '예시 조직 가', '예시 경험 하나', ['꼬리표가']),
      experience('sample-b', '예시 분류 하나', '예시 조직 나', '예시 경험 둘', ['꼬리표나']),
      experience('sample-c', '예시 분류 둘', '예시 조직 가', '예시 경험 셋', ['꼬리표다']),
    ],
  },
  'prep-focus': { FOCUS_QUESTIONS: [
    { id: 'focus-1', category: '예시 영역 하나', question: '예시 직무 질문 하나', answer: '예시 직무 답변 하나, 예시 핵심어 포함', cores: ['예시 핵심어'], followup: '예시 꼬리질문' },
    { id: 'focus-2', category: '예시 영역 둘', question: '예시 직무 질문 둘', answer: '예시 직무 답변 둘', cores: ['예시 열쇠말'] },
  ] },
  'prep-company': {
    LOYALTY_CARDS: [
      { id: 'card-1', category: '예시 영역 하나', question: '예시 기업 질문 하나', cores: ['예시 핵심어 하나'], answer: '예시 설명 하나', note: '예시 메모 하나', source: 'https://example.com/one' },
      { id: 'card-2', category: '예시 영역 하나', question: '예시 기업 질문 둘', cores: ['예시 핵심어 둘'], answer: '예시 설명 둘', note: '예시 메모 둘', source: 'https://example.com/two' },
      { id: 'card-3', category: '예시 영역 둘', question: '예시 기업 질문 셋', cores: ['예시 핵심어 셋'], answer: '예시 설명 셋', note: '예시 메모 셋', source: 'https://example.com/three' },
    ],
    REVIEW_CARDS: [{ question: '예시 후기 질문', cores: '예시 후기 핵심어', answer: '예시 후기 답변' }],
  },
  'prep-plan': {
    WOORIFIS_META: { submitted: '예시 제출 안내', keyline: '예시 한 줄 소개', certs: ['예시 자격 하나', '예시 자격 둘'], updated: '2026-01-01' },
    WOORIFIS_SECTIONS: [{ id: 'project', label: '예시 경력' }, { id: 'essay', label: '예시 문항' }, { id: 'cs', label: '예시 CS' }, { id: 'pt', label: '예시 발표' }],
    PROJECT_TOPICS: [
      { id: 'topic-1', org: '예시 조직', title: '예시 경력 주제 하나', cores: ['예시 핵심어'], check: '예시 확인', questions: [
        { d: 1, q: '예시 첫 질문', a: '예시 첫 답변', tip: '예시 준비 메모' }, { d: 2, q: '예시 꼬리 질문 둘', a: '예시 꼬리 답변 둘' }, { d: 3, q: '예시 꼬리 질문 셋', a: '예시 꼬리 답변 셋' },
      ] },
      { id: 'topic-2', org: '예시 조직', title: '예시 경력 주제 둘', cores: ['예시 핵심어'], check: '예시 확인', questions: [{ d: 1, q: '예시 둘째 주제 질문', a: '예시 둘째 주제 답변' }] },
    ],
    ESSAY_QUESTIONS: [
      { id: 'essay-1', category: '예시 종류 하나', q: '예시 문항 질문 하나', cores: ['예시 핵심어'], a: '예시 문항 답변 하나', followups: [{ q: '예시 문항 꼬리질문', a: '예시 문항 꼬리 답변' }] },
      { id: 'essay-2', category: '예시 종류 둘', q: '예시 문항 질문 둘', cores: ['예시 핵심어'], a: '예시 문항 답변 둘', followups: [] },
    ],
    CS_QUESTIONS: [
      { id: 'cs-1', area: '예시 영역 가', q: '예시 CS 질문 하나', cores: ['예시 핵심어'], a: '예시 CS 답변 하나' },
      { id: 'cs-2', area: '예시 영역 나', q: '예시 CS 질문 둘', cores: ['예시 열쇠말'], a: '예시 CS 답변 둘' },
    ],
    PT_PLAN: {
      total: '예시 5분', tips: ['예시 발표 요령'],
      slides: [{ no: 1, title: '예시 장 하나', time: '0:00', seconds: 120, point: '예시 요점 하나', script: '예시 대본 하나' }, { no: 2, title: '예시 장 둘', time: '2:00', seconds: 180, point: '예시 요점 둘', script: '예시 대본 둘' }],
      after: [{ q: '예시 발표 뒤 질문', a: '예시 발표 뒤 답변' }],
    },
    WOORIFIS_COUNTS: { project: 4, essay: 3, cs: 2, pt: 3 },
  },
  'prep-plan-depth': { CS_DEPTH: {
    'cs-1': [{ q: '예시 CS 둘째 단계 질문', a: '예시 CS 둘째 단계 답변' }, { q: '예시 CS 셋째 단계 질문', a: '예시 CS 셋째 단계 답변' }],
    'cs-2': [{ q: '예시 CS 다른 둘째 단계 질문', a: '예시 CS 다른 둘째 단계 답변' }, { q: '예시 CS 다른 셋째 단계 질문', a: '예시 CS 다른 셋째 단계 답변' }],
  } },
  'others-interviews': {
    INTERVIEW_TRACKS: [{ id: 'sample', name: '예시 자료 가', subtitle: '예시 설명 가', file: '예시 파일 가' }, { id: 'aws', name: '예시 자료 나', subtitle: '예시 설명 나', file: '예시 파일 나' }],
    TECHNICAL_INTERVIEW: [
      { id: 'aws-01-01', source: 'aws', section: 1, page: 1, category: '예시 주제 하나', question: '예시 기술 질문 하나', kind: 'concept', answer: '예시 기술 답변 하나', followUps: [['예시 꼬리질문 하나', '예시 꼬리 답변 하나']] },
      { id: 'aws-01-02', source: 'aws', section: 1, page: 1, category: '예시 주제 하나', question: '예시 기술 질문 둘', kind: 'concept', answer: '예시 기술 답변 둘', followUps: [['예시 꼬리질문 둘', '예시 꼬리 답변 둘']] },
      { id: 'aws-02-01', source: 'aws', section: 2, page: 2, category: '예시 주제 둘', question: '예시 기술 질문 셋', kind: 'reverse', answer: '예시 기술 답변 셋', followUps: [['예시 꼬리질문 셋', '예시 꼬리 답변 셋']] },
      { id: 'sample-01-01', source: 'sample', section: 1, category: '예시 주제 셋', question: '예시 경험 질문', kind: 'experience', answer: '예시 경험 답변 [예시 자리]', followUps: [['예시 꼬리질문 넷', '예시 꼬리 답변 넷']] },
    ],
    INTERVIEW_REFERENCES: [['예시 참고 문서', 'https://example.com/reference']],
  },
  'private-banks': [
    { key: 'sample', name: '예시 묶음', desc: '예시 묶음 설명', banks: [
      { key: 'one', abbr: 'EX1', name: '예시 문제집 하나', meta: '예시 2문제', ready: true, minutes: 10, source: { kind: 'recall', label: '예시 출처' }, lede: '예시 문제집 안내',
        sections: { a: { name: '예시 과목', short: '예시', sub: '예시 범위', count: 2 } },
        questions: [bankQuestion('q1', 'a', '예시 문제 하나'), bankQuestion('q2', 'a', '예시 문제 둘')] },
      { key: 'two', abbr: 'EX2', name: '예시 문제집 둘', meta: '예시 1문제', ready: true, minutes: 5, lede: '예시 문제집 안내',
        sections: { a: { name: '예시 과목', short: '예시', sub: '예시 범위', count: 1 } },
        questions: [bankQuestion('q1', 'a', '예시 문제 셋')] },
    ] },
  ],
};

export const privateUrl = key => (key === 'private-banks' ? '/private/bank-data' : `/private/docs/${key}`);
const failure = (status, error) => Object.assign(new Error(String(status)), { response: { status, data: { code: 'EXAMPLE', error } } });

/**
 * api.get을 서버 흉내로 바꾼다. 비공개 자료 주소에는 docs의 자료를 주고, 그 밖의 주소는 other(url, options)가 답한다.
 * 돌려주는 값: { docs(바꿔 끼울 수 있다), calls(부른 주소), deny(key, 상태, 문구), allow(key) }
 * docs에 없는 문서는 서버에 아직 없는 것(data: null)으로 답한다
 */
export function mockPrivateApi(api, docs = FIXTURES, other = async () => ({ data: {} })) {
  const state = { docs: { ...docs }, calls: [], denied: new Map() };
  const byUrl = url => Object.keys(FIXTURES).find(key => privateUrl(key) === url);
  api.get = async (url, options) => {
    const key = byUrl(url);
    if (!key) return other(url, options);
    state.calls.push(url);
    if (state.denied.has(key)) throw failure(...state.denied.get(key));
    return { data: { data: state.docs[key] ?? null, updatedAt: state.docs[key] ? '2026-01-01T00:00:00Z' : null } };
  };
  state.deny = (key, status = 403, error = '예시 권한 없음 문구') => state.denied.set(key, [status, error]);
  state.allow = key => state.denied.delete(key);
  return state;
}

/** 서버 응답을 받아 화면이 다시 그려질 때까지 잠깐 기다린다 */
export async function settle(act, rounds = 3) {
  for (let i = 0; i < rounds; i++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
}

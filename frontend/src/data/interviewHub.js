// 면접 준비 화면(소유자 전용) 자료 정리. 기술 질문(화면 코드), 이력서 꼬리질문(서버에 저장한 자료),
// 인성 질문(화면 코드의 공식 질문)을 탭별 카드로 묶는다. 화면 없이 돌아가는 순수 함수만 둔다.

// 기술 카테고리
export const TECH_CATEGORIES = [
  { id: 'java', name: 'Java' },
  { id: 'spring', name: 'Spring' },
  { id: 'jpa', name: 'JPA' },
  { id: 'db', name: 'DB' },
  { id: 'network', name: '네트워크' },
  { id: 'os', name: 'OS' },
  { id: 'infra', name: '인프라/클라우드' },
  { id: 'algorithm', name: '자료구조/알고리즘' },
  { id: 'security', name: '보안' },
  { id: 'language', name: '언어 기초' },
  { id: 'node', name: 'Node.js' },
  { id: 'python', name: 'Python' },
  { id: 'patterns', name: '디자인 패턴' },
  { id: 'testing', name: '테스트' },
  { id: 'container', name: '컨테이너' },
  { id: 'devops', name: 'DevOps' },
  { id: 'troubleshooting', name: '장애 대응' },
  { id: 'backend', name: '기타 백엔드' },
];
export const RESUME_CATEGORY = { id: 'resume', name: '이력서/포트폴리오' };
export const PERSONAL_CATEGORY = { id: 'personal', name: '인성' };
export const ALL_CATEGORIES = [...TECH_CATEGORIES, RESUME_CATEGORY, PERSONAL_CATEGORY];
export const categoryName = id => ALL_CATEGORIES.find(c => c.id === id)?.name || id;

// 꼬리질문 단계. 대표 질문(1단계)에서 시작해 한 단계씩 깊어진다
export const DEPTHS = {
  1: '개념과 동작 원리',
  2: '선택 이유와 트레이드오프',
  3: '한계와 검증',
};
export const depthName = depth => (DEPTHS[depth] ? `Depth ${depth} · ${DEPTHS[depth]}` : '');

const RULES = [
  ['spring', /spring|스프링|\bjpa\b|hibernate|하이버네이트|@transactional|영속성|\bbean\b|빈 생명주기|\baop\b|\bioc\b|의존성 주입|\bmvc\b|querydsl|n\+1|dispatcher|인터셉터|interceptor/i],
  ['java', /java|자바|\bjvm\b|가비지|\bgc\b|hashmap|컬렉션|제네릭|generic|람다|lambda|stream api|equals|hashcode|불변 객체|immutable|가상 스레드|virtual thread|completablefuture|synchronized|volatile|직렬화/i],
  ['db', /\bdb\b|database|데이터베이스|\bsql|인덱스|\bindex|트랜잭션|transaction|격리 수준|isolation|정규화|postgres|mysql|oracle|tibero|티베로|redis|레디스|쿼리|query|커넥션 풀|connection pool|hikari|샤딩|sharding|레플리카|replica|nosql|mvcc|b-?tree|조인|\bjoin\b|실행 계획/i],
  ['network', /http|\btcp|\budp|\bdns\b|네트워크|network|\brest|cors|쿠키|cookie|세션|session|\bjwt\b|oauth|\btls\b|\bssl\b|\bsse\b|websocket|웹소켓|\bosi\b|로드\s?밸런|load balanc|프록시|proxy|패킷|핸드셰이크|handshake/i],
  ['os', /운영체제|\bos\b|프로세스|process|스레드|thread|가상 메모리|메모리|memory|페이징|paging|데드락|deadlock|교착|스케줄링|scheduling|컨텍스트 스위칭|context switch|뮤텍스|mutex|세마포어|semaphore|인터럽트|interrupt|시스템 콜|system call|커널|kernel/i],
  ['infra', /docker|도커|컨테이너|container|ci\/cd|\bci\b|\bcd\b|배포|deploy|홈서버|온프레미스|nginx|kafka|카프카|모니터링|monitoring|grafana|prometheus|loki|백업|backup|\baws\b|클라우드|cloud|\bs3\b|k8s|쿠버네티스|kubernetes|linux|리눅스|github actions|장애 알림|로그 수집/i],
];

/** 제목을 먼저 보고, 못 정하면 질문 글로 다시 본다. 둘 다 아니면 fallback(기본: 기타 백엔드) */
export function classify(title = '', text = '', fallback = 'backend') {
  for (const source of [title, text]) {
    const hit = RULES.find(([, re]) => re.test(source));
    if (hit) return hit[0];
  }
  return fallback;
}

// 예전 이력서 면접 자료(tech-interview)에서 이력서와 포트폴리오에 적은 경험 주제.
// 새 이력서 꼬리질문 자료(resume-deck)를 올리기 전까지만 이 주제들을 이력서 탭에 보여 준다
export const RESUME_TOPICS = new Set([
  'DB 접속정보 자동 암호화와 배치 성능 개선',
  '고객사 DB 환경 재현 시스템',
  'ETL 엔진의 AWS S3 적재 기능',
  '제품 기술 이슈 300건 대응',
  'RAG 근거 검색 정확도 개선(2단계 검색과 재정렬)',
  'HikariCP 커넥션 풀 고갈과 조회 지연 개선',
  'SSE 실시간 채팅 최적화',
  '클라우드에서 온프레미스 홈서버로 이전',
  '3-2-1 백업과 복구 체계',
  'PR 위험도 기반 CI/CD',
  'AI 기반 장애 감지와 알림',
  '나의쿠키 기술 선택과 설계 판단',
]);

const isConcept = q => q.id === 'cu-rag' || q.id.endsWith('-concept');
const text = value => (typeof value === 'string' ? value.trim() : '');
const list = value => (Array.isArray(value) ? value.filter(v => typeof v === 'string' && v.trim()) : []);

/**
 * 카드 하나 = 대표 질문 하나 + 꼬리질문 여러 개.
 * { id, category, topic, question, answer, format, note, intent, points, depth, followups: [{ id, depth, question, answer, format, note, intent, points }] }
 * format: 'markdown'(공식 질문의 모범답변), 'original'(내가 쓴 원문), 'lines'(줄마다 한 문단)
 */
const collaborationQuestions = [
  ['review', '코드 리뷰에서 의견이 나뉘면 어떻게 합의하나요?', '실제 리뷰 하나를 골라 양쪽이 우려했던 점, 비교한 예시나 테스트, 최종 결정과 그 이유를 설명해 보세요.'],
  ['proposal', '팀에 새로운 기술 도입을 제안한다면 어떤 근거를 준비하나요?', '해결할 문제와 성공 기준을 먼저 정하고, 작은 실험으로 얻은 결과와 도입 후 관리 비용을 함께 설명해 보세요.'],
  ['delay', '맡은 기능의 일정이 밀릴 것 같다면 언제 무엇을 공유하나요?', '지연을 알아차린 신호, 영향을 받는 작업, 범위 조정이나 도움 요청 중 선택한 방법을 순서대로 설명해 보세요.'],
  ['conflict', '팀원과 우선순위가 달랐던 경험을 설명해 주세요.', '각자가 중요하게 본 제약과 합의한 기준을 짚고, 협업 방식이 이후 어떻게 달라졌는지 말해 보세요.'],
  ['language-choice', '코딩 테스트에서 그 언어를 선택한 이유는 무엇인가요?', '실제로 자주 쓰는 자료구조와 디버깅 경험을 예로 들고, 다른 언어와 비교해 어떤 실수를 줄일 수 있었는지 설명해 보세요.'],
  ['product', '직접 만든 프로젝트를 유료 서비스로 운영한다면 무엇부터 확인하겠어요?', '대상 사용자, 해결하는 문제, 지불 의사를 확인할 방법을 설명하고 운영 비용도 함께 고려해 보세요.'],
  ['learning', '처음 접한 기술을 프로젝트에 적용할 수 있을 만큼 어떻게 익히나요?', '최근 배운 기술 하나를 골라 문서로 확인한 내용, 직접 만든 작은 예제, 실제 적용 전에 검증한 조건을 말해 보세요.'],
].map(([id, question, answer]) => ({ id: 'practice-' + id, question, answer }));

/** 화면 코드에 있는 공식 질문 중 인성 질문. 편집 문서(edits)의 수정, 삭제, 직접 추가를 반영한다.
 *  AI 개념과 자소서 꼬리질문은 기술 질문과 이력서 꼬리질문으로 대신해 넣지 않는다 */
export function chanungCards(questions, edits = []) {
  const saved = new Map(edits.filter(r => r && typeof r.id === 'string').map(r => [r.id, r]));
  const cards = [];
  for (const raw of [...questions, ...collaborationQuestions]) {
    if (isConcept(raw) || raw.category === '자소서꼬리질문') continue;
    const row = saved.get(raw.id);
    if (row?.deleted) continue;
    const q = row ? { ...raw, question: row.question, answer: row.answer } : raw;
    cards.push({
      id: q.id, category: 'personal', topic: '인성', question: q.question, answer: text(q.answer),
      format: q.original ? 'original' : 'markdown', note: text(q.note), followups: [],
    });
  }
  for (const row of edits) {
    if (!row?.added || row.deleted) continue;
    cards.push({ id: row.id, category: classify('', `${row.question} ${row.answer}`, 'personal'), topic: '직접 추가',
      question: row.question, answer: text(row.answer), format: 'original', note: '', followups: [] });
  }
  return cards;
}

/**
 * 질문 모음(주제 → 단계 → 질문). 주제마다 한 카드를 만들고, 가장 낮은 단계의 첫 질문을 대표로 둔다.
 * place(topic): 카테고리 id를 돌려준다(null이면 뺀다). id는 문서 키를 앞에 붙여 다른 모음과 겹치지 않게 한다
 */
export function topicCards(doc, topics, place) {
  if (!Array.isArray(topics)) return [];
  return topics.filter(t => t && typeof t.id === 'string' && typeof t.title === 'string' && Array.isArray(t.levels)).flatMap(t => {
    const qs = [...t.levels].filter(l => l && Number.isFinite(l.depth)).sort((a, b) => a.depth - b.depth)
      .flatMap(l => (Array.isArray(l.questions) ? l.questions : []).map((q, i) => ({
        id: `${doc}:${t.id}-${l.depth}-${i}`, depth: l.depth, question: text(q?.q),
        answer: text(q?.answer), format: q?.format === 'markdown' ? 'markdown' : 'lines', intent: text(q?.intent), points: list(q?.points), note: text(q?.note),
      })))
      .filter(q => q.question);
    const category = place(t, qs);
    if (!qs.length || !category) return [];
    const [first, ...followups] = qs;
    return [{ ...first, category, topic: t.title.trim(), source: text(t.source), followups }];
  });
}

/**
 * 전체 카드.
 * techTopics: 화면 코드의 기술 질문(카테고리를 주제마다 적어 둔다)
 * docs['resume-deck']: 이력서와 포트폴리오 기준 꼬리질문(서버). 없으면 예전 자료(tech-interview)의 이력서 주제를 쓴다
 */
export function buildCards({ questions = [], edits = [], docs = {}, techTopics = [], portfolioTopics = [] }) {
  const deck = Array.isArray(docs['resume-deck']) && docs['resume-deck'].length ? docs['resume-deck'] : null;
  const resume = deck
    ? topicCards('resume-deck', deck, () => 'resume')
    : topicCards('tech-interview', docs['tech-interview'], t => (RESUME_TOPICS.has(t.title.trim()) ? 'resume' : null));
  const tech = topicCards('tech', techTopics, t => (TECH_CATEGORIES.some(c => c.id === t.category) ? t.category : classify(t.title)));
  const portfolioTech = topicCards('portfolio-tech', portfolioTopics, () => 'resume');
  return [...tech, ...portfolioTech, ...resume, ...chanungCards(questions, edits)];
}

// 학습 기록 조회에는 원래 카드 ID를 유지하고, 연습 화면에는 Depth 1~3만 표시한다.
export function practiceCards(cards) {
  return cards
    .filter(card => card.depth == null || depthName(card.depth))
    .map(card => ({
      ...card,
      depth: card.depth ?? (card.category === 'personal' ? undefined : 1),
      followups: card.followups.filter(question => depthName(question.depth)),
    }));
}

/** 카테고리별 카드 수 */
export function countByCategory(cards) {
  const counts = Object.fromEntries(ALL_CATEGORIES.map(c => [c.id, 0]));
  for (const card of cards) counts[card.category] = (counts[card.category] || 0) + 1;
  return counts;
}

/** 탭(all = 기술 전체)과 검색어, 완료 숨기기로 보이는 카드를 고른다 */
export function filterCards(cards, { tab = 'all', query = '', hideDone = false, completed = [] } = {}) {
  const techIds = new Set(TECH_CATEGORIES.map(c => c.id));
  const done = new Set(completed);
  const q = query.trim().toLowerCase();
  return cards.filter(card => (tab === 'all' ? techIds.has(card.category) : card.category === tab)
    && (!hideDone || !done.has(card.id))
    && (!q || [card.question, card.topic, ...card.followups.map(f => f.question)].some(v => v?.toLowerCase().includes(q))));
}

/** 하나씩 보기: 대표 질문 다음에 꼬리질문을 차례로 펼친 한 장씩의 목록 */
export function focusDeck(cards) {
  return cards.flatMap(card => [
    { ...card, cardId: card.id, followupIndex: 0 },
    ...card.followups.map((f, i) => ({ ...f, category: card.category, topic: card.topic, cardId: card.id, followupIndex: i + 1, parent: card.question })),
  ]);
}

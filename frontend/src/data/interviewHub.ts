// 면접 준비 화면(소유자 전용) 자료 정리. 기술 질문(화면 코드), 이력서 꼬리질문(서버에 저장한 자료),
// 인성 질문(화면 코드의 공식 질문)을 탭별 카드로 묶는다. 화면 없이 돌아가는 순수 함수만 둔다.

// 핵심 주제는 하나의 카테고리에만 표시한다.
export const TECH_CATEGORIES = [
  { id: 'java', name: 'Java' },
  { id: 'spring', name: 'Spring' },
  { id: 'jpa', name: 'JPA / ORM' },
  { id: 'db', name: '데이터베이스' },
  { id: 'algorithm', name: '자료구조 / 알고리즘' },
  { id: 'os', name: '운영체제' },
  { id: 'network', name: '네트워크' },
  { id: 'web', name: '웹 / API' },
  { id: 'security', name: '인증 / 보안' },
  { id: 'cache', name: '캐시 / Redis' },
  { id: 'messaging', name: '메시징 / Kafka' },
  { id: 'design', name: '시스템 / 소프트웨어 설계' },
  { id: 'testing', name: '테스트' },
  { id: 'infra', name: '인프라 / 배포' },
  { id: 'ops', name: '운영 / 장애 대응' },
  { id: 'data', name: '데이터 처리' },
  { id: 'ai', name: 'AI / LLM' },
];
// 세부 카테고리 ID와 기존 주소는 유지하면서 상위 분류로 탐색한다.
export const TECH_GROUPS = [
  { id: 'cs', name: 'CS', categories: ['algorithm', 'os', 'network', 'design'] },
  { id: 'java', name: 'Java', categories: ['java'] },
  { id: 'spring-jpa', name: 'Spring / JPA', categories: ['spring', 'jpa'] },
  { id: 'database', name: 'DB', categories: ['db', 'cache', 'data'] },
  { id: 'backend', name: '백엔드 / 운영', categories: ['web', 'security', 'messaging', 'testing', 'infra', 'ops'] },
  { id: 'ai', name: 'AI / LLM', categories: ['ai'] },
];
export const techGroupFor = id => TECH_GROUPS.find(g => g.id === id || g.categories.includes(id));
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
export const depthName = depth => (DEPTHS[depth] ? `Depth ${depth}, ${DEPTHS[depth]}` : '');

// 두괄식 답변 템플릿: 결론 먼저, 상황과 어려움, 행동과 결과 순서. 누구나 쓰는 일반 양식이라 화면 코드에 둔다(개인 답변은 넣지 않는다)
export const ANSWER_TEMPLATE = [
  ['결론', '힘들었던 경험은 **○○입니다.**'],
  ['상황과 어려움', '인턴십에서 XX 업무를 하며 △△가 어려웠습니다.'],
  ['행동과 결과', '저는 □□로 개선했고, 그 결과 ○○를 얻었습니다.'],
];
// 두 가지로 나눠 답하는 템플릿: 몇 가지인지 먼저 말하고, 하나씩 결론부터 말한 뒤 묶어서 맺는다
export const TWO_POINT_TEMPLATE = [
  ['예고', '**두 가지로 답변드리겠습니다.**'],
  ['첫째', '첫째, **○○입니다.** △△에서 □□를 했고, 그 결과 ○○를 얻었습니다.'],
  ['둘째', '둘째, **○○입니다.** △△에서 □□를 했고, 그 결과 ○○를 얻었습니다.'],
  ['맺음', '이 두 가지를 바탕으로 ○○에 기여하겠습니다.'],
];
// 두괄식 첫 문장을 여는 세 가지 방식. 일반형은 노력과 결과를 한 문장에, 재정의는 키워드의 내 정의로 시작,
// 구체화는 상황 한 줄 뒤 첫째, 둘째로 행동을 나눈다
export const LEAD_GENERAL_TEMPLATE = [
  ['노력과 결과', '○○ 당시 **△△를 위해 □□하는 노력을 했기에**, ◇◇를 해내며 ○○ 달성에 기여할 수 있었습니다.'],
];
export const LEAD_REDEFINE_TEMPLATE = [
  ['나의 정의', '**제가 생각하는 ○○이란 △△라고 생각합니다.**'],
  ['근거와 결과', '이러한 노력으로 □□ 당시 ◇◇하며 ○○ 성과를 얻을 수 있었습니다.'],
];
export const LEAD_CONCRETE_TEMPLATE = [
  ['상황', '□□ 당시, △△ 상황에서'],
  ['첫째', '첫째, **○○라는 생각으로** □□했고'],
  ['둘째', '둘째, ◇◇를 반영해 **△△를 실행할 수 있었습니다.**'],
  ['결과', '이를 통해 ○○ 성과를 얻었습니다.'],
];
export type AnswerTemplateDef = { id: string; name: string; lines: string[][]; edited?: boolean };
export const ANSWER_TEMPLATES: AnswerTemplateDef[] = [
  { id: 'lead', name: '두괄식', lines: ANSWER_TEMPLATE },
  { id: 'two', name: '두 가지', lines: TWO_POINT_TEMPLATE },
  { id: 'lead-general', name: '두괄식 일반형', lines: LEAD_GENERAL_TEMPLATE },
  { id: 'lead-redefine', name: '두괄식 재정의', lines: LEAD_REDEFINE_TEMPLATE },
  { id: 'lead-concrete', name: '두괄식 구체화', lines: LEAD_CONCRETE_TEMPLATE },
];

/** 서버에 저장한 고친 템플릿({ [id]: [[라벨, 문장], ...] })을 기본 템플릿 위에 덮는다. 모양이 틀린 값은 버린다 */
export function mergeAnswerTemplates(saved): AnswerTemplateDef[] {
  const custom = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  return ANSWER_TEMPLATES.map(t => {
    const lines = custom[t.id];
    const ok = Array.isArray(lines) && lines.length > 0 && lines.every(l => Array.isArray(l) && l.length === 2 && l.every(v => typeof v === 'string'));
    return ok ? { ...t, lines, edited: true } : t;
  });
}
/** 고치는 칸의 글: 한 줄에 "라벨: 문장" */
export const templateToText = lines => lines.map(([label, line]) => `${label}: ${line}`).join('\n');
/** 고친 글을 줄 목록으로. 콜론이 없는 줄은 라벨 없이 문장만 둔다. 빈 줄은 뺀다 */
export const textToTemplate = text => text.split('\n').map(s => s.trim()).filter(Boolean).map(s => {
  const i = s.indexOf(':');
  return i > 0 && i <= 20 ? [s.slice(0, i).trim(), s.slice(i + 1).trim()] : ['', s];
});

/** 답변 칸에 넣는 글. 직접 쓴 답은 적은 그대로 보여 주므로 굵게 표시(**)는 뺀다 */
export const answerTemplateText = (id = 'lead', templates = ANSWER_TEMPLATES) => (templates.find(t => t.id === id) || templates[0]).lines.map(([, line]) => line.replaceAll('**', '')).join('\n');

const RULES: [string, RegExp][] = [
  ['ai', /\bai\b|\bllm\b|\brag\b|\bmcp\b|파인\s?튜닝|미세\s?조정|fine[- ]?tun|머신\s?러닝|machine learning|딥\s?러닝|deep learning|임베딩|embedding|벡터\s?(?:db|데이터베이스)|vector (?:db|database)|트랜스포머|\btransformer\b|프롬프트|\bprompt\b|환각|hallucination|컨텍스트 윈도우|context window/i],
  ['jpa', /\bjpa\b|\borm\b|hibernate|하이버네이트|영속성|querydsl|n\+1/i],
  ['cache', /redis|레디스|캐시 전략|cache.aside|분산 락/i],
  ['messaging', /kafka|카프카|메시징|컨슈머|프로듀서|outbox|메시지 큐/i],
  ['ops', /모니터링|monitoring|grafana|prometheus|loki|백업|backup|장애 대응|장애 알림|로그 수집|부하 테스트/i],
  ['testing', /\btest\b|테스트|testcontainers/i],
  ['security', /인증|인가|보안|암호화|\bjwt\b|oauth|\boidc\b|csrf|\bxss\b|sql injection|세션|session|쿠키|cookie/i],
  ['data', /직렬화|역직렬화|serialization|\betl\b|배치 적재|객체 스토리지|\bs3\b|데이터 처리/i],
  ['spring', /spring|스프링|@transactional|\bbean\b|빈 생명주기|\baop\b|\bioc\b|의존성 주입|\bmvc\b|dispatcher|인터셉터|interceptor/i],
  ['java', /java|자바|\bjvm\b|가비지|\bgc\b|hashmap|컬렉션|제네릭|generic|람다|lambda|stream api|equals|hashcode|불변 객체|immutable|가상 스레드|virtual thread|completablefuture|synchronized|volatile/i],
  ['db', /\bdb\b|database|데이터베이스|\bsql|인덱스|\bindex|트랜잭션|transaction|격리 수준|isolation|정규화|postgres|mysql|oracle|tibero|티베로|쿼리|query|커넥션 풀|connection pool|hikari|샤딩|sharding|레플리카|replica|nosql|mvcc|b-?tree|조인|\bjoin\b|실행 계획/i],
  ['web', /cors|\brest|\bapi\b|\bsse\b|websocket|웹소켓|페이지네이션/i],
  ['network', /http|\btcp|\budp|\bdns\b|네트워크|network|\btls\b|\bssl\b|\bosi\b|패킷|핸드셰이크|handshake/i],
  ['os', /운영체제|\bos\b|프로세스|process|스레드|thread|가상 메모리|메모리|memory|페이징|paging|데드락|deadlock|교착|스케줄링|scheduling|컨텍스트 스위칭|context switch|뮤텍스|mutex|세마포어|semaphore|인터럽트|interrupt|시스템 콜|system call|커널|kernel/i],
  ['infra', /docker|도커|컨테이너|container|ci\/cd|\bci\b|\bcd\b|배포|deploy|홈서버|온프레미스|nginx|\baws\b|클라우드|cloud|k8s|쿠버네티스|kubernetes|linux|리눅스|github actions|로드\s?밸런|load balanc|프록시|proxy/i],
  ['design', /도메인 설계|시스템 설계|소프트웨어 설계|객체지향|solid|멱등|마이크로서비스|모놀리식|서킷 브레이커/i],
  ['algorithm', /자료구조|알고리즘|복잡도|\bstack\b|\bqueue\b|\bheap\b/i],
];

/** 제목을 먼저 보고, 못 정하면 질문 글로 다시 본다. 둘 다 아니면 fallback(기본: null, 카드에서 뺀다) */
export function classify(title = '', text = '', fallback = null) {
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
  '마이쿠키 기술 선택과 설계 판단',
]);

const isConcept = q => q.id === 'cu-rag' || q.id.endsWith('-concept');
const text = value => (typeof value === 'string' ? value.trim() : '');
const list = value => (Array.isArray(value) ? value.filter(v => typeof v === 'string' && v.trim()) : []);

// 소유자 자료의 선택적인 경험별 기술 스택. 문항과 학습 ID에는 영향을 주지 않는다.
export function experienceStacks(topics) {
  const rows = new Map<string, Set<string>>();
  for (const topic of Array.isArray(topics) ? topics : []) {
    const name = text(topic?.experienceStack?.name);
    const technologies = list(topic?.experienceStack?.technologies).map(text);
    if (!name || !technologies.length) continue;
    if (!rows.has(name)) rows.set(name, new Set());
    for (const technology of technologies) rows.get(name).add(technology);
  }
  return [...rows].map(([name, technologies]) => ({ name, technologies: [...technologies] }));
}

/**
 * 카드 하나 = 대표 질문 하나 + 꼬리질문 여러 개.
 * { id, category, topic, question, answer, format, note, intent, points, depth, followups: [{ id, depth, question, answer, format, note, intent, points }] }
 * format: 'markdown'(공식 질문의 모범답변), 'original'(내가 쓴 원문), 'lines'(줄마다 한 문단)
 */
// 인성은 어느 회사에서나 나오는 핵심 9개만 둔다. 공식 질문 중 남길 것과, 답의 뼈대만 적어 둔 질문
const PERSONAL_KEEP = ['cu-intro', 'cu-resignation', 'cu-last'];
const coreQuestions = [
  ['motivation', '회사 지원 동기', '- 회사가 지금 풀고 있는 문제 하나(직접 써 본 서비스나 기사)\n- 그 문제와 맞닿은 내 경험 하나\n- 입사하면 그 경험으로 맡고 싶은 일\n\n같은 업계 다른 회사와 무엇이 다른지 한 문장으로 말할 수 있어야 해요.'],
  ['weakness', '본인의 단점은 무엇인가요?', '- 실제 단점 하나(일하는 방식에 관한 것)\n- 최근 그 단점 때문에 생긴 일\n- 그 뒤 정한 기준이나 습관\n- 기준을 적용해 달라진 결과\n\n단점을 말하면 "그럼 이럴 땐 어떻게 하냐"는 꼬리질문이 바로 붙어요. 고친 근거까지 준비해요.'],
  ['conflict', '상사나 팀원과 의견이 달랐던 경험을 말해 주세요.', '- 상대가 원한 것과 내가 다르게 본 이유\n- 의견을 맞추려고 한 일(자료, 테스트, 대화)\n- 결론과 그 뒤 협업이 어떻게 달라졌는지\n\n같은 경험으로 협업, 갈등, 고객 가치 질문까지 받을 수 있게 다듬어요.'],
  ['failure', '실패했던 경험과 거기서 배운 점은 무엇인가요?', '- 무엇을 하려다 어디서 틀어졌는지\n- 원인을 어떻게 찾았는지\n- 다음에 실제로 바꾼 행동\n\n남 탓이나 운 탓 없이, 내가 바꾼 행동으로 끝내요.'],
  ['goal', '입사 후 포부는 무엇인가요?', '- 1년 안에 혼자 맡고 싶은 일\n- 3~5년 뒤 책임지고 싶은 영역\n- 그걸 위해 지금 하고 있는 준비\n\n직함보다 맡고 싶은 문제와 책임으로 말해요.'],
  ['ask', '회사에 궁금한 것이 있나요?', '- 들어가면 맡을 일이나 팀이 요즘 가장 고민하는 문제\n- 신입이 빨리 자리 잡도록 팀이 하는 방식\n\n홈페이지에서 찾을 수 있는 것, 연봉이나 복지는 묻지 않아요. 1~2개만 준비해요.'],
].map(([id, question, answer]) => ({ id: 'core-' + id, question, answer }));

/** 화면 코드에 있는 공식 질문 중 인성 질문. 편집 문서(edits)의 수정, 삭제, 직접 추가를 반영한다.
 *  AI 개념과 자소서 꼬리질문은 기술 질문과 이력서 꼬리질문으로 대신해 넣지 않는다 */
export function chanungCards(questions, edits = []) {
  const saved = new Map(edits.filter(r => r && typeof r.id === 'string').map(r => [r.id, r]));
  const cards = [];
  const kept = PERSONAL_KEEP.map(id => questions.find(q => q.id === id)).filter(Boolean);
  for (const raw of [kept[0], ...coreQuestions.slice(0, 1), ...kept.slice(1, 2), ...coreQuestions.slice(1, -1), ...kept.slice(2), coreQuestions.at(-1)].filter(Boolean)) {
    if (isConcept(raw) || raw.category === '자소서꼬리질문') continue;
    const row = saved.get(raw.id);
    if (row?.deleted) continue;
    const q = row ? { ...raw, question: row.question, answer: row.answer } : raw;
    cards.push({
      id: q.id, category: 'personal', topic: '인성', question: q.question, answer: text(q.answer),
      format: row?.answer?.includes('**') || !q.original ? 'markdown' : 'original', note: row ? '' : text(q.note), followups: [],
    });
  }
  for (const row of edits) {
    if (!row?.added || row.deleted) continue;
    // 면접 준비 화면의 인성 탭에서 추가한 질문(hub: 'personal')은 내용과 상관없이 인성 탭에 둔다
    cards.push({ id: row.id, category: [...TECH_CATEGORIES, RESUME_CATEGORY, PERSONAL_CATEGORY].some(c => c.id === row.hub) ? row.hub : classify('', `${row.question} ${row.answer}`, 'personal'), topic: '직접 추가', added: true,
      question: row.question, answer: text(row.answer), format: 'original', note: '', ...(row.hub && row.hub !== 'personal' ? { depth: row.stage || 1, resumeSection: 'experience' } : {}), followups: [] });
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
    // 마이그레이션한 기존 경험 문항은 학습/편집 ID를 그대로 유지한다.
    const identityDoc = doc === 'resume-deck' && ['tech-interview', 'portfolio-tech'].includes(t.legacyDoc) ? t.legacyDoc : doc;
    const qs = [...t.levels].filter(l => l && Number.isFinite(l.depth)).sort((a, b) => a.depth - b.depth)
      .flatMap(l => (Array.isArray(l.questions) ? l.questions : []).map((q, i) => ({
        id: `${identityDoc}:${t.id}-${l.depth}-${i}`, depth: l.depth, question: text(q?.q),
        answer: text(q?.answer), format: q?.format === 'markdown' ? 'markdown' : 'lines', intent: text(q?.intent), points: list(q?.points), note: text(q?.note), cores: list(q?.cores),
      })))
      .filter(q => q.question);
    const category = place(t, qs);
    if (!qs.length || !category) return [];
    const [first, ...followups] = qs;
    const meta = t.portfolioGroup;
    const portfolioGroup = category === 'resume' && text(meta?.id) && text(meta?.title) && Number.isFinite(meta?.order)
      ? { id: text(meta.id), title: text(meta.title), order: meta.order } : null;
    return [{ ...first, category, topic: t.title.trim(), source: text(t.source), ...(category === 'resume' ? { resumeSection: t.section === 'portfolio' || doc === 'portfolio-tech' ? 'portfolio' : 'experience' } : {}), ...(portfolioGroup ? { portfolioGroup } : {}), followups }];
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
  const portfolioTech = deck ? [] : topicCards('portfolio-tech', portfolioTopics, () => 'resume');
  return [...tech, ...portfolioTech, ...resume, ...chanungCards(questions, edits)];
}

// 개인 수정은 서버 문서의 오버레이로 저장한다. 원본 데이터, 학습 ID, 주제는 그대로 둔다.
export function applyQuestionEdits(cards, edits = []) {
  const byId = new Map(edits.filter(row => row && !row.deleted && typeof row.question === 'string' && typeof row.answer === 'string').map(row => [row.id, row]));
  const apply = item => {
    const row = byId.get(item.id);
    return row ? { ...item, question: row.question, answer: row.answer, cores: [] } : item;
  };
  const removed = new Set(edits.filter(row => row?.deleted).map(row => row.id));
  return cards.filter(card => !removed.has(card.id)).map(card => card.category === 'personal' ? card : { ...apply(card), followups: card.followups.filter(f => !removed.has(f.id)).map(apply) });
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

/** 선택적 포트폴리오 목차. 문항의 ID, 편집 및 학습 기록은 바꾸지 않는다. */
type PortfolioGroup = { id: string; title: string; order: number };
export function groupPortfolioCards<T extends { portfolioGroup?: PortfolioGroup }>(cards: T[]) {
  const groups = new Map<string, PortfolioGroup & { cards: T[] }>();
  const other: T[] = [];
  for (const card of cards) {
    const group = card.portfolioGroup;
    if (!group) { other.push(card); continue; }
    if (!groups.has(group.id)) groups.set(group.id, { ...group, cards: [] });
    groups.get(group.id).cards.push(card);
  }
  return { groups: [...groups.values()].sort((a, b) => a.order - b.order), other };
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
  const group = TECH_GROUPS.find(g => g.id === tab);
  return cards.filter(card => (tab === 'all' ? techIds.has(card.category) : group ? group.categories.includes(card.category) : card.category === tab)
    && (!hideDone || !done.has(card.id))
    && (!q || [card.question, card.topic, card.portfolioGroup?.title, ...card.followups.map(f => f.question)].some(v => v?.toLowerCase().includes(q))));
}

/**
 * 고른 단계의 질문만 남긴다. depths는 단계 하나(숫자)나 여러 단계 목록이고, 0이나 빈 목록은 전체다. 고른 단계 질문이 없는 카드는 뺀다.
 * 대표 질문이 고른 단계가 아니면 고른 단계의 첫 질문을 대표로 올리고 원래 대표 질문은 parent로 남긴다.
 * 카드 id와 주제는 그대로 둬서 학습 완료 기록이 이어진다. 단계가 없는 카드(인성, 자소서 문항 등)는 그대로 둔다
 */
export function onlyDepth(cards, depths) {
  const picked = new Set([depths].flat().filter(Boolean));
  if (!picked.size) return cards;
  return cards.flatMap(card => {
    if (!card.depth && !card.followups.some(f => f.depth)) return [card];
    const [first, ...rest] = [card, ...card.followups].filter(q => picked.has(q.depth));
    if (!first) return [];
    if (first === card) return [{ ...card, followups: rest }];
    const { question, answer, format, note, intent, points, depth, cores } = first;
    // id는 학습 완료 기록용으로 카드 것을 두고, 답변 핵심어를 찾을 때 쓸 원래 질문 id를 따로 남긴다
    return [{ ...card, question, answer, format, note, intent, points, depth, cores, answerId: first.id, parent: card.question, followups: rest }];
  });
}

// 완료한 대표만 숨겨도 미완료 꼬리질문은 남겨 둔다. 승격한 질문에는 실제 ID를 사용한다.
export function visibleQuestions(cards, completed, hideDone) {
  return cards.flatMap(card => {
    const base = card.answerId ? { ...card, id: card.answerId } : card;
    if (!hideDone) return [base];
    const pending = base.followups.filter(f => !completed.includes(f.id));
    if (!completed.includes(base.id)) return [{ ...base, followups: pending }];
    if (!pending.length) return [];
    const [first, ...rest] = pending;
    return [{ ...base, ...first, answerId: first.id, parent: base.question, followups: rest }];
  });
}

/** 하나씩 보기: 대표 질문 다음에 꼬리질문을 차례로 펼친 한 장씩의 목록 */
export function focusDeck(cards) {
  return cards.flatMap(card => [
    { ...card, cardId: card.id, followupIndex: 0 },
    ...card.followups.map((f, i) => ({ ...f, category: card.category, topic: card.topic, sourceLabel: card.sourceLabel, cardId: card.id, followupIndex: i + 1, parent: card.question })),
  ]);
}

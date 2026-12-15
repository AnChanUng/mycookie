// 기업 면접 준비 문서(prep-plan, prep-plan-depth)를 면접 준비 화면과 같은 질문 카드로 바꾼다. 화면 없이 돌아가는 순수 함수만 둔다.
// 카드 모양은 interviewHub.ts와 같고, group은 왼쪽 메뉴의 주제로 나누는 값이다. 자료 내용은 서버에만 있다
const list = value => (Array.isArray(value) ? value : []);
const step = (id, depth, { q, a, tip, cores }: { q?: string; a?: string; tip?: string; cores?: unknown }) => ({ id, depth, question: q, answer: a || '', format: 'lines', note: tip || '', intent: '', points: [], cores: list(cores) });

/** 서버 문서 두 개 → { meta, sections: [{ id, label }], pt, cards: { 영역 id: 카드 목록 } } */
export function planData(docs) {
  const plan = docs['prep-plan'] || {};
  const depth = docs['prep-plan-depth']?.CS_DEPTH || {};
  const sections = list(plan.WOORIFIS_SECTIONS);
  const label = id => sections.find(s => s.id === id)?.label || '';
  const pt = plan.PT_PLAN || {};
  const slides = list(pt.slides);

  // 경력: 주제마다 첫 질문이 대표, 나머지가 꼬리질문
  const project = list(plan.PROJECT_TOPICS).filter(t => list(t.questions).length).map(t => {
    const [first, ...rest] = t.questions;
    const id = `project:${t.id}`;
    return { ...step(id, first.d, first), category: label('project'), group: t.org, topic: t.title, cores: list(t.cores),
      followups: rest.flatMap((q, i) => q?.deleted ? [] : [step(`${id}-${i + 1}`, q.d, q)]) };
  });
  const essay = list(plan.ESSAY_QUESTIONS).map(q => ({ ...step(`essay:${q.id}`, undefined, q), category: label('essay'), group: q.category, topic: q.category, flow: q.flow,
    cores: list(q.cores), followups: list(q.followups).flatMap((f, i) => f?.deleted ? [] : [step(`essay:${q.id}-${i + 1}`, undefined, f)]) }));
  // CS: 본 질문이 1단계, 단계별 질문 문서가 2, 3단계
  const cs = list(plan.CS_QUESTIONS).map(q => ({ ...step(`cs:${q.id}`, 1, q), category: label('cs'), group: q.area, topic: q.area,
    cores: list(q.cores), followups: list(depth[q.id]).map((f, i) => step(`cs:${q.id}-${i + 2}`, i + 2, f)) }));
  const slideCards = slides.map(s => ({ ...step(`slide:${s.no}`, undefined, { q: s.title, a: s.script }), category: label('pt'), group: '발표 대본',
    topic: `슬라이드 ${s.no}`, source: `${s.time}, ${s.seconds}초`, answerLabel: '대본', followups: [] }));
  const after = list(pt.after).map((q, i) => ({ ...step(`pt-after:${i + 1}`, undefined, q), category: label('pt'), group: '발표 뒤 질문', topic: '발표 뒤 질문', followups: [] }));

  return {
    meta: { submitted: '', keyline: '', ...plan.WOORIFIS_META, certs: list(plan.WOORIFIS_META?.certs) },
    sections,
    pt: { total: pt.total || '', slides, tips: list(pt.tips) },
    cards: { project, essay, cs, pt: [...slideCards, ...after] },
  };
}

// 한 줄로 이어 공부하는 순서. 문항 종류(category)와 질문 글로 묶음을 정하고, 어디에도 안 맞는 문항은 '이력서 내용'에 넣는다.
// 자기소개와 지원동기 묶음에는 그 말을 직접 묻는 질문만 두어, 같은 묶음에 비슷한 질문이 여럿 쌓이지 않게 한다
const FLOW = [
  { id: 'intro', name: '자기소개', test: c => c.group === '자기소개' && c.question.includes('자기소개') },
  { id: 'motive', name: '지원동기', test: c => c.group === '지원동기' && /지원/.test(c.question) },
  { id: 'traits', name: '본인의 장단점', test: c => /장점|단점/.test(c.question) },
  { id: 'resume', name: '이력서 내용', test: () => false },
  { id: 'project', name: '프로젝트 경험', test: () => false },
  { id: 'closing', name: '마지막 할 말', test: c => ['마무리', '마지막 할 말'].includes(c.group) },
  { id: 'reverse', name: '우리에게 궁금한 것', test: c => ['역질문', '궁금한 것'].includes(c.group) },
];
// 자료에 역질문 문항이 없을 때 자리만 잡아 두는 카드. 답변은 자료에 문항을 더하면 채워진다
const REVERSE = { ...step('essay:reverse', undefined, { q: '마지막으로 우리에게 궁금한 것이 있나요?', a: '' }), category: '', topic: '우리에게 궁금한 것', cores: [], followups: [], fixed: true };

/**
 * 자기소개 → 지원동기 → 본인의 장단점 → 이력서 내용 → 프로젝트 경험 → 마지막 할 말 → 궁금한 것 순서의 카드 한 줄.
 * CS와 발표 자료는 넣지 않는다. 카드의 group은 위 묶음 이름이다
 */
export function studyFlow({ cards }) {
  const placed = new Map(FLOW.map(f => [f.id, []]));
  for (const card of cards.essay || []) {
    // 화면에서 직접 넣은 문항은 고른 묶음(flow)을 그대로 따른다
    const hit = FLOW.find(f => f.id === card.flow) || FLOW.find(f => f.test(card));
    placed.get(hit ? hit.id : 'resume').push(card);
  }
  placed.get('project').push(...(cards.project || []));
  if (!placed.get('reverse').length) placed.get('reverse').push(REVERSE);
  return FLOW.flatMap(f => placed.get(f.id).map(card => ({ ...card, group: f.name })));
}

// 글에서 만든 짧은 값(같은 글이면 늘 같다)
const textKey = text => { let h = 5381; for (const ch of String(text)) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0; return h.toString(36); };

/**
 * 화면 코드에 기본으로 둔 프로젝트 주제(data/prepTopics.js)를 프로젝트 경험 묶음의 카드로 만들어 끼워 넣는다.
 * 서버 문서에 같은 제목의 주제가 있으면 그쪽을 쓰고 기본 주제는 뺀다. 화면에서 고친 질문과 답변, 지운 표시는 서버 문서의 BUILTIN_EDITS(카드 id → { q, a } 또는 { deleted })에 따로 두었다가 덮어 보여 준다. 꼬리질문 id는 원래 질문 글로 만들어, 질문을 더하거나 지워도 다른 꼬리질문의 id가 바뀌지 않는다
 */
export function withBuiltin(flow, topics, edited = {}) {
  const own = (id, row) => { const e = edited?.[id]; return e ? { ...row, q: e.q ?? row.q, a: e.a ?? row.a, tip: e.tip ?? row.tip, cores: e.cores ?? row.cores } : row; };
  const have = new Set(flow.map(c => c.topic));
  const gone = id => !!edited?.[id]?.deleted;
  const cards = list(topics).filter(t => !have.has(t.title) && !gone(`builtin:${t.id}`)).map(t => {
    const id = `builtin:${t.id}`;
    const follow = list(t.levels).flatMap(l => list(l.questions).map(q => ({ ...q, d: l.depth })));
    return { ...step(id, undefined, own(id, { q: t.question, a: t.answer })), category: '', group: '프로젝트 경험', topic: t.title, source: t.org, builtin: true,
      followups: follow.map(q => ({ q, fid: `${id}-${textKey(q.q)}` })).filter(f => !gone(f.fid)).map(f => step(f.fid, f.q.d, own(f.fid, f.q))) };
  });
  // 프로젝트 경험 묶음 끝(마지막 할 말 앞)에 둔다
  const at = flow.findIndex(c => ['마지막 할 말', '우리에게 궁금한 것'].includes(c.group));
  return at < 0 ? [...flow, ...cards] : [...flow.slice(0, at), ...cards, ...flow.slice(at)];
}

/** 제출 서류와 관련있는 개념 및 상황형 꼬리질문을 기존 카드에 연결한다.
 * 기존 질문 ID를 바꾸거나 저장 문서를 고치지 않는다. 질문은 일반 기술 설명만 사용한다.
 */
export function withTargetedFollowups(cards, recipes, edited = {}, aliases = []) {
  const normalized = value => String(value || '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  return cards.map(card => {
    if (card.builtin) return card;
    const used = new Set([card.question, ...card.followups.map(f => f.question)].map(normalized));
    const extra = list(recipes).filter(recipe => recipe.match.test(card.topic))
      .flatMap(recipe => list(recipe.questions).flatMap(q => {
        const id = `builtin:study-${recipe.id}-${textKey(card.id)}-${textKey(q.q)}`;
        const edit = edited[id];
        if (edit?.deleted) return [];
        const row = { ...q, q: edit?.q ?? q.q, a: edit?.a ?? q.a, tip: edit?.tip ?? q.tip, cores: edit?.cores ?? q.cores };
        const key = normalized(row.q);
        if (used.has(key)) return [];
        used.add(key);
        const duplicate = aliases.some(([generated, existing]) => generated.test(row.q) && [card.question, ...card.followups.map(f => f.question)].some(text => existing.test(text)));
        return [{ ...step(id, q.d, row), duplicate }];
      }));
    return extra.length ? { ...card, followups: [...card.followups, ...extra].sort((a, b) => (a.depth || 0) - (b.depth || 0)) } : card;
  });
}

/** 제출 자료의 출처는 서버 메타데이터로 보존하고, 화면에는 대표 출처 하나만 표시한다. */
export function withSourceLabels(cards, labels = {}) {
  return cards.map(card => {
    // 같은 ID로 표시되는 기본 역질문은 실제 제출 자료의 문항이 아니다.
    if (card.fixed) return card;
    const label = labels?.[card.id];
    if (typeof label !== 'string') return card;
    const primary = label.split('·').map(part => part.trim()).find(Boolean);
    return primary ? { ...card, sourceLabel: primary, sourceSearch: label.trim() } : card;
  });
}

// 왼쪽 메뉴는 둘로만 나눈다: 프로젝트 경험(자기소개서와 발표에 쓴 경험에서 나오는 질문)과 그 밖의 인성 질문.
// 카드의 group(자기소개, 지원동기 …)은 한 줄로 늘어놓는 순서와 문항을 넣을 묶음에 그대로 쓴다
export const PREP_TABS = ['인성 질문', '자기소개서 질문'];
export const tabOf = card => (card.group === '프로젝트 경험' ? PREP_TABS[1] : PREP_TABS[0]);
/** 주소에 남아 있을 수 있는 예전 묶음 이름도 받아 메뉴 이름으로 바꾼다. 모르는 값이면 all */
export const tabFor = (value, cards) => (PREP_TABS.includes(value) ? value : (cards.find(c => c.group === value) ? tabOf({ group: value }) : 'all'));

/** 화면에서 문항을 새로 넣을 수 있는 묶음(프로젝트 경험은 주제 단위 자료라 자료 관리에서 넣는다) */
export const ADD_GROUPS = FLOW.filter(f => f.id !== 'project').map(({ id, name }) => ({ id, name }));

/** 고른 묶음 끝에 문항을 더한 새 문서 */
export function withAdded(plan, flow, { question, answer }, id) {
  const name = FLOW.find(f => f.id === flow)?.name || '';
  return { ...plan, ESSAY_QUESTIONS: [...list(plan?.ESSAY_QUESTIONS), { id, category: name, flow, q: question, a: answer || '', cores: [], followups: [] }] };
}

/**
 * 붙여 넣은 글을 문항으로 나눈다. 결과는 { questions, topics }.
 * - 줄 맨 앞의 글머리표(*, -, •)가 질문이고 그 아래 줄들이 답변이다. 들여 쓴 글머리표는 바로 위 질문의 꼬리질문이다.
 * - "1. 주제"처럼 줄 맨 앞에 번호가 붙은 줄은 주제이고, 그 아래 "Depth 2" 줄 다음의 들여 쓴 글머리표는 그 단계의 질문이다.
 * - 들여 쓴 번호 줄("   1. 질문")은 주제의 대표 질문이다. 대표 질문 수와 주제 수가 같으면 순서대로 짝짓고, 다르면 각각 따로 둔다.
 * 첫 글머리표 앞의 글은 버린다
 */
export function parseOutline(text) {
  const items = [];
  const topics = [];
  const mains = [];
  let target = null; // 답변 줄을 받을 곳
  let topic = null;
  let depth = 0;
  let org = '';
  for (const line of String(text || '').replace(/\r/g, '').split('\n')) {
    const indented = /^\s/.test(line);
    const bullet = line.match(/^\s*[*\-•]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    const step = line.match(/^\s*depth\s*(\d)\s*$/i);
    if (!items.length && !(bullet && !indented)) continue;
    if (bullet && !indented) {
      topic = null;
      target = { question: bullet[1].trim(), lines: [], followups: [] };
      items.push(target);
    } else if (step && topic) {
      depth = Number(step[1]);
    } else if (bullet && topic) {
      target = { question: bullet[1].trim(), lines: [], depth };
      topic.questions.push(target);
    } else if (bullet) {
      target = { question: bullet[1].trim(), lines: [], followups: [] };
      items.at(-1).followups.push(target);
    } else if (numbered && indented) {
      // 바로 위 문항에 한 줄만 적혀 있었다면 그 줄은 답변이 아니라 이 질문 묶음의 제목(소속)이다
      if (target === items.at(-1) && target.lines.length === 1) org = target.lines.pop();
      target = { question: numbered[1].trim(), lines: [], org };
      mains.push(target);
    } else if (numbered) {
      topic = { title: numbered[1].trim(), questions: [] };
      topics.push(topic);
      depth = 0;
      target = null;
    } else if (mains.length && !topic && !indented && line.trim() && target === mains.at(-1) && !target.lines.length) {
      org = line.trim(); // 대표 질문 묶음 사이의 제목 줄(소속)
      target = null;
    } else if (target && (line.trim() || target.lines.length)) {
      target.lines.push(line.trim());
    } else if (line.trim() && !indented) {
      org = line.trim();
    }
  }
  const done = ({ question, lines, depth: d }) => ({ question, answer: lines.join('\n').trim(), ...(d ? { depth: d } : {}) });
  const filled = topics.filter(t => t.questions.length);
  const paired = mains.length === filled.length;
  return {
    // 답변도 꼬리질문도 없이 주제 목록의 머리말 노릇만 한 질문은 뺀다
    questions: items.map(item => ({ ...done(item), followups: item.followups.map(done) }))
      .filter(q => q.answer || q.followups.length || !(filled.length || mains.length)),
    topics: [
      ...filled.map((t, i) => ({ title: t.title, org: paired ? mains[i].org : '', questions: [...(paired ? [done(mains[i])] : []), ...t.questions.map(done)] })),
      ...(paired ? [] : mains.map(m => ({ title: m.question, org: m.org, questions: [done(m)] }))),
    ],
  };
}

// 붙여 넣은 질문 제목으로 묶음을 고른다. 어디에도 안 맞으면 이력서 내용
const OUTLINE_FLOW: [string, RegExp][] = [['intro', /^자기소개(?!서)/], ['motive', /지원\s*동기/], ['traits', /장점|단점/], ['closing', /마지막|마무리/], ['reverse', /궁금/]];

/** 나눈 문항과 주제를 더한 새 문서. 문항은 제목에 맞는 묶음에, 주제는 프로젝트 경험에 들어간다 */
export function withImported(plan, { questions, topics }, idBase) {
  const essays = questions.map((item, i) => {
    const flow = OUTLINE_FLOW.find(([, re]) => re.test(item.question))?.[0] || 'resume';
    return { id: `${idBase}-${i + 1}`, category: FLOW.find(f => f.id === flow).name, flow, q: item.question, a: item.answer, cores: [],
      followups: item.followups.map(f => ({ q: f.question, a: f.answer })) };
  });
  const projects = topics.map((t, i) => ({ id: `${idBase}-t${i + 1}`, org: t.org || t.title, title: t.title, cores: [],
    questions: t.questions.map(q => ({ ...(q.depth ? { d: q.depth } : {}), q: q.question, a: q.answer })) }));
  return { ...plan, ESSAY_QUESTIONS: [...list(plan?.ESSAY_QUESTIONS), ...essays], PROJECT_TOPICS: [...list(plan?.PROJECT_TOPICS), ...projects] };
}

/** 지금 있는 문항과 한 줄 소개를 모두 지우고, 나눈 문항과 주제만 남긴 새 문서 */
export function withReplaced(plan, found, idBase) {
  // 문서를 교체하면 이전 문항의 출처도 제거한다. 유지되는 기본 기술 질문의 출처는 보존한다.
  const sourceLabels = plan?.SOURCE_LABELS && Object.fromEntries(Object.entries(plan.SOURCE_LABELS).filter(([id]) => id.startsWith('builtin:')));
  return withImported({ ...plan, ...(sourceLabels ? { SOURCE_LABELS: sourceLabels } : {}), WOORIFIS_META: {}, ESSAY_QUESTIONS: [], PROJECT_TOPICS: [], CS_QUESTIONS: [], PT_PLAN: {} }, found, idBase);
}

/** 카드의 질문과 답변을 바꾼 새 문서. 자리만 잡아 둔 카드는 그 묶음의 새 문항으로 넣는다. 바꿀 것이 없으면 null */
export function withEdit(plan, cardId, { question, answer }) {
  if (!plan) return null;
  if (cardId === REVERSE.id && !list(plan.ESSAY_QUESTIONS).some(q => q.id === 'reverse')) return withAdded(plan, 'reverse', { question, answer }, 'reverse');
  const [kind, ...rest] = String(cardId).split(':');
  const id = rest.join(':');
  // 화면 코드에 기본으로 둔 주제의 카드와 꼬리질문은 고친 글만 따로 적어 둔다
  if (kind === 'builtin' && id) return { ...plan, BUILTIN_EDITS: { ...(plan.BUILTIN_EDITS || {}), [cardId]: { ...plan.BUILTIN_EDITS?.[cardId], q: question, a: answer } } };
  if (kind === 'essay' && list(plan.ESSAY_QUESTIONS).some(q => String(q.id) === id)) {
    return { ...plan, ESSAY_QUESTIONS: plan.ESSAY_QUESTIONS.map(q => (String(q.id) === id ? { ...q, q: question, a: answer } : q)) };
  }
  if (kind === 'project' && list(plan.PROJECT_TOPICS).some(t => String(t.id) === id && list(t.questions).length)) {
    return { ...plan, PROJECT_TOPICS: plan.PROJECT_TOPICS.map(t => (String(t.id) === id ? { ...t, questions: [{ ...t.questions[0], q: question, a: answer }, ...t.questions.slice(1)] } : t)) };
  }
  // 꼬리질문: 카드 id 뒤에 -순번이 붙는다(문항은 followups의 순번, 프로젝트는 주제 질문의 둘째부터)
  const cut = id.lastIndexOf('-');
  const owner = id.slice(0, cut);
  const n = Number(id.slice(cut + 1));
  if (cut < 1 || !Number.isInteger(n) || n < 1) return null;
  if (kind === 'essay' && list(plan.ESSAY_QUESTIONS).some(q => String(q.id) === owner && list(q.followups)[n - 1] && !q.followups[n - 1].deleted)) {
    return { ...plan, ESSAY_QUESTIONS: plan.ESSAY_QUESTIONS.map(q => (String(q.id) === owner
      ? { ...q, followups: q.followups.map((f, i) => (i === n - 1 ? { ...f, q: question, a: answer } : f)) } : q)) };
  }
  if (kind === 'project' && list(plan.PROJECT_TOPICS).some(t => String(t.id) === owner && list(t.questions)[n] && !t.questions[n].deleted)) {
    return { ...plan, PROJECT_TOPICS: plan.PROJECT_TOPICS.map(t => (String(t.id) === owner
      ? { ...t, questions: t.questions.map((f, i) => (i === n ? { ...f, q: question, a: answer } : f)) } : t)) };
  }
  return null;
}

/** 카드 하나(문항 또는 프로젝트 주제)를 뺀 새 문서. 다른 값은 그대로 둔다. 뺄 것이 없으면 null */
export function withoutCard(plan, cardId) {
  const [kind, ...rest] = String(cardId).split(':');
  const id = rest.join(':');
  // 화면 코드에 기본으로 둔 주제의 카드와 꼬리질문은 지운 표시만 남긴다
  if (kind === 'builtin' && id && plan) return { ...plan, BUILTIN_EDITS: { ...(plan.BUILTIN_EDITS || {}), [cardId]: { deleted: true } } };
  const field = kind === 'essay' ? 'ESSAY_QUESTIONS' : kind === 'project' ? 'PROJECT_TOPICS' : '';
  if (!field || !plan) return null;
  const next = list(plan[field]).filter(item => String(item.id) !== id);
  if (next.length === list(plan[field]).length) return null;
  const sourceLabels = plan.SOURCE_LABELS && { ...plan.SOURCE_LABELS };
  if (sourceLabels) delete sourceLabels[cardId];
  return { ...plan, [field]: next, ...(sourceLabels ? { SOURCE_LABELS: sourceLabels } : {}) };
}

/** 질문과 답변을 제거하되 빈 삭제 표시로 기존 순번을 예약한다. 뒤 문항의 학습 ID를 유지한다. */
export function withoutFollowup(plan, followupId) {
  if (!plan) return null;
  const [kind, ...rest] = String(followupId).split(':');
  const id = rest.join(':');
  if (kind === 'builtin') return withoutCard(plan, followupId);
  const cut = id.lastIndexOf('-');
  const owner = id.slice(0, cut);
  const n = Number(id.slice(cut + 1));
  if (cut < 1 || !Number.isInteger(n) || n < 1) return null;
  if (kind === 'essay' && list(plan.ESSAY_QUESTIONS).some(q => String(q.id) === owner && list(q.followups)[n - 1] && !q.followups[n - 1].deleted)) {
    return { ...plan, ESSAY_QUESTIONS: plan.ESSAY_QUESTIONS.map(q => (String(q.id) === owner ? { ...q, followups: q.followups.map((f, i) => i === n - 1 ? { deleted: true } : f) } : q)) };
  }
  if (kind === 'project' && list(plan.PROJECT_TOPICS).some(t => String(t.id) === owner && list(t.questions)[n] && !t.questions[n].deleted)) {
    return { ...plan, PROJECT_TOPICS: plan.PROJECT_TOPICS.map(t => (String(t.id) === owner ? { ...t, questions: t.questions.map((f, i) => i === n ? { deleted: true } : f) } : t)) };
  }
  return null;
}

/** 영역 안의 주제와 개수. 자료에 나온 순서를 지킨다 */
export function groupsOf(cards) {
  const counts = new Map();
  for (const card of cards) counts.set(card.group, (counts.get(card.group) || 0) + 1);
  return [...counts].map(([id, count]) => ({ id, name: id, count }));
}

/** 주제, 검색어(낱말이 모두 들어간 카드, 답변과 핵심어까지 찾는다), 완료 숨기기로 고른다 */
export function filterPlan(cards, { group = 'all', query = '', hideDone = false, completed = [] } = {}) {
  const done = new Set(completed);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return cards.filter(card => (group === 'all' || card.group === group) && (!hideDone || !done.has(card.id) || card.followups.some(f => !done.has(f.id)))
    && words.every(w => [card.topic, card.sourceSearch || card.sourceLabel, ...list(card.cores), ...[card, ...card.followups].flatMap(q => [q.question, q.answer])].join(' ').toLowerCase().includes(w)));
}

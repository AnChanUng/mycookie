// 기업 면접 준비 문서(prep-plan, prep-plan-depth)를 면접 준비 화면과 같은 질문 카드로 바꾼다. 화면 없이 돌아가는 순수 함수만 둔다.
// 카드 모양은 interviewHub.js와 같고, group은 왼쪽 메뉴의 주제로 나누는 값이다. 자료 내용은 서버에만 있다
const list = value => (Array.isArray(value) ? value : []);
const step = (id, depth, { q, a, tip }) => ({ id, depth, question: q, answer: a || '', format: 'lines', note: tip || '', intent: '', points: [] });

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
      check: t.check ? `말하기 전 확인: ${t.check}` : '', followups: rest.map((q, i) => step(`${id}-${i + 1}`, q.d, q)) };
  });
  const essay = list(plan.ESSAY_QUESTIONS).map(q => ({ ...step(`essay:${q.id}`, undefined, q), category: label('essay'), group: q.category, topic: q.category,
    cores: list(q.cores), followups: list(q.followups).map((f, i) => step(`essay:${q.id}-${i + 1}`, undefined, f)) }));
  // CS: 본 질문이 1단계, 단계별 질문 문서가 2, 3단계
  const cs = list(plan.CS_QUESTIONS).map(q => ({ ...step(`cs:${q.id}`, 1, q), category: label('cs'), group: q.area, topic: q.area,
    cores: list(q.cores), followups: list(depth[q.id]).map((f, i) => step(`cs:${q.id}-${i + 2}`, i + 2, f)) }));
  const slideCards = slides.map(s => ({ ...step(`slide:${s.no}`, undefined, { q: s.title, a: s.script }), category: label('pt'), group: '발표 대본',
    topic: `슬라이드 ${s.no}`, source: `${s.time}, ${s.seconds}초`, check: s.point, answerLabel: '대본', followups: [] }));
  const after = list(pt.after).map((q, i) => ({ ...step(`pt-after:${i + 1}`, undefined, q), category: label('pt'), group: '발표 뒤 질문', topic: '발표 뒤 질문', followups: [] }));

  return {
    meta: { submitted: '', keyline: '', ...plan.WOORIFIS_META, certs: list(plan.WOORIFIS_META?.certs) },
    sections,
    pt: { total: pt.total || '', slides, tips: list(pt.tips) },
    cards: { project, essay, cs, pt: [...slideCards, ...after] },
  };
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
  return cards.filter(card => (group === 'all' || card.group === group) && (!hideDone || !done.has(card.id))
    && words.every(w => [card.topic, ...list(card.cores), ...[card, ...card.followups].flatMap(q => [q.question, q.answer])].join(' ').toLowerCase().includes(w)));
}

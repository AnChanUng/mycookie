// 기업별 면접 질문 화면에서 쓰는 순수 함수. 질문 내용은 여기에 두지 않고 서버 문서(company-interviews)에서 받는다.
// 모양: { companies: [{ id, group: 'mine' | 'friend', name, date?, stage?, note?, questions: [{ q, tag? }] }] }
export const GROUPS = [
  { id: 'mine', name: '내가 면접 본 곳' },
  { id: 'friend', name: '지인이 면접 본 곳' },
];
const text = v => (typeof v === 'string' ? v.trim() : '');

/** 서버 자료를 화면에서 쓰는 모양으로 고른다. 이름이나 질문이 없는 기업은 뺀다 */
export function normalizeCompanies(data) {
  const list = Array.isArray(data?.companies) ? data.companies : [];
  return list.map((c, i) => ({
    id: text(c?.id) || `company-${i}`,
    group: c?.group === 'friend' ? 'friend' : 'mine',
    name: text(c?.name),
    date: text(c?.date),
    stage: text(c?.stage),
    note: text(c?.note),
    questions: (Array.isArray(c?.questions) ? c.questions : [])
      .map(q => ({ q: text(typeof q === 'string' ? q : q?.q), tag: text(q?.tag) }))
      .filter(q => q.q),
  })).filter(c => c.name && c.questions.length);
}

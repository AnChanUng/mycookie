// 기업별 면접 질문 화면에서 쓰는 순수 함수. 질문 내용은 여기에 두지 않고 서버 문서(company-interviews)에서 받는다.
// 모양: { companies: [{ id, group: 'mine' | 'friend', name, date?, stage?, note?, questions: [{ q, tag? }] }] }
export const GROUPS = [
  { id: 'mine', name: '내가 면접 본 곳' },
  { id: 'friend', name: '지인이 면접 본 곳' },
];
const text = v => (typeof v === 'string' ? v.trim() : '');

/** 서버 자료를 화면에서 쓰는 모양으로 고른다. 이름이나 질문이 없는 기업은 뺀다 */
export function normalizeCompanies(data, others = null) {
  const list = Array.isArray(data?.companies) ? data.companies : [];
  const companies = list.map((c, i) => ({
    id: text(c?.id) || `company-${i}`,
    group: c?.group === 'friend' ? 'friend' : 'mine',
    name: text(c?.name),
    date: text(c?.date),
    stage: text(c?.stage),
    note: text(c?.note),
    questions: (Array.isArray(c?.questions) ? c.questions : [])
      .map(q => ({ q: text(typeof q === 'string' ? q : q?.q), tag: text(q?.tag), ...(text(q?.answer) ? { answer: text(q.answer) } : {}) }))
      .filter(q => q.q),
  })).filter(c => c.name && c.questions.length);
  // 복기 전용 자료는 다른 사람이 본 면접이다. 같은 기업이면 합쳐서 지인 후기 분류에 표시한다.
  const tracks = Array.isArray(others?.INTERVIEW_TRACKS) ? others.INTERVIEW_TRACKS : [];
  const questions = Array.isArray(others?.TECHNICAL_INTERVIEW) ? others.TECHNICAL_INTERVIEW : [];
  const key = value => text(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  for (const track of tracks) {
    if (!text(track?.name) || !text(track?.id)) continue;
    const detail = questions.filter(q => q.source === track.id).map(q => ({ q: text(q.question), answer: text(q.answer), tag: text(q.category) })).filter(q => q.q);
    if (!detail.length) continue;
    const company = companies.find(c => key(c.name) === key(track.name));
    if (company) {
      company.group = 'friend';
      company.track = track.id;
      const seen = new Map<string, { q: string; tag: string; answer?: string }>(company.questions.map(q => [key(q.q), q]));
      for (const q of detail) {
        const existing = seen.get(key(q.q));
        if (existing) { if (!existing.answer) existing.answer = q.answer; }
        else { company.questions.push(q); seen.set(key(q.q), q); }
      }
    } else companies.push({ id: 'reference-' + track.id, group: 'friend', name: track.name, date: '', stage: '', note: '', track: track.id, questions: detail });
  }
  return companies;
}

// 일반 기술 개념의 시작 카드. 학습자의 추가 용어와 기록은 서버 문서에만 저장한다.
export const GLOSSARY_KEY = 'study-glossary';
const DAY = 86_400_000;
const INTERVALS = [1, 3, 7, 14];
export const RATINGS = { unknown: '모름', learning: '헷갈림', known: '잘 알아요' };
// 복습 단추를 누르면 다음에 언제 다시 보는지
export const RATING_HINTS = { unknown: '10분 뒤 다시', learning: '내일 다시', known: '1, 3, 7, 14일 간격' };

const starters = [
  ['s3', 'AWS S3', '버킷에 객체를 저장하고 객체 키로 식별하는 AWS 객체 스토리지 서비스입니다. HTTP API로 저장·조회하며 파일, 백업, 로그 등 다양한 데이터를 저장할 수 있습니다.', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html'],
  ['idempotency', '멱등성', '같은 작업을 여러 번 수행해도 의도한 최종 결과가 한 번 실행한 것과 같은 성질입니다. 재시도할 때 중복 적재나 거래를 방지하는 설계에 중요합니다.', 'https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2'],
  ['serialization', '직렬화', '객체나 자료구조를 저장·전송할 수 있는 표현으로 변환하는 과정입니다. 바이너리뿐 아니라 JSON 같은 텍스트 형식도 사용할 수 있습니다.', 'https://docs.oracle.com/en/java/javase/21/docs/specs/serialization/index.html'],
  ['deserialization', '역직렬화', '직렬화된 표현을 읽어 원래 데이터 구조 또는 객체로 복원하는 과정입니다. 신뢰할 수 없는 입력을 복원할 때는 별도의 검증이 필요합니다.', 'https://docs.oracle.com/en/java/javase/21/docs/specs/serialization/index.html'],
  ['odbc', 'ODBC', 'Open Database Connectivity의 약자로, 프로그램이 표준 API와 드라이버를 사용해 여러 DBMS에 접근하도록 돕는 인터페이스입니다.', 'https://learn.microsoft.com/en-us/sql/odbc/microsoft-open-database-connectivity-odbc'],
  ['multipart', 'Multipart Upload', '객체를 여러 Part로 분할 업로드한 뒤 완료 요청으로 하나의 객체를 만드는 S3 업로드 방식입니다. 실패한 Part를 다시 전송할 수 있습니다.', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html'],
  ['transaction', '트랜잭션', '여러 데이터 변경을 논리적인 작업 단위로 묶는 것입니다. 모두 성공하면 커밋하고 실패하면 롤백하여 원자성을 보장할 수 있습니다.', 'https://www.postgresql.org/docs/current/tutorial-transactions.html'],
];
export const initialGlossary = () => starters.map(([id, term, answer, url]) => ({
  id: 'starter-' + id, term, answer, sources: [{ title: '공식 문서', url }], origin: 'reference',
  rating: 'unknown', streak: 0, dueAt: 0, addedAt: 0, lastReviewedAt: 0,
}));

export const normalizeTerm = term => String(term || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, '');
export const cleanTerm = term => String(term || '').trim().replace(/\s+/g, ' ').slice(0, 100);
const safeUrl = url => typeof url === 'string' && (/^https?:\/\//i.test(url) || /^\/(?!\/|\\)/.test(url));
export const cleanSources = sources => (Array.isArray(sources) ? sources : []).filter(s => safeUrl(s?.url))
  .slice(0, 8).map(s => ({ title: String(s.title || '참고 자료').slice(0, 150), url: s.url.slice(0, 1000) }));
export function glossaryRows(data) {
  if (data === null) return initialGlossary();
  if (!Array.isArray(data?.terms)) throw new Error('용어집 자료 형식을 확인해 주세요.');
  return data.terms.filter(row => row && typeof row.id === 'string' && typeof row.term === 'string');
}
export function draftForTerm(term) {
  return initialGlossary().find(row => normalizeTerm(row.term) === normalizeTerm(term)) || null;
}
export function saveTerm(rows, form, id, now = Date.now()) {
  const term = cleanTerm(form.term), answer = String(form.answer || '').trim();
  if (!term || answer.length > 3000) throw new Error('용어를 입력해 주세요. 답변은 3,000자 이하로 적어 주세요.');
  const prior = rows.find(row => row.id === id);
  if (id && !prior) throw new Error('다른 기기에서 삭제된 용어예요. 목록을 다시 확인해 주세요.');
  if (rows.some(row => row.id !== id && normalizeTerm(row.term) === normalizeTerm(term))) throw new Error('이미 등록된 용어예요.');
  const source = form.related && typeof form.related.question === 'string' && typeof form.related.id === 'string'
    ? { id: form.related.id, question: form.related.question.slice(0, 300), topic: String(form.related.topic || '').slice(0, 100), path: /^(?:\/x\/|\/interview(?:[?#]|$))/.test(form.related.path || '') && !/[\\\r\n]/.test(form.related.path) ? form.related.path.slice(0, 300) : '' } : null;
  const row = { ...(prior || { id: crypto.randomUUID(), rating: 'unknown', streak: 0, dueAt: 0, lastReviewedAt: 0, addedAt: now }),
    term, answer, sources: cleanSources(form.sources), origin: ['reference', 'ai', 'ai-checked'].includes(form.origin) ? form.origin : 'manual',
    related: source || prior?.related || null };
  return prior ? rows.map(r => r.id === id ? row : r) : [...rows, row];
}
export function reviewTerm(rows, id, rating, now = Date.now()) {
  if (!Object.hasOwn(RATINGS, rating)) throw new Error('학습 상태를 확인해 주세요.');
  if (!rows.some(row => row.id === id)) throw new Error('이미 삭제된 용어예요.');
  return rows.map(row => {
    if (row.id !== id) return row;
    if (isMastered(row)) throw new Error('복습하려면 완료 체크를 해제해 주세요.');
    const streak = rating === 'known' ? Math.min(4, Math.max(0, row.streak || 0) + 1) : 0;
    const delay = rating === 'unknown' ? 10 * 60_000 : rating === 'learning' ? DAY : INTERVALS[streak - 1] * DAY;
    return { ...row, rating, streak, dueAt: now + delay, lastReviewedAt: now };
  });
}
// 기존 학습 상태와 별도로 관리하여 완료 체크를 취소해도 복습 기록이 남는다.
export const isMastered = row => row.mastered === true;
export function setMastered(rows, id, mastered) {
  if (!rows.some(row => row.id === id)) throw new Error('이미 삭제된 용어예요.');
  if (typeof mastered !== 'boolean') throw new Error('완료 상태를 확인해 주세요.');
  return rows.map(row => row.id !== id || isMastered(row) === mastered ? row : {
    ...row, mastered, ...(!mastered ? { dueAt: 0 } : {}),
  });
}
export function dueTerms(rows, now = Date.now(), limit = 10) {
  return rows.filter(row => !isMastered(row) && (row.dueAt || 0) <= now)
    .sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0) || (a.addedAt || 0) - (b.addedAt || 0) || a.id.localeCompare(b.id))
    .slice(0, limit);
}

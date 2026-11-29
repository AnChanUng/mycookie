import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { COMPANIES, NCS, allQuestions, companyPath } from '../data/examQuestions';
import { ReviewCard } from './ExamCompanyPage';

const LIMIT = 50;
// 입력을 멈추고 이만큼 지나면 서버에 묻는다. 서버가 이 시간 안에 답하지 않으면 브라우저 검색 결과를 그대로 둔다
const DEBOUNCE_MS = 250;
const SERVER_TIMEOUT_MS = 3000;

// 모든 문제은행을 한 목록으로 펴고, 검색용으로 문제 · 보기 · 해설 · 토픽을 한 줄로 합쳐 둔다
const BANKS = [
  ...COMPANIES.filter(c => c.ready).map(c => ({ bank: c, to: companyPath(c) })),
  { bank: NCS, to: '/ncs' },
];
const INDEX = BANKS.flatMap(({ bank, to }) =>
  allQuestions(bank).map(q => ({
    q, bank, to,
    key: `${bank.key}:${q.id}`,
    text: [q.topic, q.ctx, q.code, q.q, ...(q.o || []), q.ans, ...(q.pts || []), q.e].filter(Boolean).join('\n').toLowerCase(),
  })));
const BY_KEY = new Map(INDEX.map(x => [x.key, x]));

// 서버 검색(GET /api/v1/search, PostgreSQL pg_trgm)이 관련도 순으로 찾고, 서버가 꺼졌거나 느리면 브라우저에서 찾는다(docs/search.md)
export default function SearchPage() {
  const [input, setInput] = useState('');
  const [server, setServer] = useState({ query: '', hits: null, total: 0, fuzzy: false, failed: false });
  const query = useMemo(() => input.trim().replace(/\s+/g, ' ').toLowerCase(), [input]);
  // 띄어 쓴 단어가 모두 들어 있는 문제만 남긴다(서버를 쓸 수 없을 때와 서버 답을 기다리는 동안 보여 준다)
  const words = useMemo(() => (query ? query.split(' ') : []), [query]);
  const localHits = useMemo(
    () => (words.length ? INDEX.filter(x => words.every(w => x.text.includes(w))) : []),
    [words],
  );

  useEffect(() => {
    if (!query || query.length > 100) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.get('/search', { params: { q: query }, signal: controller.signal, timeout: SERVER_TIMEOUT_MS })
        .then(({ data }) => {
          const hits = (data.items || []).map(item => BY_KEY.get(`${item.bank}:${item.id}`)).filter(Boolean);
          setServer({ query, hits, total: data.total ?? hits.length, fuzzy: !!data.fuzzy, failed: false });
        })
        .catch(() => { if (!controller.signal.aborted) setServer({ query, hits: null, total: 0, fuzzy: false, failed: true }); });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const fromServer = server.query === query && server.hits !== null;
  const hits = fromServer ? server.hits : localHits;
  const total = fromServer ? Math.max(server.total, hits.length) : localHits.length;
  const fellBack = server.query === query && server.failed;

  return (
    <div className="fade-in">
      <div className="page-header">
        <Link to="/" className="back-link">← 홈으로</Link>
        <h1>문제 검색</h1>
        <p>모든 문제은행 {INDEX.length}문항의 문제, 보기, 해설에서 찾습니다. 단어를 띄어 쓰면 모두 들어 있는 문제만 나오고, 관련 깊은 문제가 먼저 나옵니다.</p>
      </div>

      <input
        className="exam-search"
        type="search"
        value={input}
        onChange={e => setInput(e.target.value)}
        placeholder="예: 교착상태, 정규화, TCP 흐름제어"
        maxLength={100}
        autoFocus
      />

      {words.length === 0 ? (
        <p className="exam-note">시험 직전에 헷갈리는 개념을 검색해서 관련 문제와 해설만 빠르게 훑어볼 수 있습니다.</p>
      ) : hits.length === 0 ? (
        <div className="empty"><div className="empty-icon">🔎</div>"{input.trim()}"에 맞는 문제가 없습니다.</div>
      ) : (
        <>
          <p className="exam-note exam-search-count">
            {fromServer && server.fuzzy ? '글자 그대로 맞는 문제가 없어 비슷한 말이 들어 있는 문제를 보여 줍니다. ' : ''}
            {total}문제{total > LIMIT ? ` 중 앞의 ${LIMIT}문제만 보여줍니다. 단어를 더 넣어 좁혀 보세요.` : ''}
            {fellBack ? ' 지금은 기본 검색으로 찾았습니다.' : ''}
          </p>
          <div className="exam-review">
            {hits.slice(0, LIMIT).map(({ q, bank, to, key }) => (
              <ReviewCard
                key={key}
                q={q}
                sections={bank.sections}
                extra={<Link to={to} className="exam-chip exam-search-bank">{bank.name} →</Link>}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

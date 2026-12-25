import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import api from '../api';
import { COMPANIES, allQuestions, companyPath } from '../data/examQuestions';
import ReviewCard from './exam/ReviewCard';
import './SearchPage.css';

const LIMIT = 50;
// 입력을 멈추고 이만큼 지나면 서버에 묻는다. 서버가 이 시간 안에 답하지 않으면 브라우저 검색 결과를 그대로 둔다
const DEBOUNCE_MS = 250;
const SERVER_TIMEOUT_MS = 3000;

// 종류 탭. 서버가 종류별 맞는 수(counts)를 주면 탭에 숫자를 붙인다
const KINDS = [
  { key: 'all', label: '전체' },
  { key: 'question', label: '문제' },
  { key: 'note', label: '전공노트' },
  { key: 'web', label: '웹노트' },
];
// 검색어를 넣기 전에 보여 줄 과목별 추천 검색어
const SUGGEST = [
  { name: '운영체제', words: ['교착상태', '페이지 교체', '스레드', '세마포어'] },
  { name: '네트워크', words: ['흐름 제어', '서브넷', 'HTTPS', 'DNS'] },
  { name: '데이터베이스', words: ['정규화', '격리 수준', '인덱스', '트랜잭션'] },
  { name: '백엔드', words: ['멱등성', 'JWT', '영속성 컨텍스트', '캐시'] },
];
const KIND_LABEL = { note: '전공노트', web: '웹노트' };
// 기업 기술블로그 글은 검색에 넣지 않는다(기술블로그 화면에서만 원문 링크로 소개한다). 예전 서버가 보내도 버린다
const SHOWN = item => !item.kind || item.kind in KIND_LABEL || item.kind === 'question';

// 모든 문제은행을 한 목록으로 펴고, 검색용으로 문제, 보기, 해설, 토픽을 한 줄로 합쳐 둔다
const BANKS = COMPANIES.filter(c => c.ready).map(c => ({ bank: c, to: companyPath(c) }));
const INDEX = BANKS.flatMap(({ bank, to }) =>
  allQuestions(bank).map(q => ({
    q, bank, to,
    key: `${bank.key}:${q.id}`,
    text: [q.topic, q.ctx, q.code, q.q, ...(q.o || []), q.ans, ...(q.pts || []), q.e].filter(Boolean).join('\n').toLowerCase(),
  })));
const BY_KEY = new Map(INDEX.map(x => [x.key, x]));

// 노트 결과 한 줄. 누르면 화면 안 그 문답으로 간다
function DocResult({ item }: { item? }) {
  const body = <>
    <span className="sr-kind" data-kind={item.kind}>{KIND_LABEL[item.kind]}</span>
    {item.match === 'meaning' && <span className="sr-meaning">뜻이 비슷함</span>}
    <b className="sr-title">{item.title}</b>
    {item.snippet && <span className="sr-snippet">{item.snippet}</span>}
  </>;
  return <Link className="sr-card" to={item.url}>{body}<span className="sr-go" aria-hidden="true">→</span></Link>;
}

// 서버 검색(GET /api/v1/search, PostgreSQL pg_trgm)이 문제, 전공노트, 웹노트를 관련도 순으로 찾고,
// 서버가 꺼졌거나 느리면 브라우저에서 문제만 찾는다(docs/search.md)
export default function SearchPage() {
  // 머리말 검색창의 "전체 결과 보기"는 /search?q=검색어로 온다
  const [params] = useSearchParams();
  const [input, setInput] = useState(() => params.get('q') || '');
  // 검색 화면에 있는 채로 머리말에서 다시 검색하면 입력칸도 새 검색어로 맞춘다
  const { key: visit } = useLocation();
  const [shownVisit, setShownVisit] = useState(visit);
  if (shownVisit !== visit) { setShownVisit(visit); setInput(params.get('q') || ''); }
  const [kind, setKind] = useState('all');
  const [server, setServer] = useState({ query: '', kind: 'all', items: null, total: 0, counts: null, fuzzy: false, failed: false });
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
      api.get('/search', { params: { q: query, kind }, signal: controller.signal, timeout: SERVER_TIMEOUT_MS })
        .then(({ data }) => {
          // 문제는 화면에 있는 문제은행에서 찾아 해설까지 그대로 보여 주고, 화면에 없는 문제는 건너뛴다
          const items = (data.items || []).filter(SHOWN)
            .map(item => (item.kind && item.kind !== 'question' ? { item } : { item, local: BY_KEY.get(`${item.bank}:${item.id}`) }))
            .filter(x => x.item.kind && x.item.kind !== 'question' ? !!x.item.url : !!x.local);
          setServer({ query, kind, items, total: data.total ?? items.length, counts: data.counts || null, fuzzy: !!data.fuzzy, failed: false });
        })
        .catch(() => { if (!controller.signal.aborted) setServer({ query, kind, items: null, total: 0, counts: null, fuzzy: false, failed: true }); });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, kind]);

  const fromServer = server.query === query && server.kind === kind && server.items !== null;
  const fellBack = server.query === query && server.kind === kind && server.failed;
  // 서버 답이 없으면 브라우저 검색(문제만). 노트 탭에서는 서버 답을 기다린다
  const localItems = kind === 'all' || kind === 'question' ? localHits.map(local => ({ item: { kind: 'question' }, local })) : [];
  const items = fromServer ? server.items : localItems;
  const total = fromServer ? Math.max(server.total, items.length) : localItems.length;
  const counts = fromServer || (server.query === query && server.counts) ? server.counts : null;
  const unit = kind === 'question' || (!fromServer && kind === 'all') ? '문제' : '건';

  return (
    <div className="fade-in">
      <div className="page-header">
        <Link to="/" className="back-link">← 홈으로</Link>
        <h1>검색</h1>
        <p>문제 {INDEX.length.toLocaleString()}개와 전공노트, 웹노트를 한 번에 찾아요.</p>
        <input
          className="exam-search"
          type="search"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="궁금한 개념을 입력하세요"
          aria-label="검색어"
          maxLength={100}
          autoFocus
        />
      </div>

      {words.length > 0 && (
        <div className="sr-tabs" role="tablist" aria-label="검색 종류">
          {KINDS.map(k => (
            <button key={k.key} type="button" role="tab" aria-selected={kind === k.key}
              className={kind === k.key ? 'on' : ''} onClick={() => setKind(k.key)}>
              {k.label}{counts && <small>{k.key === 'all' ? KINDS.reduce((sum, x) => sum + (counts[x.key] ?? 0), 0) : counts[k.key] ?? 0}</small>}
            </button>
          ))}
        </div>
      )}

      {words.length === 0 ? (
        <section aria-label="추천 검색어">
          <h2 className="sr-suggest-title">이런 걸 찾아보세요</h2>
          <div className="sr-suggest">
            {SUGGEST.map(g => (
              <div key={g.name}>
                <b>{g.name}</b>
                <p>{g.words.map(w => <button key={w} type="button" onClick={() => setInput(w)}>{w}</button>)}</p>
              </div>
            ))}
          </div>
        </section>
      ) : items.length === 0 ? (
        fellBack && kind !== 'all' && kind !== 'question'
          ? <div className="empty"><div className="empty-icon">🔎</div>지금은 이 종류를 찾을 수 없어요. 잠시 뒤에 다시 해 주세요.</div>
          : !fromServer && kind !== 'all' && kind !== 'question'
            ? <p className="exam-note">찾는 중…</p>
            : <div className="empty"><div className="empty-icon">🔎</div>"{input.trim()}"에 맞는 결과가 없습니다.</div>
      ) : (
        <>
          <p className="exam-note exam-search-count">
            {fromServer && server.fuzzy ? '글자 그대로 맞는 글이 없어 비슷한 말이 들어 있는 글을 보여 줍니다. ' : ''}
            {total}{unit}{total > LIMIT ? ` 중 앞의 ${LIMIT}${unit}만 보여 줍니다. 단어를 더 넣어 좁혀 보세요.` : ''}
            {fellBack ? ' 지금은 기본 검색으로 문제만 찾았습니다.' : ''}
          </p>
          <div className="exam-review sr-list">
            {items.slice(0, LIMIT).map(({ item, local }) => local ? (
              <ReviewCard
                key={local.key}
                q={local.q}
                sections={local.bank.sections}
                extra={<>{item.match === 'meaning' && <span className="sr-meaning">뜻이 비슷함</span>}<Link to={local.to} className="exam-chip exam-search-bank">{local.bank.name} →</Link></>}
              />
            ) : (
              <DocResult key={`${item.kind}:${item.bank}:${item.id}`} item={item} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

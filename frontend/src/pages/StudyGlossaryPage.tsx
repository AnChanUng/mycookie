import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GlossaryAnswer, GlossaryCard, RatingButtons } from '../components/StudyGlossary';
import { useGlossary } from '../hooks/studyGlossaryContext';
import { dueTerms, RATINGS, RATING_HINTS, normalizeTerm, isMastered } from '../data/studyGlossary';
import { privatePath } from '../privatePath';
import '../pages/InterviewHub.css';

const VIEWS = [['today', '오늘 복습'], ['all', '학습 중'], ['completed', '학습 완료']];

export default function StudyGlossaryPage() {
  const glossary = useGlossary();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState(params.get('view') === 'completed' ? 'completed' : params.has('term') ? 'all' : 'today');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [focus, setFocus] = useState(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  if (!glossary) return null;
  const { rows } = glossary;
  const ready = glossary.status === 'ready';
  const today = dueTerms(rows, now);
  const active = rows.filter(row => !isMastered(row));
  const completed = rows.filter(isMastered);
  const counts = { today: today.length, all: active.length, completed: completed.length };
  const chosen = params.get('term');
  const filtered = (view === 'completed' ? completed : view === 'today' && !query.trim() && !chosen ? today : active).filter(row =>
    (!chosen || row.id === chosen) && (status === 'all' || row.rating === status)
    && (!query.trim() || normalizeTerm(row.term + ' ' + row.answer).includes(normalizeTerm(query))));
  const changeView = next => { setView(next); setParams({}, { replace: true }); setStatus('all'); setQuery(''); };
  // 하나씩 보기는 연 순간의 목록을 따른다(복습해서 오늘 목록에서 빠져도 이어서 넘길 수 있게)
  const openFocus = (id = null) => filtered.length && setFocus({ ids: filtered.map(r => r.id), start: Math.max(0, filtered.findIndex(r => r.id === id)) });
  const emptyText = !rows.length ? '아직 등록한 용어가 없어요. 첫 용어를 추가해 보세요.'
    : view === 'completed' && !query ? '학습 완료한 용어가 없어요.'
      : view === 'all' && !active.length && !query ? '모든 용어를 학습 완료했어요.'
        : view === 'today' && !query && status === 'all' && !chosen ? '오늘 복습할 용어를 모두 확인했어요.' : '일치하는 용어가 없어요.';

  return <div className="gl-page fade-in">
    <header className="gl-head">
      <Link to={privatePath()} className="back-link">← 면접 준비</Link>
      <div className="gl-page-head">
        <div><h1>기술 용어집</h1><p>용어를 보고 먼저 말로 설명한 뒤 답변을 열어 확인해요.</p></div>
        <button type="button" className="gl-add" disabled={!ready || glossary.saving} onClick={() => glossary.open()}>+ 용어 추가</button>
      </div>
    </header>
    {glossary.status === 'loading' && <p role="status">용어집을 불러오는 중…</p>}
    {glossary.status === 'error' && <p role="alert" className="gl-error">{glossary.error} <button onClick={glossary.reload}>다시 불러오기</button></p>}
    {ready && <>
      <div className="gl-tabs" role="group" aria-label="용어 목록">{VIEWS.map(([id, label]) =>
        <button key={id} type="button" aria-pressed={view === id} onClick={() => changeView(id)}>{label} ({counts[id]})</button>)}</div>
      <div className="gl-toolbar">
        <input type="search" aria-label="용어 검색" value={query} onChange={e => { setQuery(e.target.value); setParams({}, { replace: true }); }} placeholder="용어, 답변 검색" />
        {view !== 'completed' && <select aria-label="학습 상태 필터" value={status} onChange={e => setStatus(e.target.value)}><option value="all">모든 상태</option>{Object.entries(RATINGS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>}
        <button type="button" className="ih-focus-btn" disabled={!filtered.length} onClick={() => openFocus()}>하나씩 보기</button>
      </div>
      {chosen && <button type="button" className="gl-clear" onClick={() => changeView('all')}>학습 중인 용어 모두 보기</button>}
      {glossary.error && <p role="alert" className="gl-error">{glossary.error}</p>}
      {!filtered.length && <div className="gl-empty">{emptyText}</div>}
      <section className="gl-list" aria-label="기술 용어 목록">{filtered.map(row => <GlossaryCard key={row.id} row={row} onFocus={() => openFocus(row.id)} />)}</section>
    </>}
    {focus && <GlossaryFocus ids={focus.ids} start={focus.start} onClose={() => setFocus(null)} />}
  </div>;
}

/** 하나씩 보기: 용어 한 장씩 크게. 답변을 연 뒤 얼마나 아는지 고르면 저장하고 다음 장으로 넘어간다.
 *  ← → 넘기기, 스페이스 답변, 1 2 3 복습, Esc 닫기 */
function GlossaryFocus({ ids, start, onClose }: { ids?; start?; onClose? }) {
  const glossary = useGlossary();
  const [index, setIndex] = useState(start);
  const [shown, setShown] = useState(false);
  const dialog = useRef(null);
  // 지운 용어는 건너뛰고, 고친 내용과 복습 상태는 지금 목록에서 읽는다
  const deck = ids.map(id => glossary.rows.find(r => r.id === id)).filter(Boolean);
  const at = Math.min(index, deck.length - 1);
  const row = deck[at];
  const last = at === deck.length - 1;
  const go = useCallback(step => { setIndex(i => Math.min(deck.length - 1, Math.max(0, Math.min(i, deck.length - 1) + step))); setShown(false); }, [deck.length]);
  const rate = useCallback(async rating => {
    if (!row || glossary.saving || isMastered(row)) return;
    if (await glossary.rate(row.id, rating) && !last) go(1);
  }, [row, glossary, last, go]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => { document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);
  useEffect(() => {
    const onKey = e => {
      if (e.target?.closest?.('dialog')) return; // 용어 수정 창이 열려 있으면 그 창이 키를 쓴다
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ' && e.target === dialog.current) { e.preventDefault(); setShown(v => !v); }
      else if (shown && ['1', '2', '3'].includes(e.key)) void rate(Object.keys(RATINGS)[Number(e.key) - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose, rate, shown]);
  useEffect(() => { if (!row) onClose(); }, [row, onClose]);
  if (!row) return null;
  const mastered = isMastered(row);

  return <div className="ih-focus gl-focus" role="dialog" aria-modal="true" aria-label="용어 하나씩 보기" tabIndex={-1} ref={dialog}>
    <div className="ih-focus-bar">
      <span className="ih-focus-count">{at + 1} / {deck.length}</span>
      {row.rating && row.lastReviewedAt > 0 && <span className="ih-tag ih-tag--soft">지난번: {RATINGS[row.rating]}</span>}
      {mastered && <span className="ih-tag">완전히 이해함</span>}
      <span className="ih-focus-spacer" />
      <button type="button" className="ih-ghost" disabled={glossary.saving} onClick={() => glossary.edit(row)}>수정</button>
      <button type="button" className="ih-ghost" onClick={onClose} aria-label="하나씩 보기 닫기">닫기</button>
    </div>
    <div className="ih-focus-stage">
      <p className="ih-focus-parent">이 용어를 면접에서 설명해 보세요</p>
      <h2 className="ih-focus-q">{row.term}</h2>
      {!row.answer
        ? <button type="button" className="ih-focus-reveal" onClick={() => glossary.edit(row)}>모범답변 작성</button>
        : shown ? <GlossaryAnswer row={row} big /> : <button type="button" className="ih-focus-reveal" onClick={() => setShown(true)}>답변 보기</button>}
      {(shown || !row.answer) && !mastered && <div className="gl-focus-rate">
        <p>얼마나 알고 있었나요? <small>고르면 저장하고 다음으로 넘어가요</small></p>
        <RatingButtons row={row} disabled={glossary.saving} label={row.term + ' 학습 상태'} onRate={rate} />
        <p className="gl-focus-hints">{Object.entries(RATINGS).map(([id, label], i) => <span key={id}>{i + 1} {label}: {RATING_HINTS[id]}</span>)}</p>
      </div>}
      {glossary.error && <p role="alert" className="gl-error">{glossary.error}</p>}
    </div>
    <div className="ih-focus-nav">
      <button type="button" disabled={at === 0} onClick={() => go(-1)}>← 이전</button>
      <span className="ih-focus-hint">← → 넘기기, 스페이스 답변, 1 2 3 복습, Esc 닫기</span>
      <button type="button" disabled={last} onClick={() => go(1)}>다음 →</button>
    </div>
  </div>;
}

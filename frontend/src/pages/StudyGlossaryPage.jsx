import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GlossaryCard } from '../components/StudyGlossary';
import { useGlossary } from '../hooks/studyGlossaryContext';
import { dueTerms, RATINGS, normalizeTerm, isMastered } from '../data/studyGlossary';
import { privatePath } from '../privatePath';

export default function StudyGlossaryPage() {
  const glossary = useGlossary();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState(params.has('term') ? 'all' : 'today');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  if (!glossary) return null;
  const { rows } = glossary;
  const ready = glossary.status === 'ready';
  const today = dueTerms(rows, now);
  const active = rows.filter(row => !isMastered(row));
  const completed = rows.filter(isMastered);
  const chosen = params.get('term');
  const filtered = (view === 'completed' ? completed : view === 'today' && !query.trim() && !chosen ? today : active).filter(row =>
    (!chosen || row.id === chosen) && (status === 'all' || row.rating === status)
    && (!query.trim() || normalizeTerm(row.term + ' ' + row.answer).includes(normalizeTerm(query))));
  const changeView = next => { setView(next); setParams({}, { replace: true }); setStatus('all'); setQuery(''); };
  return <div className="gl-page fade-in">
    <Link to={privatePath()} className="back-link">← 면접 준비</Link>
    <div className="gl-page-head"><div><h1>나의 기술 용어집</h1><p>모르는 개념을 모으고, 답변을 가린 채 반복해서 기억하세요.</p></div>
      <button type="button" className="gl-primary" disabled={!ready || glossary.saving} onClick={() => glossary.open()}>+ 용어 추가</button></div>
    {glossary.status === 'loading' && <p role="status">용어집을 불러오는 중…</p>}
    {glossary.status === 'error' && <p role="alert" className="gl-error">{glossary.error} <button onClick={glossary.reload}>다시 불러오기</button></p>}
    {ready && <>
      <div className="gl-stats">
        <div><span>전체 용어</span><strong>{rows.length}</strong></div>
        <div><span>복습할 용어</span><strong>{active.filter(r => (r.dueAt || 0) <= now).length}</strong></div>
        <div><span>학습 완료</span><strong>{completed.length}</strong></div>
      </div>
      <div className="gl-toolbar">
        <div className="gl-tabs" aria-label="용어 목록"><button type="button" aria-pressed={view === 'today'} onClick={() => changeView('today')}>오늘 복습 ({today.length})</button><button type="button" aria-pressed={view === 'all'} onClick={() => changeView('all')}>학습 중 ({active.length})</button><button type="button" aria-pressed={view === 'completed'} onClick={() => changeView('completed')}>학습 완료 ({completed.length})</button></div>
        <input type="search" aria-label="용어 검색" value={query} onChange={e => {setQuery(e.target.value); setParams({}, { replace: true });}} placeholder="용어, 답변 검색" />
        {view !== 'completed' && <select aria-label="학습 상태 필터" value={status} onChange={e => setStatus(e.target.value)}><option value="all">모든 상태</option>{Object.entries(RATINGS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>}
      </div>
      {chosen && <button type="button" className="gl-clear" onClick={() => changeView('all')}>학습 중인 용어 보기</button>}
      {glossary.error && <p role="alert" className="gl-error">{glossary.error}</p>}
      {!filtered.length && <div className="gl-empty">{!rows.length ? '아직 등록한 용어가 없어요. 첫 용어를 추가해 보세요.' : view === 'completed' && !query ? '학습 완료한 용어가 없어요.' : view === 'all' && !active.length && !query ? '모든 용어를 학습 완료했어요.' : view === 'today' && !query && status === 'all' && !chosen ? '오늘 복습할 용어를 모두 확인했어요.' : '일치하는 용어가 없어요.'}</div>}
      <section className="gl-grid" aria-label="기술 용어 목록">{filtered.map(row => <GlossaryCard key={row.id} row={row} />)}</section>
      <p className="gl-foot">모름은 10분 뒤, 헷갈림은 하루 뒤, 잘 알아요는 연속 복습에 따라 1·3·7·14일 뒤 다시 보여요. 완전히 이해한 용어는 체크하면 복습에서 숨겨지고, 학습 완료 탭에서 다시 꺼낼 수 있어요.</p>
    </>}
  </div>;
}

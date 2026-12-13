import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api';
import { account } from '../sync';
import { readPrivate, writePrivate, privateProblem } from '../privateDocs';
import { forgetPrivate } from '../hooks/usePrivateDoc';
import { privatePath } from '../privatePath';
import { GLOSSARY_KEY, RATINGS, glossaryRows, saveTerm, reviewTerm, dueTerms, cleanTerm, draftForTerm, cleanSources, isMastered, setMastered } from '../data/studyGlossary';
import { GlossaryContext, useGlossary } from '../hooks/studyGlossaryContext';
import './StudyGlossary.css';

const errorText = e => e?.response?.data?.error || (e?.response ? '용어집을 저장하거나 불러오지 못했어요.' : e?.message) || '잠시 후 다시 시도해 주세요.';

export function GlossaryProvider({ children }) {
  const token = account()?.token || '';
  const [state, setState] = useState({ status: 'loading', rows: [], error: '' });
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState(null);
  const busy = useRef(false);
  const location = useLocation();
  const reload = useCallback(async () => {
    try {
      const { data } = await readPrivate(GLOSSARY_KEY, token);
      if (account()?.token !== token) return;
      setState({ status: 'ready', rows: glossaryRows(data), error: '' });
    } catch (e) {
      if (account()?.token === token) setState({ status: 'error', rows: [], error: errorText(e) });
    }
  }, [token]);
  useEffect(() => { void reload(); }, [reload]);
  async function mutate(operation) {
    if (busy.current || state.status !== 'ready') return false;
    busy.current = true; setSaving(true);
    try {
      // 편집을 시작한 시점의 값으로 덮지 않고, 저장 직전에 서버 문서를 읽어 변경을 적용한다.
      const { data } = await readPrivate(GLOSSARY_KEY, token);
      const rows = operation(glossaryRows(data));
      const value = { version: 1, terms: rows };
      const problem = privateProblem(GLOSSARY_KEY, value);
      if (problem) throw new Error(problem);
      if (account()?.token !== token) return false;
      await writePrivate(GLOSSARY_KEY, value, token);
      if (account()?.token !== token) return false;
      forgetPrivate(GLOSSARY_KEY);
      setState({ status: 'ready', rows, error: '' });
      return true;
    } catch (e) {
      if (account()?.token === token) setState(s => ({ ...s, error: errorText(e) }));
      return false;
    } finally { busy.current = false; setSaving(false); }
  }
  const open = (term = '', item = null) => {
    if (state.status !== 'ready') return;
    setState(s => ({ ...s, error: '' }));
    const related = item ? { id: item.answerId || item.id, question: item.question, topic: item.topic, path: location.pathname + location.search } : null;
    setDialog({ term: cleanTerm(term), related });
  };
  const edit = row => { setState(s => ({ ...s, error: '' })); setDialog(row); };
  const value = { ...state, saving, reload, open, edit,
    rate: (id, rating) => mutate(rows => reviewTerm(rows, id, rating)),
    complete: (id, mastered) => mutate(rows => setMastered(rows, id, mastered)),
    remove: id => mutate(rows => {
      if (!rows.some(r => r.id === id)) throw new Error('이미 삭제된 용어예요.');
      return rows.filter(r => r.id !== id);
    }),
  };
  return <GlossaryContext.Provider value={value}>{children}
    {dialog && <GlossaryEditor key={dialog.id || 'new'} initial={dialog} saving={saving} error={state.error}
      close={() => { if (!busy.current) setDialog(null); }} submit={async form => {
        const ok = await mutate(rows => saveTerm(rows, form, dialog.id));
        if (ok) setDialog(null);
      }} />}
  </GlossaryContext.Provider>;
}

function GlossaryEditor({ initial, saving, error, close, submit }) {
  const starter = !initial.id && draftForTerm(initial.term);
  const [form, setForm] = useState({ term: initial.term || '', answer: initial.answer || starter?.answer || '', origin: initial.origin || starter?.origin || 'manual',
    sources: initial.sources || starter?.sources || [], related: initial.related || null });
  const [drafting, setDrafting] = useState(false);
  const [aiError, setAiError] = useState('');
  const [remaining, setRemaining] = useState(null);
  const dialog = useRef(null);
  const change = (key, value) => setForm(f => ({ ...f, [key]: value }));
  useEffect(() => {
    const el = dialog.current;
    // 실제 모달을 사용해 면접 화면의 키보드 이동과 초점이 섞이지 않게 한다.
    if (el?.showModal) el.showModal();
    return () => el?.close?.();
  }, []);
  function reference() {
    const row = draftForTerm(form.term);
    if (!row) { setAiError('등록된 기본 설명이 없어요. 직접 작성하거나 AI 초안을 요청할 수 있어요.'); return; }
    setForm(f => ({ ...f, answer: row.answer, sources: row.sources, origin: 'reference' }));
    setAiError('');
  }
  async function ask() {
    const term = cleanTerm(form.term);
    if (!term || drafting) return;
    setDrafting(true); setAiError('');
    try {
      // 기술 용어만 전달한다. 면접 질문/답변, 개인 학습 기록은 요청에 포함하지 않는다.
      const { data } = await api.post('/chatbot/ask', { message: `${term}의 기술 개념을 면접에서 말할 수 있도록 핵심 정의와 특징을 한국어 2~3문장으로 설명해 주세요.` },
        { timeout: 32000, headers: { Authorization: 'Bearer ' + (account()?.token || '') } });
      setRemaining(data?.remainingToday ?? null);
      if (data?.status !== 'ANSWERED' || !data.answer) throw new Error('답변 초안을 받지 못했어요. 직접 작성하거나 다시 시도해 주세요.');
      setForm(f => ({ ...f, answer: String(data.answer).slice(0, 3000), sources: cleanSources(data.sources), origin: 'ai' }));
    } catch (e) { setAiError(errorText(e)); }
    finally { setDrafting(false); }
  }
  return <dialog ref={dialog} className="gl-dialog" aria-label={initial.id ? '용어 수정' : '용어 추가'}
    onCancel={e => { e.preventDefault(); if (!saving && !drafting) close(); }} onKeyDown={e => e.stopPropagation()}>
    <form onSubmit={e => { e.preventDefault(); if (!saving && !drafting) void submit(form); }}>
      <header><h2>{initial.id ? '용어 수정' : '용어 추가'}</h2><button type="button" onClick={close} disabled={saving || drafting} aria-label="용어 편집 닫기">닫기</button></header>
      <label>기술 용어<input autoFocus value={form.term} maxLength={100} required disabled={saving || drafting} onChange={e => {
        const term = e.target.value;
        setForm(f => ({ ...f, term, ...(f.origin !== 'manual' ? { origin: 'manual', sources: [] } : {}) }));
      }} placeholder="예: 멱등성" /></label>
      <div className="gl-actions">
        <button type="button" disabled={!form.term.trim() || saving || drafting} onClick={reference}>기본 설명 찾기</button>
        <button type="button" disabled={!form.term.trim() || saving || drafting} onClick={ask}>{drafting ? '초안 작성 중…' : 'AI 답변 초안'}</button>
      </div>
      <small>AI 요청에는 입력한 용어만 전송하며 기존 챗봇 한도를 사용해요. 개인정보는 입력하지 마세요.</small>
      {remaining !== null && <small>오늘 남은 AI 질문 {remaining}회</small>}
      {aiError && <p role="alert" className="gl-error">{aiError}</p>}
      <label>모범답변<textarea rows={5} maxLength={3000} required value={form.answer} disabled={saving || drafting} onChange={e => {
        const answer = e.target.value; setForm(f => ({ ...f, answer, origin: f.origin === 'ai-checked' ? 'ai' : f.origin === 'reference' ? 'manual' : f.origin }));
      }} placeholder="핵심 정의와 특징을 2~3문장으로 정리하세요." /></label>
      {form.origin === 'ai' && <p className="gl-warning">AI 초안이에요. 출처가 있더라도 내용의 정확성을 직접 확인해 주세요.</p>}
      <SourceLinks sources={form.sources} />
      {(form.origin === 'ai' || form.origin === 'ai-checked') && <label className="gl-check"><input type="checkbox" checked={form.origin === 'ai-checked'} onChange={e => change('origin', e.target.checked ? 'ai-checked' : 'ai')} /> 검토 완료로 표시</label>}
      {form.related && <small>연결 질문: {form.related.question}</small>}
      {error && <p role="alert" className="gl-error">{error}</p>}
      <button type="submit" className="gl-primary" disabled={saving || drafting || !form.term.trim() || !form.answer.trim()}>{saving ? '저장 중…' : '용어집에 저장'}</button>
    </form>
  </dialog>;
}

function SourceLinks({ sources }) {
  const rows = cleanSources(sources);
  return rows.length > 0 && <div className="gl-sources">{rows.map((s, i) => <a key={i} href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a>)}</div>;
}

// 답변 또는 질문에서 드래그한 기술 용어를 바로 가져온다. 선택이 없으면 직접 입력한다.
export function GlossaryCapture({ item }) {
  const glossary = useGlossary();
  const selected = useRef('');
  if (!glossary || glossary.status !== 'ready') return null;
  return <button type="button" className="gl-capture" onPointerDown={() => { selected.current = window.getSelection?.()?.toString().trim() || ''; }}
    onClick={() => { const text = selected.current || window.getSelection?.()?.toString().trim() || ''; selected.current = ''; glossary.open(text.length <= 100 ? text : '', item); }}>+ 용어 추가</button>;
}

export function GlossaryCard({ row }) {
  const glossary = useGlossary();
  const [shown, setShown] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const rating = RATINGS[row.rating] || RATINGS.unknown;
  const mastered = isMastered(row);
  return <article className="gl-card">
    <div className="gl-card-head"><h3>{row.term}</h3><span className={'gl-rating gl-rating--' + (mastered ? 'known' : row.rating)}>{mastered ? '학습 완료' : rating}</span></div>
    <div className="gl-actions">
      <button type="button" aria-expanded={shown} onClick={() => setShown(v => !v)}>{shown ? '답변 숨기기' : '모범답변 보기'}</button>
      <button type="button" disabled={glossary.saving} onClick={() => glossary.edit(row)} aria-label={row.term + ' 수정'}>수정</button>
      <button type="button" disabled={glossary.saving} onClick={() => setConfirm(true)} aria-label={row.term + ' 삭제'}>삭제</button>
    </div>
    {confirm && <div className="gl-confirm"><p>이 용어와 복습 기록을 삭제할까요?</p><button type="button" disabled={glossary.saving} onClick={() => glossary.remove(row.id)}>삭제 확인</button><button type="button" onClick={() => setConfirm(false)}>취소</button></div>}
    {shown && <div className="gl-answer"><p>{row.answer}</p>{row.origin === 'ai' && <small className="gl-warning">미검증 AI 초안</small>}
      <SourceLinks sources={row.sources} />
      {row.related && <small>연결 질문: {row.related.path ? <Link to={row.related.path}>{row.related.question}</Link> : row.related.question}</small>}</div>}
    {!mastered && <div className="gl-review" aria-label={row.term + ' 학습 상태'}>{Object.entries(RATINGS).map(([id, label]) =>
      <button key={id} type="button" disabled={glossary.saving} aria-pressed={row.rating === id} onClick={() => glossary.rate(row.id, id)}>{label}</button>)}</div>}
    {!mastered && !!row.lastReviewedAt && <small className="gl-next">{row.dueAt ? `다음 복습: ${new Date(row.dueAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}` : '지금 복습할 수 있어요.'}</small>}
    <label className="gl-mastered"><input type="checkbox" checked={mastered} disabled={glossary.saving}
      aria-label={row.term + ' 학습 완료'} onChange={e => glossary.complete(row.id, e.target.checked)} />
      <span>완전히 이해함 <small>{mastered ? '체크 해제 시 다시 복습' : '체크하면 복습 목록에서 숨기기'}</small></span>
    </label>
  </article>;
}

export function TodayGlossary() {
  const glossary = useGlossary();
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  if (!glossary || glossary.status !== 'ready') return null;
  const rows = dueTerms(glossary.rows, now);
  return <section className="gl-today" aria-label="오늘의 복습 용어">
    <div><h2>오늘의 복습 용어 <span>{rows.length}개</span></h2><p>{rows.length ? '답을 떠올린 뒤 확인하고 학습 상태를 기록하세요.' : '지금 복습할 용어를 모두 확인했어요.'}</p></div>
    <Link to={privatePath('study-glossary')} className="gl-primary">용어집 열기</Link>
    {rows.length > 0 && <div className="gl-today-terms">{rows.map(r => <Link key={r.id} to={privatePath('study-glossary') + '?term=' + encodeURIComponent(r.id)}>{r.term}</Link>)}</div>}
  </section>;
}

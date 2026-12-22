import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api';
import { account } from '../sync';
import { readPrivate, writePrivate, privateProblem } from '../privateDocs';
import { forgetPrivate } from '../hooks/usePrivateDoc';
import { privatePath } from '../privatePath';
import { GLOSSARY_KEY, RATINGS, RATING_HINTS, glossaryRows, saveTerm, reviewTerm, dueTerms, cleanTerm, draftForTerm, cleanSources, isMastered, setMastered, normalizeTerm } from '../data/studyGlossary';
import { GlossaryContext, useGlossary } from '../hooks/studyGlossaryContext';
import type { GlossaryForm, GlossarySource, GlossaryStore, GlossaryTerm } from '../types/glossary';
import type { InterviewQuestion } from '../types/interview';
import './StudyGlossary.css';

// 편집 창에 넘기는 값. 새 용어면 id가 없다. token은 창을 연 계정이다
type GlossaryDialog = Partial<GlossaryTerm> & { token: string };

const errorText = (e?: { message?: string; response?: { data?: { error?: string } } }): string => e?.response?.data?.error || (e?.response ? '용어집을 저장하거나 불러오지 못했어요.' : e?.message) || '잠시 후 다시 시도해 주세요.';

export function GlossaryProvider({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const token = account()?.token || '';
  const [state, setState] = useState<{ token?: string; status: string; rows: GlossaryTerm[]; error: string }>({ status: 'loading', rows: [], error: '' });
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<GlossaryDialog | null>(null);
  const [notice, setNotice] = useState<{ token: string; term: string } | null>(null);
  const busy = useRef(false);
  const location = useLocation();
  const reload = useCallback(async () => {
    if (!enabled || !token) return;
    try {
      const { data } = await readPrivate(GLOSSARY_KEY, token);
      if (account()?.token !== token) return;
      setState({ token, status: 'ready', rows: glossaryRows(data), error: '' });
    } catch (e) {
      if (account()?.token === token) setState({ token, status: 'error', rows: [], error: errorText(e) });
    }
  }, [token, enabled]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  const current = enabled && token && state.token === token;
  async function mutate(operation: (rows: GlossaryTerm[]) => GlossaryTerm[]) {
    if (!current || busy.current || state.status !== 'ready') return false;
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
      setState({ token, status: 'ready', rows, error: '' });
      return true;
    } catch (e) {
      if (account()?.token === token) setState(s => ({ ...s, error: errorText(e) }));
      return false;
    } finally { busy.current = false; setSaving(false); }
  }
  const open = (term = '', item: InterviewQuestion | null = null) => {
    if (!current || state.status !== 'ready') return;
    setState(s => ({ ...s, error: '' }));
    const related = item ? { id: item.answerId || item.id, question: item.question, topic: item.topic, path: item.path || location.pathname + location.search + location.hash } : null;
    const previous = term && state.rows.find(row => normalizeTerm(row.term) === normalizeTerm(term));
    setDialog(previous ? { ...previous, related: previous.related || related, token } : { term: cleanTerm(term), related, token });
  };
  const edit = (row: GlossaryTerm) => { setState(s => ({ ...s, error: '' })); setDialog({ ...row, token }); };
  const value: GlossaryStore = { status: state.status, rows: state.rows, error: state.error, saving, reload, open, edit,
    rate: (id, rating) => mutate(rows => reviewTerm(rows, id, rating)),
    complete: (id, mastered) => mutate(rows => setMastered(rows, id, mastered)),
    remove: id => mutate(rows => {
      if (!rows.some(r => r.id === id)) throw new Error('이미 삭제된 용어예요.');
      return rows.filter(r => r.id !== id);
    }),
  };
  const noticeRow = notice && state.rows.find(row => normalizeTerm(row.term) === normalizeTerm(notice.term));
  const noticePath = privatePath('study-glossary') + (noticeRow ? `?term=${encodeURIComponent(noticeRow.id)}${isMastered(noticeRow) ? '&view=completed' : ''}` : '');
  return <GlossaryContext.Provider value={!enabled ? null : current ? value : { ...value, status: 'loading', rows: [], error: '' }}>{children}
    {current && dialog?.token === token && <GlossaryEditor key={dialog.id || 'new'} initial={dialog} saving={saving} error={state.error}
      close={() => { if (!busy.current) setDialog(null); }} submit={async form => {
        const ok = await mutate(rows => saveTerm(rows, form, dialog.id));
        if (ok) { setDialog(null); if (dialog.related && location.pathname !== privatePath('study-glossary')) setNotice({ token, term: cleanTerm(form.term) }); }
      }} />}
    {current && notice?.token === token && <div className="gl-notice" role="status"><span>{notice.term} 저장 완료</span><Link to={noticePath} onClick={() => setNotice(null)}>용어집 보기</Link></div>}
  </GlossaryContext.Provider>;
}

function GlossaryEditor({ initial, saving, error, close, submit }: { initial: GlossaryDialog; saving: boolean; error?: string; close: () => void; submit: (form: GlossaryForm) => void }) {
  const starter = !initial.id && draftForTerm(initial.term);
  const [form, setForm] = useState<GlossaryForm>({ term: initial.term || '', answer: initial.answer || starter?.answer || '', origin: initial.origin || starter?.origin || 'manual',
    sources: initial.sources || starter?.sources || [], related: initial.related || null });
  const [drafting, setDrafting] = useState(false);
  const [aiError, setAiError] = useState('');
  const [remaining, setRemaining] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const change = (key: 'term' | 'answer' | 'origin', value: string) => setForm(f => ({ ...f, [key]: value }));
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
      <small>AI에는 용어만 전송됩니다. 챗봇 한도를 쓰고, 개인정보는 넣지 마세요.</small>
      {remaining !== null && <small>오늘 남은 AI 질문 {remaining}회</small>}
      {aiError && <p role="alert" className="gl-error">{aiError}</p>}
      <label>모범답변 (선택)<textarea rows={5} maxLength={3000} value={form.answer} disabled={saving || drafting} onChange={e => {
        const answer = e.target.value; setForm(f => ({ ...f, answer, origin: f.origin === 'ai-checked' ? 'ai' : f.origin === 'reference' ? 'manual' : f.origin }));
      }} placeholder="용어만 저장한 뒤 나중에 답변을 작성할 수 있어요." /></label>
      {form.origin === 'ai' && <p className="gl-warning">AI 초안은 정확성을 확인한 뒤 저장하세요.</p>}
      <SourceLinks sources={form.sources} />
      {(form.origin === 'ai' || form.origin === 'ai-checked') && <label className="gl-check"><input type="checkbox" checked={form.origin === 'ai-checked'} onChange={e => change('origin', e.target.checked ? 'ai-checked' : 'ai')} /> 검토 완료로 표시</label>}
      {form.related && <small>연결 질문: {form.related.question}</small>}
      {error && <p role="alert" className="gl-error">{error}</p>}
      <button type="submit" className="gl-primary" disabled={saving || drafting || !form.term.trim()}>{saving ? '저장 중…' : '용어집에 저장'}</button>
    </form>
  </dialog>;
}

function SourceLinks({ sources }: { sources?: GlossarySource[] }) {
  const rows: GlossarySource[] = cleanSources(sources);
  return rows.length > 0 && <div className="gl-sources">{rows.map((s, i) => <a key={i} href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a>)}</div>;
}

// 답변 또는 질문에서 드래그한 기술 용어를 바로 가져온다. 선택이 없으면 직접 입력한다.
export function GlossaryCapture({ item }: { item?: InterviewQuestion }) {
  const glossary = useGlossary();
  const selected = useRef('');
  if (!glossary || glossary.status !== 'ready') return null;
  return <button type="button" className="gl-capture" title="모르는 용어를 드래그한 뒤 누르면 용어집에 저장할 수 있어요." onPointerDown={() => { selected.current = window.getSelection?.()?.toString().trim() || ''; }}
    onClick={() => { const text = selected.current || window.getSelection?.()?.toString().trim() || ''; selected.current = ''; glossary.open(text.length <= 100 ? text : '', item); }}>+ 용어집에 추가</button>;
}

const dueText = (row: GlossaryTerm) => (row.dueAt ? `다음 복습 ${new Date(row.dueAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}` : '지금 복습할 수 있어요');

/** 모범답변 본문. 연결 질문과 출처를 함께 보여 준다 */
export function GlossaryAnswer({ row, big = false }: { row: GlossaryTerm; big?: boolean }) {
  return <div className={`gl-answer${big ? ' gl-answer--big' : ''}`}>
    <p>{row.answer}</p>
    {row.origin === 'ai' && <small className="gl-warning">아직 확인하지 않은 AI 초안이에요</small>}
    <SourceLinks sources={row.sources} />
    {row.related && <small className="gl-related">연결 질문: {row.related.path ? <Link to={row.related.path}>{row.related.question}</Link> : row.related.question}</small>}
  </div>;
}

/** 얼마나 아는지 고르는 단추 세 개 */
export function RatingButtons({ row, disabled, onRate, label }: { row: GlossaryTerm; disabled?: boolean; onRate: (rating: string) => void; label: string }) {
  return <div className="gl-review" role="group" aria-label={label}>{Object.entries(RATINGS).map(([id, text]) =>
    <button key={id} type="button" className={`gl-rate gl-rate--${id}`} disabled={disabled} aria-pressed={row.rating === id} title={RATING_HINTS[id as keyof typeof RATINGS]} onClick={() => onRate(id)}>
      {text}
    </button>)}</div>;
}

export function GlossaryCard({ row, onFocus }: { row: GlossaryTerm; onFocus?: () => void }) {
  const glossary = useGlossary();
  const [shown, setShown] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const mastered = isMastered(row);
  return <article className={`gl-card${mastered ? ' is-mastered' : ''}`} id={'gl-' + row.id}>
    <div className="gl-card-head">
      <h3>{row.term}</h3>
      <div className="gl-tools">
        {onFocus && <button type="button" onClick={onFocus}>여기서부터 하나씩</button>}
        <button type="button" disabled={glossary.saving} onClick={() => glossary.edit(row)} aria-label={row.term + ' 수정'}>수정</button>
        <button type="button" className="gl-delete" disabled={glossary.saving} onClick={() => setConfirm(true)} aria-label={row.term + ' 삭제'}>삭제</button>
      </div>
    </div>
    {confirm && <div className="gl-confirm"><p>이 용어와 복습 기록을 삭제할까요?</p><button type="button" disabled={glossary.saving} onClick={() => glossary.remove(row.id)}>삭제 확인</button><button type="button" onClick={() => setConfirm(false)}>취소</button></div>}
    {row.answer
      ? <button type="button" className="gl-reveal" aria-expanded={shown} onClick={() => setShown(v => !v)}>{shown ? '답변 숨기기' : '모범답변 보기'}</button>
      : <button type="button" className="gl-reveal" disabled={glossary.saving} onClick={() => glossary.edit(row)}>모범답변 작성</button>}
    {shown && <GlossaryAnswer row={row} />}
    <div className="gl-card-foot">
      {!mastered && <RatingButtons row={row} disabled={glossary.saving} label={row.term + ' 학습 상태'} onRate={id => glossary.rate(row.id, id)} />}
      <div className="gl-foot-line">
        {!mastered && !!row.lastReviewedAt && <small className="gl-next">{dueText(row)}</small>}
        <label className="gl-mastered"><input type="checkbox" checked={mastered} disabled={glossary.saving}
          aria-label={row.term + ' 학습 완료'} onChange={e => glossary.complete(row.id, e.target.checked)} />
          완전히 이해함 <small>{mastered ? '해제하면 다시 복습' : '복습 목록에서 숨겨요'}</small>
        </label>
      </div>
    </div>
  </article>;
}

export function TodayGlossary() {
  const glossary = useGlossary();
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  if (!glossary || glossary.status !== 'ready') return null;
  const rows: GlossaryTerm[] = dueTerms(glossary.rows, now);
  return <section className="gl-today" aria-label="오늘의 복습 용어">
    <h2>오늘의 복습 용어 <span>{rows.length}개</span></h2>
    <Link to={privatePath('study-glossary')} className="gl-primary">용어집 열기</Link>
    {rows.length > 0 && <div className="gl-today-terms">{rows.map(r => <Link key={r.id} to={privatePath('study-glossary') + '?term=' + encodeURIComponent(r.id)}>{r.term}</Link>)}</div>}
  </section>;
}

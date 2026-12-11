import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import api from '../api';
import { account } from '../sync';
import { privatePath } from '../privatePath';
import { BACKEND_TOPICS } from '../data/backendQuestions';
import { AnswerCores, coreMarkdown, coreParts } from '../answerCore';
import { loadPrivate } from '../hooks/usePrivateDoc';
import { PRIVATE_DOCS } from '../privateDocs';
import {
  TECH_CATEGORIES, RESUME_CATEGORY, PERSONAL_CATEGORY, categoryName, depthName,
  buildCards, practiceCards, countByCategory, filterCards, focusDeck,
} from '../data/interviewHub';
import useChanungCompletion from '../hooks/useChanungCompletion';
import useOfficialInterviewEdits from '../hooks/useOfficialInterviewEdits';
import './InterviewHub.css';

// 면접 준비(소유자 전용). 기술 질문, 이력서 꼬리질문, 인성 질문을 한 화면에 모은다.
// 서버 자료는 소유자 권한으로만 받는다(화면 코드에 넣지 않는다). 권한 확인은 감싸는 RoleGate와 서버가 맡는다
const DOCS = ['resume-deck', 'tech-interview', 'official-interview-edits'];
// 공식 질문, 포트폴리오 기술 질문, 답변 핵심어도 서버 문서에서 받는다(여러 화면이 같이 쓰는 문서라 잠깐 기억해 둔 값을 쓴다).
// 핵심어 문서는 없어도 화면을 연다(굵은 표시만 빠진다)
const SHARED = ['interview-answers', 'portfolio-topics', 'answer-cores'];
const SHARED_OPTIONAL = ['answer-cores'];
const docLabel = key => PRIVATE_DOCS.find(d => d.key === key)?.label || key;
const headers = () => ({ Authorization: `Bearer ${account()?.token || ''}` });
const TABS = [{ id: 'all', name: '기술 전체' }, ...TECH_CATEGORIES];
const list = value => (Array.isArray(value) ? value : []);

// extras: 머리말 아래에 둘 다른 자료 바로가기(선택)
export default function InterviewHubPage({ back, extras = null }) {
  const [state, setState] = useState({ status: 'loading', docs: {} });
  const load = useCallback(() => {
    let alive = true;
    // 새 이력서 꼬리질문 문서를 모르는 서버(404)는 자료 없음으로 보고 예전 자료로 연다. 권한 오류(401, 403)는 그대로 실패로 둔다
    const read = key => api.get(`/private/docs/${key}`, { headers: headers(), timeout: 15000 })
      .then(({ data }) => [key, Array.isArray(data?.data) ? data.data : []])
      .catch(e => { if (key === 'resume-deck' && e?.response?.status === 404) return [key, []]; throw e; });
    const token = account()?.token || '';
    Promise.all([Promise.all(DOCS.map(read)), Promise.all(SHARED.map(key => loadPrivate(key, token)))])
      .then(([entries, shared]) => {
        if (!alive) return;
        const failed = shared.find(r => r.status === 'denied' || r.status === 'error');
        if (failed) { setState({ status: 'error', docs: {}, error: failed.error }); return; }
        const missing = SHARED.filter((key, i) => shared[i].status === 'empty' && !SHARED_OPTIONAL.includes(key));
        // 질문 자료가 빠진 채로 열면 학습 완료 기록에서 그 질문들이 빠질 수 있어, 없으면 열지 않고 알린다
        if (missing.length) { setState({ status: 'empty', docs: {}, missing }); return; }
        setState({ status: 'ready', docs: { ...Object.fromEntries(entries), ...Object.fromEntries(SHARED.map((key, i) => [key, shared[i].data])) } });
      })
      .catch(e => { if (alive) setState({ status: 'error', docs: {}, error: e?.response?.data?.error || '' }); });
    return () => { alive = false; };
  }, []);
  useEffect(() => load(), [load]);

  return <div className="ih-page fade-in">
    <header className="ih-head">
      <Link to={back.to} className="back-link">{back.label}</Link>
      <h1>면접 준비</h1>
      {extras}
    </header>
    {state.status === 'loading' && <p role="status">질문을 불러오는 중…</p>}
    {/* 일부만 받은 채로 열면 학습 완료 기록에서 그 질문들이 빠질 수 있어, 모두 받은 뒤에만 연다 */}
    {state.status === 'empty' && <p role="status">서버에 아직 자료가 없어요({state.missing.map(docLabel).join(', ')}). <Link to={privatePath('data')}>자료 관리</Link>에서 파일을 올려 주세요.</p>}
    {state.status === 'error' && <p role="alert">{state.error || '질문을 불러오지 못했어요.'} 로그인 상태를 확인하고 <button type="button" className="ih-link-btn" onClick={() => { setState({ status: 'loading', docs: {} }); load(); }}>다시 불러오기</button></p>}
    {state.status === 'ready' && <AnswerCores.Provider value={state.docs['answer-cores']?.ANSWER_CORES || {}}><Hub docs={state.docs} /></AnswerCores.Provider>}
  </div>;
}

function Hub({ docs }) {
  const user = account();
  // 인성 질문 수정, 삭제, 추가는 공식 질문 편집과 같은 서버 문서에 저장한다. 저장하면 그 문서로 카드를 다시 만든다
  const edits = useOfficialInterviewEdits(user?.token || '');
  const editRows = edits.ready ? edits.rows : docs['official-interview-edits'];
  const allCards = useMemo(() => buildCards({
    questions: list(docs['interview-answers']?.CHANUNG_QUESTIONS), techTopics: BACKEND_TOPICS,
    portfolioTopics: list(docs['portfolio-topics']?.PORTFOLIO_TECH_TOPICS), edits: editRows, docs,
  }), [docs, editRows]);
  const cards = useMemo(() => practiceCards(allCards), [allCards]);
  const ids = useMemo(() => allCards.map(c => c.id), [allCards]);
  const { completed, status, toggle, retry } = useChanungCompletion(user, ids, '', { bank: 'interview-hub-completion-v1', importBank: 'chanung-completion-v1' });
  const [params, setParams] = useSearchParams();
  // 지운 카테고리처럼 모르는 주소로 들어오면 기술 전체를 연다
  const tab = [...TABS, RESUME_CATEGORY, PERSONAL_CATEGORY].some(t => t.id === params.get('c')) ? params.get('c') : 'all';
  const [query, setQuery] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [focus, setFocus] = useState(null);
  const counts = countByCategory(cards);
  const techTotal = TECH_CATEGORIES.reduce((n, c) => n + counts[c.id], 0);
  const visible = filterCards(cards, { tab, query, hideDone, completed });
  const doneCount = cards.filter(c => completed.includes(c.id)).length;
  const hasDeck = Array.isArray(docs['resume-deck']) && docs['resume-deck'].length > 0;
  const choose = id => setParams(id === 'all' ? {} : { c: id }, { replace: true });
  const openFocus = (startCardId = null) => {
    const deck = focusDeck(visible);
    if (!deck.length) return;
    setFocus({ deck, start: Math.max(0, deck.findIndex(d => d.cardId === startCardId && d.followupIndex === 0)) });
  };
  const sections = tab === RESUME_CATEGORY.id
    ? [
      ['포트폴리오 기술', visible.filter(card => card.id.startsWith('portfolio-tech:'))],
      ['이력서 경험', visible.filter(card => !card.id.startsWith('portfolio-tech:'))],
    ]
    : TECH_CATEGORIES.map(c => [c.name, visible.filter(card => card.category === c.id)]);
  if (tab === PERSONAL_CATEGORY.id) sections.push([PERSONAL_CATEGORY.name, visible]);

  // 왼쪽에 카테고리 탭, 오른쪽에 질문 목록(좁은 화면에서는 탭이 위로 올라간다)
  return <><ol className="ih-priority" aria-label="준비 순서">
    <li><strong>자기소개서</strong><span>쓴 문장마다 꼬리질문이 나와요</span></li>
    <li><button type="button" className="ih-link-btn" onClick={() => choose(RESUME_CATEGORY.id)}>이력서, 포트폴리오</button><span>경험별 꼬리질문</span></li>
    <li><button type="button" className="ih-link-btn" onClick={() => choose(RESUME_CATEGORY.id)}>거기 나온 CS</button><span>포트폴리오 기술</span></li>
    <li><button type="button" className="ih-link-btn" onClick={() => choose('all')}>기본 지식</button><span>CS, 웹, 서버</span></li>
    <li className="ih-priority-side"><button type="button" className="ih-link-btn" onClick={() => choose(PERSONAL_CATEGORY.id)}>인성 {counts.personal}개</button><span>매번 나오니 함께</span></li>
  </ol>
  <div className="ih-layout">
    <nav className="ih-tabs" aria-label="면접 질문 카테고리">
      <span className="ih-side-label">기술</span>
      <div className="ih-tab-row">
        {TABS.filter(t => t.id === 'all' || counts[t.id]).map(t => (
          <button key={t.id} type="button" className="ih-tab" aria-pressed={tab === t.id} onClick={() => choose(t.id)}>
            {t.name}<small>{t.id === 'all' ? techTotal : counts[t.id]}</small>
          </button>
        ))}
      </div>
      <span className="ih-side-label">이력서, 인성</span>
      <div className="ih-tab-row ih-tab-row--sub">
        <button type="button" className="ih-tab ih-tab--template" aria-pressed={tab === RESUME_CATEGORY.id} onClick={() => choose(RESUME_CATEGORY.id)}>
          {RESUME_CATEGORY.name}<small>{counts.resume}</small>
        </button>
        <button type="button" className="ih-tab ih-tab--muted" aria-pressed={tab === PERSONAL_CATEGORY.id} onClick={() => choose(PERSONAL_CATEGORY.id)}>
          {PERSONAL_CATEGORY.name}<small>{counts.personal}</small>
        </button>
      </div>
    </nav>

    <div className="ih-main">
    <div className="ih-toolbar">
      <input type="search" aria-label="질문 검색" placeholder="질문, 주제 검색" value={query} onChange={e => setQuery(e.target.value)} />
      <label className="ih-check"><input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} /> 완료 숨기기</label>
      <span className="ih-progress">완료 {doneCount}/{cards.length}</span>
      <button type="button" className="ih-focus-btn" disabled={!visible.length} onClick={() => openFocus()}>하나씩 보기</button>
    </div>
    <p className="ih-status" role="status">{({
      guest: '학습 완료는 이 브라우저에만 남아요.', loading: '학습 완료 기록을 불러오는 중…', saving: '학습 완료 기록을 저장하는 중…',
      saved: '학습 완료 기록이 계정에 저장돼요.', error: '계정 저장에 실패했어요. 이 기기에 보관하고 다시 시도해요.',
      expired: '로그인이 만료됐어요. 다시 로그인하면 기록을 불러와요.',
    })[status]} {status === 'error' && <button type="button" className="ih-link-btn" onClick={retry}>다시 저장</button>}</p>

    {tab === RESUME_CATEGORY.id && <p className="ih-intro">포트폴리오 기술마다 Depth 1, 2, 3 순서로 답해 보세요.
      {!hasDeck && <> 경험별 질문은 <Link to={privatePath('resume-deck')}>이력서 꼬리질문</Link>에서 등록할 수 있어요.</>}</p>}
    {tab === PERSONAL_CATEGORY.id && <p className="ih-intro">늘 나오는 질문이라 핵심만 확인해요. 필요 없는 질문은 지우고, 내 답으로 고치고, 새 질문을 추가해 나만의 목록으로 만드세요.</p>}
    {tab === PERSONAL_CATEGORY.id && <PersonalAdd edits={edits} />}
    {tab === PERSONAL_CATEGORY.id && edits.error && <p role="alert" className="ih-edit-error">{edits.error}</p>}

    {sections.map(([title, list]) => list.length ? <section key={title} className="ih-section" aria-label={title}>
      <h2>{title}<small>{list.length}</small></h2>
      {list.map((card, i) => <Card key={card.id} card={card} index={i} edits={card.category === 'personal' && edits.ready ? edits : null}
        done={completed.includes(card.id)} toggleDone={() => toggle(card.id)} startFocus={() => openFocus(card.id)} />)}
    </section> : null)}
    {!visible.length && <p className="ih-empty">표시할 질문이 없어요. 검색어를 바꾸거나 완료 숨기기를 꺼 보세요.</p>}

    <details className="ih-manage">
      <summary>자료 고치기</summary>
      <p>인성 질문은 인성 탭에서 바로 지우고 고칠 수 있어요. 이력서 꼬리질문은 아래 화면에서 고쳐요.</p>
      <ul>
        <li><Link to={privatePath('resume-deck')}>이력서 꼬리질문 자료</Link></li>
        <li><a href="https://github.com/ksundong/backend-interview-question">기술 질문 출처, ksundong 및 기여자</a> (CC BY-NC-SA, 일부 문답 수정)</li>
      </ul>
    </details>

    </div>
    {focus && <FocusMode deck={focus.deck} start={focus.start} completed={completed} toggle={toggle} onClose={() => setFocus(null)} />}
  </div></>;
}

/** 인성 탭 맨 위의 질문 추가. 누르면 입력 칸이 열리고, 저장하면 목록 끝에 붙는다 */
function PersonalAdd({ edits }) {
  const [form, setForm] = useState(null);
  if (!edits.ready) return null;
  if (!form) return <button type="button" className="ih-add-btn" onClick={() => setForm({ question: '', answer: '' })}>+ 질문 추가</button>;
  const submit = async e => {
    e.preventDefault();
    const question = form.question.trim();
    if (!question) return;
    const row = { id: `hub-${crypto.randomUUID()}`, added: true, stage: 1, category: '직접 추가', hub: 'personal', question, answer: form.answer.trim() };
    if (await edits.save(row)) setForm(null);
  };
  return <QuestionForm title="질문 추가" form={form} setForm={setForm} onSubmit={submit} onCancel={() => setForm(null)} saving={edits.saving} />;
}

function QuestionForm({ title, form, setForm, onSubmit, onCancel, saving }) {
  return <form className="ih-edit-form" onSubmit={onSubmit} aria-label={title}>
    <label>질문<input value={form.question} onChange={e => setForm({ ...form, question: e.target.value })} autoFocus required /></label>
    <label>답변<textarea rows={6} value={form.answer} onChange={e => setForm({ ...form, answer: e.target.value })} /></label>
    <div className="ih-edit-actions">
      <button type="submit" disabled={saving || !form.question.trim()}>{saving ? '저장 중…' : '저장'}</button>
      <button type="button" className="ih-ghost" onClick={onCancel}>취소</button>
    </div>
  </form>;
}

function Card({ card, index, done, toggleDone, startFocus, edits = null }) {
  const [answerOpen, setAnswerOpen] = useState(false);
  const [followOpen, setFollowOpen] = useState(false);
  const [form, setForm] = useState(null);
  // 직접 추가한 질문은 추가할 때의 값(단계, 분류)을 그대로 두고 질문과 답만 바꾼다
  const saved = edits?.rows.find(r => r.id === card.id);
  const submitEdit = async e => {
    e.preventDefault();
    const question = form.question.trim();
    if (!question) return;
    const base = card.added ? { added: true, stage: saved?.stage ?? 1, category: saved?.category || '직접 추가', hub: saved?.hub || 'personal' } : {};
    if (await edits.save({ ...base, id: card.id, question, answer: form.answer.trim() })) setForm(null);
  };
  // 삭제는 묻지 않고 바로 목록에서 없앤다
  const remove = () => edits.save({ id: card.id, deleted: true });
  if (form) return <article className="ih-card" id={`ih-${card.id}`}>
    <QuestionForm title="질문 수정" form={form} setForm={setForm} onSubmit={submitEdit} onCancel={() => setForm(null)} saving={edits.saving} />
  </article>;
  const n = card.followups.length;
  return <article className={`ih-card${done ? ' is-done' : ''}`} id={`ih-${card.id}`}>
    <div className="ih-card-top">
      <span className="ih-num">{String(index + 1).padStart(2, '0')}</span>
      <span className="ih-tag">{card.topic}</span>
      {card.depth > 0 && <span className={`ih-depth ih-depth--${card.depth}`}>{depthName(card.depth)}</span>}
      {n > 0 && <span className="ih-tag ih-tag--soft">꼬리질문 {n}</span>}
      {card.source && <span className="ih-tag ih-tag--soft">{card.source}</span>}
      <label className="ih-done"><input type="checkbox" aria-label={`${card.question} 학습 완료`} checked={done} onChange={toggleDone} /> 학습 완료</label>
    </div>
    <h3 className="ih-question">{card.question}</h3>
    <div className="ih-card-actions">
      <button type="button" aria-expanded={answerOpen} onClick={() => setAnswerOpen(v => !v)}>{answerOpen ? '모범답안 접기' : '모범답안'}</button>
      {n > 0 && <button type="button" aria-expanded={followOpen} onClick={() => setFollowOpen(v => !v)}>{followOpen ? '꼬리질문 접기' : `꼬리질문 ${n}`}</button>}
      <button type="button" className="ih-ghost" onClick={startFocus}>여기서부터 하나씩</button>
      {edits && <span className="ih-edit-btns">
        <button type="button" className="ih-ghost" onClick={() => setForm({ question: card.question, answer: card.answer })}>수정</button>
        <button type="button" className="ih-ghost ih-delete" disabled={edits.saving} onClick={remove}>삭제</button>
      </span>}
    </div>
    {answerOpen && <Answer item={card} />}
    {followOpen && <ol className="ih-followups">{card.followups.map(f => <Followup key={f.id} item={f} />)}</ol>}
    {!followOpen && n > 0 && <ul className="ih-depth-preview" aria-label="꼬리질문 단계">{[...new Set(card.followups.map(f => f.depth))].filter(Boolean).map(d => <li key={d} className={`ih-depth ih-depth--${d}`}>{depthName(d)}</li>)}</ul>}
  </article>;
}

function Followup({ item }) {
  const [open, setOpen] = useState(false);
  return <li className={item.depth ? `ih-follow ih-follow--${item.depth}` : 'ih-follow'}>
    {item.depth > 0 && <span className={`ih-depth ih-depth--${item.depth}`}>{depthName(item.depth)}</span>}
    <p className="ih-follow-q">{item.question}</p>
    <button type="button" className="ih-link-btn" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? '답변 접기' : '답변 보기'}</button>
    {open && <Answer item={item} />}
  </li>;
}

function CoreText({ text, id }) {
  const cores = useContext(AnswerCores);
  return coreParts(text, id, cores).map((part, i) => part.bold ? <span className="answer-core" key={i}>{part.text}</span> : part.text);
}

const strongAsCore = { strong: ({ children }) => <span className="answer-core">{children}</span> };

/** 모범답안. 답이 없으면 준비 포인트나 메모를 보여 준다 */
function Answer({ item, big = false }) {
  const cores = useContext(AnswerCores);
  const empty = !item.answer && !item.points?.length && !item.note && !item.intent;
  return <div className={`ih-answer${big ? ' ih-answer--big' : ''}`}>
    {item.intent && <p className="ih-answer-note"><strong>면접관 의도</strong> {item.intent}</p>}
    {item.answer && (item.format === 'markdown'
      ? <div className="ih-answer-body"><ReactMarkdown components={strongAsCore}>{coreMarkdown(item.answer, item.id, cores)}</ReactMarkdown></div>
      : item.format === 'original'
        ? <div className="ih-answer-body ih-pre"><CoreText text={item.answer} id={item.id} /></div>
        : <div className="ih-answer-body">{item.answer.split('\n').filter(l => l.trim()).map((l, i) => <p key={i}>{l}</p>)}</div>)}
    {item.points?.length > 0 && <><p className="ih-answer-label">답변 포인트</p><ul>{item.points.map((p, i) => <li key={i}>{p}</li>)}</ul></>}
    {item.note && <p className="ih-answer-note"><strong>준비 메모</strong> {item.note}</p>}
    {empty && <p className="ih-answer-note">아직 적어 둔 답변이 없어요.</p>}
  </div>;
}

/** 하나씩 보기: 질문 하나, 답변 하나를 화면 가득 한 장씩. ←, → 로 넘기고 스페이스로 답변을 열고 Esc로 닫는다 */
export function FocusMode({ deck: initialDeck, start, completed, toggle, onClose }) {
  const [deck, setDeck] = useState(initialDeck);
  const [index, setIndex] = useState(start);
  const [shown, setShown] = useState(false);
  const dialog = useRef(null);
  const item = deck[index];
  const go = useCallback(step => {
    setIndex(i => Math.min(deck.length - 1, Math.max(0, i + step)));
    setShown(false);
  }, [deck.length]);
  const shuffle = () => {
    const next = [...deck];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setDeck(next);
    setIndex(0);
    setShown(false);
  };

  useEffect(() => {
    const before = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => { document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);
  useEffect(() => {
    const onKey = e => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if ((e.key === ' ' || e.key === 'Enter') && e.target === dialog.current) { e.preventDefault(); setShown(v => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  if (!item) return null;
  return <div className="ih-focus" role="dialog" aria-modal="true" aria-label="하나씩 보기" tabIndex={-1} ref={dialog}>
    <div className="ih-focus-bar">
      <span className="ih-focus-count">{index + 1} / {deck.length}</span>
      {item.category && <span className="ih-tag">{categoryName(item.category)}</span>}
      <span className="ih-tag ih-tag--soft">{item.topic}</span>
      {item.depth > 0 && <span className={`ih-depth ih-depth--${item.depth}`}>{depthName(item.depth)}</span>}
      <span className="ih-focus-spacer" />
      <label className="ih-done"><input type="checkbox" checked={completed.includes(item.cardId)} onChange={() => toggle(item.cardId)} /> 학습 완료</label>
      <button type="button" className="ih-ghost" onClick={shuffle}>섞기</button>
      <button type="button" className="ih-ghost" onClick={onClose} aria-label="하나씩 보기 닫기">닫기</button>
    </div>
    <div className="ih-focus-stage">
      {item.parent && <p className="ih-focus-parent">앞 질문: {item.parent}</p>}
      <h2 className="ih-focus-q">{item.question}</h2>
      {shown
        ? <Answer item={item} big />
        : <button type="button" className="ih-focus-reveal" onClick={() => setShown(true)}>답변 보기</button>}
    </div>
    <div className="ih-focus-nav">
      <button type="button" disabled={index === 0} onClick={() => go(-1)}>← 이전</button>
      <span className="ih-focus-hint">← → 넘기기, 스페이스 답변, Esc 닫기</span>
      <button type="button" disabled={index === deck.length - 1} onClick={() => go(1)}>다음 →</button>
    </div>
  </div>;
}

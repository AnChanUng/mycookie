import { Fragment, lazy, Suspense, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { account, onAccountChange } from '../sync';
import { AnswerCores, coreParts, coreMarkdown } from '../answerCore';
import PrivateDocs from '../components/PrivateDocs';
import AnswerVersions from '../components/AnswerVersions';
import useChanungCompletion from '../hooks/useChanungCompletion';
import useOfficialInterviewEdits from '../hooks/useOfficialInterviewEdits';
import './CsNotesPage.css';
import './ChanungPage.css';
import './CompanyPrep.css';
import './OfficialInterview.css';

const PortfolioPractice = lazy(() => import('./TechInterviewPage'));

const isConcept = q => q.id === 'cu-rag' || q.id.endsWith('-concept');

// 질문과 답변은 소유자 전용 자료라 화면 코드에 두지 않고 서버 문서에서 권한으로 받는다.
// 보관본과 핵심어 문서는 없어도 화면을 연다(보관본 보기와 굵은 표시만 빠진다)
const DOCS = ['interview-answers', 'portfolio-followups', 'interview-snapshots', 'answer-cores'];
const OPTIONAL = ['interview-snapshots', 'answer-cores'];
const list = value => (Array.isArray(value) ? value : []);
const BASE = '/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9';

const identity = () => account()?.token || '';
export default function ChanungPage() {
  const token = useSyncExternalStore(onAccountChange, identity, () => '');
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const portfolio = params.get('section') === 'portfolio';
  const version = params.get('version');
  return <div className="cs-notes chanung-page">
    <header className="notes-heading"><div><h1>면접준비 (Official)</h1><p>공식 질문과 포트폴리오 질문을 한곳에서 준비해요.</p></div><div><Link to="/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/experience">경험 정리</Link>, <Link to="/">홈으로</Link></div></header>
    <nav className="prep-entry-links" aria-label="면접 준비 메뉴"><Link to="/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/ai-focus">AI 직무 집중 준비 →</Link><Link to="/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/loyalty">기업 로열티 집중 준비 →</Link><Link to="/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/companies">기업 선택</Link><Link to="/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/experience">경험 정리</Link></nav>
    <nav className="official-interview-sections" aria-label="면접 연습 종류">
      <Link to={pathname} aria-current={!portfolio ? 'page' : undefined}>공식 질문</Link>
      <Link to={pathname + '?section=portfolio'} aria-current={portfolio ? 'page' : undefined}>포트폴리오</Link>
    </nav>
    {portfolio ? <Suspense fallback={<p role="status">포트폴리오 질문을 불러오는 중…</p>}>
      <PortfolioPractice embedded doc="portfolio-tech" recording={false} draftOpen title="포트폴리오"
        intro="이력서에 적은 기술마다 1단계 개념에서 4단계 내부 동작과 장애 상황까지 꼬리질문으로 이어서 연습해요. 모범답안 아래에 근거 공식 문서 링크가 있어요." />
    </Suspense> : <PrivateDocs keys={DOCS} optional={OPTIONAL} what="면접 질문을">{docs => {
      const versions = list(docs['interview-snapshots']?.versions);
      const snapshot = version ? versions.find(v => v.id === version) : null;
      const current = {
        questions: list(docs['interview-answers']?.CHANUNG_QUESTIONS),
        categories: list(docs['interview-answers']?.CHANUNG_CATEGORIES),
        stages: list(docs['interview-answers']?.INTERVIEW_STAGES),
        portfolio: list(docs['portfolio-followups']?.PORTFOLIO_GROUPS),
      };
      return <AnswerCores.Provider value={docs['answer-cores']?.ANSWER_CORES || {}}>
        {params.get('view') === 'versions'
          ? (versions.length ? versions.map(v => <AnswerVersions key={v.id} snapshot={v} />) : <p role="status">저장된 답변 보관본이 없어요. <Link to={BASE}>최신 답변으로 연습하기</Link></p>)
          : version && !snapshot
            ? <p role="alert">찾을 수 없는 답변 버전입니다. <Link to={BASE + '?view=versions'}>저장된 버전 보기</Link></p>
            : <><p><Link to={BASE + '?view=versions'}>답변 버전 관리</Link>, 현재 답변: <strong>{snapshot ? snapshot.id : '최신 답변'}</strong> {snapshot && <Link to={BASE}>최신 답변으로 돌아가기</Link>}</p>
              <Practice key={token + ':' + (snapshot ? snapshot.id : 'latest')} snapshot={snapshot || null} current={current} token={token} /></>}
      </AnswerCores.Provider>;
    }}</PrivateDocs>}
  </div>;
}

function Practice({ snapshot, current, token }: { snapshot?; current?; token? }) {
  const edits = useOfficialInterviewEdits(snapshot ? '' : token);
  const [editor, setEditor] = useState(null);
  // 서버에 저장한 질문 수정본(삭제, 문구, 허브 정보)
  const savedRows = new Map<string, { deleted?: boolean; question?: string; answer?: string; hub? }>(edits.rows.map(row => [row.id, row]));
  const added = edits.rows.filter(row => row.added && !row.deleted && (!row.hub || row.hub === 'personal'));
  const CHANUNG_QUESTIONS = [...(snapshot?.questions || current.questions), ...added];
  const CHANUNG_CATEGORIES = added.length ? [...current.categories, '직접 추가'] : snapshot?.categories || current.categories;
  const INTERVIEW_STAGES = snapshot?.stages || current.stages;
  const PORTFOLIO_GROUPS = snapshot?.portfolioGroups || current.portfolio;
const concepts = CHANUNG_QUESTIONS.filter(isConcept);
const conceptTopics = [...new Set(concepts.map(q => q.topic))];
const portfolioQuestions = PORTFOLIO_GROUPS.flatMap(group => group.questions);
const allQuestions = [...CHANUNG_QUESTIONS, ...portfolioQuestions];
const mainQuestions = CHANUNG_QUESTIONS.filter(q => !isConcept(q));
const questionById = new Map([
  ...mainQuestions.map(q => [q.id, q]),
  ...portfolioQuestions.map(q => [q.id, { ...q, category: '자소서꼬리질문', portfolio: true }]),
]);
const questionsAtStage = INTERVIEW_STAGES.map((stage, index) =>
  [...stage.ids.map(id => questionById.get(id)), ...added.filter(row => row.stage === index)]
    .filter(q => q && !savedRows.get(q.id)?.deleted)
    .map(q => {
      const saved = savedRows.get(q.id);
      return saved ? { ...q, question: saved.question, answer: saved.answer } : q;
    }));
const flowQuestions = questionsAtStage.flat();


  const { hash } = useLocation();
  const navigate = useNavigate();
  const user = account();
  const storageKey = `chanung:practice:v1:${user ? `user:${user.id || user.nickname}` : 'guest'}${snapshot ? `:version:${snapshot.id}` : ''}`;
  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return Object.fromEntries(Object.entries(saved || {}).filter(([, value]) => typeof value === 'string')) as Record<string, string>;
    } catch { return {}; }
  });
  const { completed, status: completionStatus, toggle: toggleCompleted, retry: retryCompletion } = useChanungCompletion(user, allQuestions.map(q => q.id), snapshot?.id);
  const [showCompleted, setShowCompleted] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const visible = flowQuestions
    .filter(q => (showCompleted || !completed.includes(q.id)) && (!category || q.category === category) && `${q.question} ${q.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = visible.find(q => q.id === hash.slice(1)) || visible[0];
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash]);
  const select = id => {
    navigate(`/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9${snapshot ? `?version=${snapshot.id}` : ''}#${id}`, { replace: true });
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  };
  const write = (id, value) => {
    const next = { ...drafts, [id]: value };
    setDrafts(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setSaveError(false); }
    catch { setSaveError(true); }
  };
  const random = () => {
    const pool = visible.filter(q => q.id !== selected?.id);
    // 버튼을 눌렀을 때만 실행되는 함수라 렌더 중 무작위 값이 아니다
    // eslint-disable-next-line react-hooks/purity
    if (pool.length) select(pool[Math.floor(Math.random() * pool.length)].id);
  };
  useEffect(() => {
    if (editor?.id) document.getElementById('official-edit-question')?.focus();
  }, [editor?.id]);

  const startEdit = (q, stage) => setEditor({
    id: q?.id || `official-${crypto.randomUUID()}`,
    question: q?.question || '',
    answer: q?.answer || '',
    ...(q && !q.added ? {} : { added: true, stage }),
    ...(!q ? { category: '직접 추가' } : q.added ? { category: q.category } : {}),
    // 면접 준비 화면의 탭에서 넣은 질문은 넣은 탭 표시(hub)를 그대로 둬야 저장 뒤에도 그 탭에 남는다
    ...(q && savedRows.get(q.id)?.hub ? { hub: savedRows.get(q.id).hub } : {}),
  });

  const submitEdit = async event => {
    event.preventDefault();
    const question = editor.question.trim();
    if (!question) return;
    if (await edits.save({ ...editor, question, answer: editor.answer.trim() })) setEditor(null);
  };

  const remove = async q => {
    if (window.confirm('이 질문과 답변을 목록에서 삭제할까요?')) {
      if (await edits.save({ id: q.id, deleted: true }) && editor?.id === q.id) setEditor(null);
    }
  };

  return <>
    {edits.owner && edits.error && <p role="alert">{edits.error}</p>}
    {edits.ready && editor && <form className="notes-detail-card official-question-editor" onSubmit={submitEdit}>
      <h2>{editor.added ? '질문 만들기, 편집' : '질문 및 답변 수정'}</h2>
      <label>질문<input id="official-edit-question" required maxLength={500} readOnly={edits.saving} value={editor.question} onChange={event => setEditor({ ...editor, question: event.target.value })} /></label>
      <label>답변<textarea rows={6} maxLength={20000} readOnly={edits.saving} value={editor.answer} onChange={event => setEditor({ ...editor, answer: event.target.value })} /></label>
      <div className="chanung-actions">
        <button className="exam-btn sm" type="submit" disabled={edits.saving || !editor.question.trim()}>저장</button>
        <button className="exam-btn sm" type="button" disabled={edits.saving} onClick={() => setEditor({ ...editor, answer: '' })}>답변 비우기</button>
        <button className="exam-btn sm" type="button" disabled={edits.saving} onClick={() => setEditor(null)}>취소</button>
      </div>
    </form>}
    <p className="notes-list-intro">자기소개부터 마지막 한마디까지 면접 순서로 연습하세요. 프로젝트 설명 뒤에 관련 꼬리질문이 이어집니다. 실제 질문 순서는 면접에 따라 달라질 수 있습니다.</p>
    <p><a href="#ai-review">필수 AI 개념 복습으로 이동 ↓</a></p>
    <p className="notes-save-status" role="status">{saveError ? '저장에 실패했습니다. 입력한 답변을 따로 복사해 주세요.' : '직접 적은 연습 답변은 현재 브라우저에 저장됩니다.'}</p>
    <p className="notes-save-status" role="status">{({
      guest: '학습 완료는 이 브라우저에 유지됩니다. 다른 세션이나 기기에서 이어 보려면 로그인해 주세요.',
      loading: '학습 완료 기록을 불러오는 중…', saving: '학습 완료 기록을 계정에 저장하는 중…',
      saved: '학습 완료 기록이 계정에 저장되었습니다. 같은 계정으로 다시 로그인해도 유지됩니다.',
      error: '계정 저장에 실패했습니다. 체크는 이 기기에 보관되며 다시 연결하면 재시도합니다.',
      expired: '로그인이 만료되었습니다. 다시 로그인하면 계정 기록을 불러옵니다.',
    })[completionStatus]} {completionStatus === 'error' && <button type="button" onClick={retryCompletion}>다시 저장</button>} {!user && <Link to="/account">로그인</Link>}</p>
    <div className="notes-layout">
      <aside className="notes-index">
        <div className="notes-filters"><input type="search" aria-label="면접 질문 검색" placeholder="질문 검색" value={query} onChange={e => setQuery(e.target.value)} /><select aria-label="면접 질문 분류" value={category} onChange={e => setCategory(e.target.value)}><option value="">전체 질문</option>{CHANUNG_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select><label><input type="checkbox" checked={showCompleted} onChange={e => setShowCompleted(e.target.checked)} /> 완료한 답변도 표시 ({completed.length})</label></div>
        <div className="chanung-list-meta"><span>{visible.length}문항, 작성 {flowQuestions.filter(q => drafts[q.id]?.trim()).length}/{flowQuestions.length}</span><button type="button" disabled={visible.length < 2} onClick={random}>랜덤 질문</button></div>
        <nav className="notes-questions" aria-label="면접 질문 목차">{INTERVIEW_STAGES.map((stage, index) => {
          const list = visible.filter(q => questionsAtStage[index].includes(q));
          return list.length ? <section key={stage.title}><h2>{stage.title}<small>{list.length}</small></h2><ul>{list.map(q => <li key={q.id} className={selected?.id === q.id ? 'is-selected' : ''}><button type="button" aria-current={selected?.id === q.id ? 'true' : undefined} onClick={() => select(q.id)}>{q.question}{drafts[q.id]?.trim() && <small> (작성함)</small>}</button></li>)}</ul></section> : null;
        })}</nav>
      </aside>
      <div className="notes-content">
        {INTERVIEW_STAGES.map((stage, index) => {
          const list = visible.filter(q => questionsAtStage[index].includes(q));
          return list.length || edits.ready ? <section key={stage.title} className="interview-stage" id={`interview-stage-${index}`}>
            <h2>{stage.title}</h2>
            {edits.ready && <button className="exam-btn sm" type="button" disabled={edits.saving || !!editor} onClick={() => startEdit(null, index)}>질문 추가</button>}
            {list.map(q => <Fragment key={q.id}>
              {edits.ready && <div className="chanung-actions">
                <button className="exam-btn sm" type="button" disabled={edits.saving || !!editor} onClick={() => startEdit(q, index)}>질문, 답변 수정</button>
                <button className="exam-btn sm" type="button" disabled={edits.saving || !!editor} onClick={() => remove(q)}>질문 삭제</button>
              </div>}
              {q.portfolio
              ? <PortfolioQuestion key={q.id} q={q} draft={drafts[q.id] || ''} write={write} done={completed.includes(q.id)} toggleDone={() => toggleCompleted(q.id)} />
              : <PracticeQuestion key={q.id} q={q} draft={drafts[q.id] || ''} write={write} done={completed.includes(q.id)} toggleDone={() => toggleCompleted(q.id)} />}</Fragment>)}
          </section> : null;
        })}
        {!visible.length && <p className="notes-empty">표시할 답변이 없습니다. 완료한 답변 표시를 켜거나 검색 조건을 바꿔 주세요.</p>}
        <details className="chanung-concept-review" id="ai-review">
          <summary>필수 AI 개념 복습 ({concepts.length}개)</summary>
          <p className="audio-hint">질문을 보고 먼저 답한 뒤, 답변 보기 버튼으로 정의를 확인하세요.</p>
          <nav className="portfolio-topics" aria-label="AI 질문 주제">{conceptTopics.map((topic, index) => <a key={topic} href={`#ai-topic-${index}`}>{topic}</a>)}</nav>
          {conceptTopics.map((topic, index) => {
            const list = concepts.filter(q => q.topic === topic && (showCompleted || !completed.includes(q.id)));
            return list.length ? <section key={topic} id={`ai-topic-${index}`} className="portfolio-group"><h3>{topic}</h3>{list.map(q => <ConceptQuestion key={q.id} q={q} done={completed.includes(q.id)} toggleDone={() => toggleCompleted(q.id)} />)}</section> : null;
          })}
          {concepts.every(q => completed.includes(q.id)) && !showCompleted && <p className="audio-hint">기초 개념을 모두 완료했습니다. ‘완료한 답변도 표시’를 켜면 다시 볼 수 있습니다.</p>}
        </details>
      </div>
    </div>
  </>;
}

function PracticeQuestion({ q, draft, write, done, toggleDone }: { q?; draft?; write?; done?; toggleDone? }) {
  const [open, setOpen] = useState(false);
  return <article className={`notes-detail-card ${done ? 'is-done' : ''}`} id={q.id}>
    <div className="notes-detail-top"><span>{q.category}</span><span>{q.original ? '내가 작성한 원문' : '모범답변 예시'}</span><label><input type="checkbox" aria-label={`${q.question} 학습 완료`} checked={done} onChange={toggleDone} /> 학습 완료</label></div>
    <h2 className="notes-question">{q.question}</h2>
    <details className="chanung-draft-panel">
      <summary>직접 적어보기{draft.trim() ? ' (작성한 답변 있음)' : ' (선택)'}</summary>
      <label className="chanung-label" htmlFor={`draft-${q.id}`}>내 연습 답변</label>
      <textarea id={`draft-${q.id}`} rows={2} value={draft} onChange={e => write(q.id, e.target.value)} placeholder="핵심만 짧게 적어 보세요." />
    </details>
    <div className="chanung-actions"><button type="button" className="exam-btn sm" disabled={!draft.trim()} onClick={() => setOpen(true)} aria-controls={`answer-${q.id}`}>답변 제출하고 비교</button><button type="button" className="exam-btn sm" aria-expanded={open} aria-controls={`answer-${q.id}`} onClick={() => setOpen(value => !value)}>{open ? '답변 숨기기' : '기억 안 나요, 답변 보기'}</button></div>
    <div id={`answer-${q.id}`} hidden={!open}>{open && <section className="notes-answer" aria-label="참고 답변">
      <h3>{q.original ? '내가 작성한 답변, 원문 그대로' : '모범답변, 말하기 예시'}</h3>
      {!q.answer ? <p>저장된 답변이 없습니다.</p> : q.original ? <div className="chanung-original">{<CoreText text={q.answer} id={q.id} />}</div> : <div className="notes-markdown"><CoreMarkdown text={q.answer} id={q.id} /></div>}
    </section>}</div>
  </article>;
}

function ConceptQuestion({ q, done, toggleDone }: { q?; done?; toggleDone? }) {
  const [open, setOpen] = useState(false);
  return <section className="notes-detail-card" id={q.id}>
    <div className="notes-detail-top"><h3>{q.question}</h3><label><input type="checkbox" aria-label={`${q.question} 학습 완료`} checked={done} onChange={toggleDone} /> 학습 완료</label></div>
    <button type="button" className="exam-btn sm" aria-expanded={open} aria-controls={`answer-${q.id}`} onClick={() => setOpen(value => !value)}>{open ? '답변 숨기기' : '답변 보기'}</button>
    <div id={`answer-${q.id}`} hidden={!open}>{open && (q.original ? <div className="chanung-original">{<CoreText text={q.answer} id={q.id} />}</div> : <div className="notes-markdown"><CoreMarkdown text={q.answer} id={q.id} /></div>)}</div>
  </section>;
}

function PortfolioQuestion({ q, draft, write, done, toggleDone }: { q?; draft?; write?; done?; toggleDone? }) {
  const [open, setOpen] = useState(false);
  return <section className="notes-detail-card portfolio-question" id={q.id}>
    <div className="notes-detail-top"><span>{q.depth}단계, {['', '설명', '구현과 선택 이유', '검증과 개선'][q.depth]}</span><label><input type="checkbox" aria-label={`${q.question} 학습 완료`} checked={done} onChange={toggleDone} /> 학습 완료</label></div>
    <h4 className="notes-question">{q.question}</h4>
    <details className="chanung-draft-panel"><summary>직접 적어보기{draft.trim() ? ' (작성한 답변 있음)' : ' (선택)'}</summary>
      <label className="chanung-label" htmlFor={`draft-${q.id}`}>내 연습 답변</label>
      <textarea id={`draft-${q.id}`} value={draft} onChange={e => write(q.id, e.target.value)} placeholder="실제로 맡은 역할과 구현하고 검증한 내용을 적어 보세요." />
    </details>
    <button type="button" className="exam-btn sm" aria-expanded={open} aria-controls={`hint-${q.id}`} onClick={() => setOpen(value => !value)}>{q.answer ? (open ? '답변 숨기기' : '모범답변 보기') : (open ? '준비 포인트 숨기기' : '답변 준비 포인트 보기')}</button>
    <div id={`hint-${q.id}`} hidden={!open}>{open && <>{q.answer && <div className="chanung-original"><CoreText text={q.answer} id={q.id} /></div>}{q.answerNote && <p className="chanung-note"><strong>확인할 점</strong> {q.answerNote}</p>}<p className="chanung-note"><CoreText text={q.hint} id={q.id} /></p></>}</div>
  </section>;
}

function CoreText({ text, id }: { text?; id? }) {
  const cores = useContext(AnswerCores);
  return coreParts(text, id, cores).map((part, index) => part.bold ? <span className="answer-core" key={index}>{part.text}</span> : part.text);
}

function CoreMarkdown({ text, id }: { text?; id? }) {
  const cores = useContext(AnswerCores);
  return <ReactMarkdown components={{ strong: ({ children }) => <span className="answer-core">{children}</span> }}>{coreMarkdown(text, id, cores)}</ReactMarkdown>;
}

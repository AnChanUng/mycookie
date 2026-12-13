import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';
import { account } from '../sync';
import { privatePath } from '../privatePath';
import { BACKEND_TOPICS } from '../data/backendQuestions';
import { AnswerCores } from '../answerCore';
import { TodayGlossary } from '../components/StudyGlossary';
import { AnswerTemplate, Card, CompletionStatus, FocusMode, QuestionForm, SideTabs, Toolbar } from '../components/InterviewCards';
import { loadPrivate } from '../hooks/usePrivateDoc';
import { PRIVATE_DOCS } from '../privateDocs';
import {
  TECH_CATEGORIES, RESUME_CATEGORY, PERSONAL_CATEGORY,
  buildCards, practiceCards, countByCategory, filterCards, focusDeck, onlyDepth,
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
    <TodayGlossary />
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
  const [depths, setDepths] = useState([]);
  const [focus, setFocus] = useState(null);
  const counts = countByCategory(cards);
  const techTotal = TECH_CATEGORIES.reduce((n, c) => n + counts[c.id], 0);
  // 단계를 먼저 고르고 그 안에서 찾는다(가려진 단계의 글만 맞는 카드가 나오지 않게)
  const visible = filterCards(onlyDepth(cards, depths), { tab, query, hideDone, completed });
  const tabCards = filterCards(cards, { tab });
  const doneCount = tabCards.filter(c => completed.includes(c.id)).length;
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
    <SideTabs label="면접 질문 카테고리" groups={[
      { label: '기술', current: tab, choose, items: TABS.filter(t => t.id === 'all' || counts[t.id]).map(t => ({ ...t, count: t.id === 'all' ? techTotal : counts[t.id] })) },
      { label: '이력서, 인성', sub: true, current: tab, choose, items: [RESUME_CATEGORY, PERSONAL_CATEGORY].map(t => ({ ...t, count: counts[t.id] })) },
    ]} />

    <div className="ih-main">
    <Toolbar query={query} setQuery={setQuery} depths={depths} setDepths={setDepths} hideDone={hideDone} setHideDone={setHideDone}
      done={doneCount} total={tabCards.length} canFocus={visible.length > 0} openFocus={() => openFocus()} />
    <CompletionStatus status={status} retry={retry} />

    {tab === RESUME_CATEGORY.id && <p className="ih-intro">포트폴리오 기술마다 Depth 1, 2, 3 순서로 답해 보세요.
      {!hasDeck && <> 경험별 질문은 <Link to={privatePath('resume-deck') + '?edit=1'}>이력서 꼬리질문</Link>에서 등록할 수 있어요.</>}</p>}
    {tab === PERSONAL_CATEGORY.id && <p className="ih-intro">늘 나오는 질문이라 핵심만 확인해요. 필요 없는 질문은 지우고, 내 답으로 고치고, 새 질문을 추가해 나만의 목록으로 만드세요.</p>}
    {/* 경험을 묻는 질문이 나오는 인성, 이력서 탭에만 둔다. 답을 직접 쓰는 인성 탭에서는 펼쳐 둔다 */}
    {(tab === PERSONAL_CATEGORY.id || tab === RESUME_CATEGORY.id) && <AnswerTemplate key={tab} open={tab === PERSONAL_CATEGORY.id} />}
    {tab === PERSONAL_CATEGORY.id && <PersonalAdd edits={edits} />}
    {tab === PERSONAL_CATEGORY.id && edits.error && <p role="alert" className="ih-edit-error">{edits.error}</p>}

    {sections.map(([title, list]) => list.length ? <section key={title} className="ih-section" aria-label={title}>
      <h2>{title}<small>{list.length}</small></h2>
      {list.map((card, i) => <Card key={card.id} card={card} index={i} edits={card.category === 'personal' && edits.ready ? edits : null}
        done={completed.includes(card.id)} toggleDone={() => toggle(card.id)} startFocus={() => openFocus(card.id)} />)}
    </section> : null)}
    {!visible.length && <p className="ih-empty">표시할 질문이 없어요. 검색어나 볼 단계를 바꾸거나 완료 숨기기를 꺼 보세요.</p>}

    <details className="ih-manage">
      <summary>자료 고치기</summary>
      <p>인성 질문은 인성 탭에서 바로 지우고 고칠 수 있어요. 이력서 꼬리질문은 아래 화면에서 고쳐요.</p>
      <ul>
        <li><Link to={privatePath('resume-deck') + '?edit=1'}>이력서 꼬리질문 자료 편집</Link></li>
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

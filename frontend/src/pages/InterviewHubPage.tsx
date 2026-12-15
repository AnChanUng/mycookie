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
  TECH_CATEGORIES, TECH_GROUPS, techGroupFor, groupPortfolioCards, RESUME_CATEGORY, PERSONAL_CATEGORY,
  buildCards, experienceStacks, applyQuestionEdits, practiceCards, countByCategory, filterCards, focusDeck, onlyDepth, visibleQuestions,
} from '../data/interviewHub';
import useChanungCompletion from '../hooks/useChanungCompletion';
import useOfficialInterviewEdits from '../hooks/useOfficialInterviewEdits';
import InterviewMethod from '../components/InterviewMethod';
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
const TABS = [{ id: 'all', name: '기술 전체' }, ...TECH_GROUPS];
// 맨 위의 준비 방법 안내. 질문 목록이 아니라 서버 문서(면접준비 방법)를 보여 준다
const METHOD_TAB = { id: 'method', name: '면접준비 방법' };
const list = value => (Array.isArray(value) ? value : []);

// extras: 머리말 아래에 둘 다른 자료 바로가기(선택)
export default function InterviewHubPage({ back, extras = null }: { back?; extras? }) {
  const [state, setState] = useState<{ status: string; docs; error?: string; missing?: string[] }>({ status: 'loading', docs: {} });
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
  const stacks = state.status === 'ready' ? experienceStacks(state.docs['resume-deck']) : [];
  // 면접준비 방법은 질문 자료와 따로 읽는다. 질문 자료가 없거나 못 읽어도 준비 방법은 열 수 있게 한다
  const [params] = useSearchParams();
  const methodOnly = state.status === 'empty' || state.status === 'error';
  const methodLink = <> <Link to={`?c=${METHOD_TAB.id}`}>{METHOD_TAB.name}</Link>은 따로 볼 수 있어요.</>;

  return <div className="ih-page fade-in">
    <header className="ih-head">
      <Link to={back.to} className="back-link">{back.label}</Link>
      <h1>면접 준비</h1>
      {extras}
      {stacks.length > 0 && <dl className="ih-experience-stacks" aria-label="경험별 기술 스택">
        {stacks.map(({ name, technologies }) => <div className="ih-experience-stack" key={name}>
          <dt>{name}</dt>
          <dd>{technologies.join(' · ')}</dd>
        </div>)}
      </dl>}
    </header>
    <TodayGlossary />
    {state.status === 'loading' && <p role="status">질문을 불러오는 중…</p>}
    {/* 일부만 받은 채로 열면 학습 완료 기록에서 그 질문들이 빠질 수 있어, 모두 받은 뒤에만 연다 */}
    {state.status === 'empty' && <p role="status">서버에 아직 자료가 없어요({state.missing.map(docLabel).join(', ')}). <Link to={privatePath('data')}>자료 관리</Link>에서 파일을 올려 주세요.{methodLink}</p>}
    {state.status === 'error' && <p role="alert">{state.error || '질문을 불러오지 못했어요.'} 로그인 상태를 확인하고 <button type="button" className="ih-link-btn" onClick={() => { setState({ status: 'loading', docs: {} }); load(); }}>다시 불러오기</button>{methodLink}</p>}
    {methodOnly && params.get('c') === METHOD_TAB.id && <div className="ih-main"><InterviewMethod token={account()?.token || ''} /></div>}
    {state.status === 'ready' && <AnswerCores.Provider value={state.docs['answer-cores']?.ANSWER_CORES || {}}><Hub docs={state.docs} /></AnswerCores.Provider>}
  </div>;
}

function Hub({ docs }: { docs? }) {
  const user = account();
  // 기술·경험·인성 문답의 개인 수정은 기존 소유자 전용 편집 문서로 저장한다.
  const edits = useOfficialInterviewEdits(user?.token || '');
  const editRows = edits.ready ? edits.rows : docs['official-interview-edits'];
  const allCards = useMemo(() => applyQuestionEdits(buildCards({
    questions: list(docs['interview-answers']?.CHANUNG_QUESTIONS), techTopics: BACKEND_TOPICS,
    portfolioTopics: list(docs['portfolio-topics']?.PORTFOLIO_TECH_TOPICS), edits: editRows, docs,
  }), editRows), [docs, editRows]);
  const save = row => {
    if (row.deleted) {
      const card = allCards.find(c => c.id === row.id);
      if (!window.confirm(card?.followups.length ? '이 질문과 꼬리질문을 함께 삭제할까요?' : '이 질문과 답변을 삭제할까요?')) return false;
    }
    return edits.save({ ...edits.rows.find(existing => existing.id === row.id), ...row });
  };
  const technicalEdits = edits.ready ? { ...edits, followups: true, followupDelete: true, save } : null;
  const removeFromFocus = async id => {
    const card = allCards.find(c => c.id === id);
    return await save({ id, deleted: true }) ? [id, ...(card?.followups.map(f => f.id) || [])] : null;
  };
  const cards = useMemo(() => practiceCards(allCards), [allCards]);
  const ids = useMemo(() => allCards.flatMap(c => [c.id, ...c.followups.map(f => f.id)]), [allCards]);
  const { completed, status, toggle, retry } = useChanungCompletion(user, ids, '', { bank: 'interview-hub-completion-v1', importBank: 'chanung-completion-v1' });
  const [params, setParams] = useSearchParams();
  // 지운 카테고리처럼 모르는 주소로 들어오면 기술 전체를 연다
  const tab = [...TABS, ...TECH_CATEGORIES, RESUME_CATEGORY, PERSONAL_CATEGORY, METHOD_TAB].some(t => t.id === params.get('c')) ? params.get('c') : 'all';
  const [query, setQuery] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [hideCores, setHideCores] = useState(false);
  const [depths, setDepths] = useState([]);
  const [focus, setFocus] = useState(null);
  const counts = countByCategory(cards);
  const techTotal = TECH_CATEGORIES.reduce((n, c) => n + counts[c.id], 0);
  // 단계를 먼저 고르고 그 안에서 찾는다(가려진 단계의 글만 맞는 카드가 나오지 않게)
  const visible = filterCards(visibleQuestions(onlyDepth(cards, depths), completed, hideDone), { tab, query });
  const tabCards = filterCards(cards, { tab });
  const activeGroup = techGroupFor(tab);
  const portfolio = groupPortfolioCards(visible);
  const fullPortfolio = groupPortfolioCards(cards.filter(c => c.category === RESUME_CATEGORY.id));
  const groupedResume = tab === RESUME_CATEGORY.id && fullPortfolio.groups.length > 0;
  const questionIds = tabCards.flatMap(c => [c.id, ...c.followups.map(f => f.id)]);
  const doneCount = questionIds.filter(id => completed.includes(id)).length;
  const hasDeck = Array.isArray(docs['resume-deck']) && docs['resume-deck'].length > 0;
  const choose = id => setParams(id === 'all' ? {} : { c: id }, { replace: true });
  const openFocus = (startCardId = null) => {
    const deck = focusDeck(groupedResume ? [...portfolio.groups.flatMap(g => g.cards), ...portfolio.other] : visible);
    if (!deck.length) return;
    setFocus({ deck, start: Math.max(0, deck.findIndex(d => d.cardId === startCardId && d.followupIndex === 0)) });
  };
  const sections = tab === RESUME_CATEGORY.id
    ? [
      ['포트폴리오 경험', visible.filter(card => card.resumeSection === 'portfolio')],
      ['이력서 경험', visible.filter(card => card.resumeSection !== 'portfolio')],
    ]
    : TECH_CATEGORIES.map(c => [c.name, visible.filter(card => card.category === c.id)]);
  if (tab === PERSONAL_CATEGORY.id) sections.push([PERSONAL_CATEGORY.name, visible]);

  // 왼쪽에 카테고리 탭, 오른쪽에 질문 목록(좁은 화면에서는 탭이 위로 올라간다)
  const renderCard = (card, defaultFollowOpen = false) => <Card key={card.id} card={card} edits={technicalEdits} hideCores={hideCores} follow={{ completed, toggle, hideDone }} defaultFollowOpen={defaultFollowOpen}
    done={completed.includes(card.id)} toggleDone={() => toggle(card.id)} startFocus={() => openFocus(card.id)} />;
  const summaryCount = list => list.reduce((sum, c) => sum + 1 + c.followups.length, 0);
  return <div className="ih-layout ih-layout--compact">
    <SideTabs label="면접 질문 카테고리" groups={[
      { label: '준비', current: tab, choose, items: [METHOD_TAB] },
      { label: '기술', current: activeGroup?.id || tab, choose, items: TABS.map(t => ({ ...t, count: t.id === 'all' ? techTotal : TECH_GROUPS.find(g => g.id === t.id).categories.reduce((sum, id) => sum + counts[id], 0) })).filter(t => t.id === 'all' || t.count) },
      { label: '세부 분류', soft: true, current: tab, choose, items: activeGroup?.categories.length > 1 ? TECH_CATEGORIES.filter(c => activeGroup.categories.includes(c.id) && counts[c.id]).map(c => ({ ...c, count: counts[c.id] })) : [] },
      { label: '이력서, 인성', sub: true, current: tab, choose, items: [RESUME_CATEGORY, PERSONAL_CATEGORY].map(t => ({ ...t, count: t.id === RESUME_CATEGORY.id && fullPortfolio.groups.length ? fullPortfolio.groups.length + Number(fullPortfolio.other.length > 0) : counts[t.id] })) },
    ]} />

    {tab === METHOD_TAB.id ? <div className="ih-main"><InterviewMethod token={user?.token || ''} /></div> : <div className="ih-main">
    <Toolbar query={query} setQuery={setQuery} depths={depths} setDepths={setDepths} hideDone={hideDone} setHideDone={setHideDone}
      done={doneCount} total={questionIds.length} canFocus={visible.length > 0} openFocus={() => openFocus()}>
      <label className="ih-check"><input type="checkbox" checked={hideCores} onChange={e => setHideCores(e.target.checked)} /> 핵심어 가리기</label>
    </Toolbar>
    <CompletionStatus status={status} retry={retry} />

    {tab === RESUME_CATEGORY.id && !hasDeck && <p className="ih-intro">경험별 질문을 <Link to={privatePath('resume-deck') + '?edit=1'}>등록하기</Link></p>}
    {(tab === PERSONAL_CATEGORY.id || tab === RESUME_CATEGORY.id) && <AnswerTemplate key={tab} token={user?.token || ''} />}
    <PersonalAdd key={`add-${tab}`} edits={edits} tab={tab} />
    {edits.error && <p role="alert" className="ih-edit-error">{edits.error}</p>}

    {groupedResume ? <>
      <section className="ih-section ih-portfolio-list" aria-label="포트폴리오 경험">
        {portfolio.groups.map(group => <details className="ih-portfolio-group" key={group.id} open={query.trim() || depths.length ? true : undefined}>
          <summary><span>{group.title}</span><small>{summaryCount(group.cards)}문항</small></summary>
          <div className="ih-portfolio-content">{group.cards.map(card => renderCard(card, true))}</div>
        </details>)}
        {portfolio.other.length > 0 && <details className="ih-portfolio-group ih-portfolio-other" open={query.trim() || depths.length ? true : undefined}>
          <summary><span>기타 이력서 경험</span><small>{summaryCount(portfolio.other)}문항</small></summary>
          <div className="ih-portfolio-content">{portfolio.other.map(card => renderCard(card))}</div>
        </details>}
      </section>
    </> : sections.map(([title, list]) => list.length ? <section key={title} className="ih-section" aria-label={title}>
      <h2>{title}<small>{list.length}</small></h2>
      {list.map(card => renderCard(card))}
    </section> : null)}
    {!visible.length && <p className="ih-empty">표시할 질문이 없어요. 검색어나 볼 단계를 바꾸거나 완료 숨기기를 꺼 보세요.</p>}

    <details className="ih-manage">
      <summary>자료 고치기</summary>
      <ul>
        <li><Link to={privatePath('resume-deck') + '?edit=1'}>이력서 꼬리질문 자료 편집</Link></li>
        <li><a href="https://github.com/AnChanUng/mycookie/blob/dev/docs/backend-interview-curriculum.md">기술 질문 출제 근거 및 참고 자료</a></li>
      </ul>
    </details>

    </div>}
    {focus && <FocusMode deck={focus.deck} start={focus.start} completed={completed} toggle={toggle} edits={technicalEdits} stepDone hideCores={hideCores} onDelete={technicalEdits ? removeFromFocus : null} deleting={edits.saving} onClose={() => setFocus(null)} />}
  </div>;
}

/** 인성 탭 맨 위의 질문 추가. 누르면 입력 칸이 열리고, 저장하면 목록 끝에 붙는다 */
function PersonalAdd({ edits, tab }: { edits?; tab? }) {
  const categoryOptions = tab === 'all' ? TECH_CATEGORIES : TECH_CATEGORIES.filter(c => TECH_GROUPS.find(g => g.id === tab)?.categories.includes(c.id));
  const [category, setCategory] = useState(categoryOptions[0]?.id || tab);
  const [stage, setStage] = useState(1);
  const [form, setForm] = useState(null);
  if (!edits.ready) return null;
  if (!form) return <button type="button" className="ih-add-btn" onClick={() => setForm({ question: '', answer: '' })}>+ 질문 추가</button>;
  const submit = async e => {
    e.preventDefault();
    const question = form.question.trim();
    if (!question) return;
    const row = { id: `hub-${crypto.randomUUID()}`, added: true, stage: category === 'ai' || category === 'personal' ? 1 : stage, category: '직접 추가', hub: category, question, answer: form.answer.trim() };
    if (await edits.save(row)) setForm(null);
  };
  return <><div className="ih-edit-form">
    {categoryOptions.length > 1 && <label>카테고리<select value={category} onChange={e => setCategory(e.target.value)}>{categoryOptions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
    {category !== 'personal' && category !== 'ai' && <label>Depth<select value={stage} onChange={e => setStage(Number(e.target.value))}>{[1, 2, 3].map(d => <option key={d} value={d}>Depth {d}</option>)}</select></label>}
  </div><QuestionForm title="질문 추가" form={form} setForm={setForm} onSubmit={submit} onCancel={() => setForm(null)} saving={edits.saving} /></>;
}

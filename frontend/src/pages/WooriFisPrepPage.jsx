import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCompanyPrepState } from '../hooks/useCompanyPrepState';
import PrivateDocs from '../components/PrivateDocs';
import { TodayGlossary } from '../components/StudyGlossary';
import { AnswerTemplate, Card, CompletionStatus, FocusMode, QuestionForm, SideTabs, Toolbar } from '../components/InterviewCards';
import { focusDeck, onlyDepth } from '../data/interviewHub';
import { ADD_GROUPS, PREP_TABS, filterPlan, parseOutline, planData, studyFlow, tabFor, tabOf, withAdded, withBuiltin, withEdit, withImported, withReplaced, withTargetedFollowups, withoutCard, withoutFollowup } from '../data/planCards';
import { PREP_TOPICS } from '../data/prepTopics';
import { TARGETED_FOLLOWUPS, QUESTION_ALIASES, focusCompanyCards } from '../data/companyPractice';
import useChanungCompletion from '../hooks/useChanungCompletion';
import { forgetPrivate } from '../hooks/usePrivateDoc';
import { writePrivate } from '../privateDocs';
import { privatePath } from '../privatePath';
import { account } from '../sync';
import './WooriFisPrep.css';

const BASE = '/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9';
// 준비 자료는 소유자 전용이라 화면 코드에 두지 않고 서버 문서에서 권한으로 받는다. 단계별 질문 문서는 없어도 화면을 연다
const DOCS = ['prep-plan', 'prep-plan-depth'];
const OPTIONAL = ['prep-plan-depth'];

// 면접 준비 화면(InterviewHubPage)과 같은 양식이다. 카드와 메뉴는 components/InterviewCards.jsx를 같이 쓴다
export default function WooriFisPrepPage() {
  const prep = useCompanyPrepState();
  const navigate = useNavigate();
  const [changing, setChanging] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const archived = prep.archived('woorifis');
  const changeArchive = async () => {
    setChanging(true); setArchiveError('');
    const ok = await prep.setArchived('woorifis', !archived);
    setChanging(false);
    if (!ok) setArchiveError('준비 상태를 변경하지 못했어요. 다시 시도해 주세요.');
    else if (!archived) navigate(privatePath('company-interviews'));
  };
  return <div className="ih-page fade-in">
    <header className="ih-head">
      <Link to={privatePath()} className="back-link">← 면접 준비</Link>
      <div className="wf-prep-heading"><h1>우리FIS 면접 준비</h1>
        {prep.status === 'ready' && <button type="button" className="ih-link-btn" disabled={changing} onClick={changeArchive}>{archived ? '다시 준비하기' : '면접 완료 · 기업별 면접으로 이동'}</button>}</div>
      {archiveError && <p role="alert">{archiveError}</p>}
      <p className="ih-intro">제출 서류와 실제 경험을 중심으로 면접을 연습해요. 기술 개념은 <Link to={privatePath()}>전체 면접 준비</Link>에서 학습할 수 있어요.</p>
    </header>
    <TodayGlossary />
    <PrivateDocs keys={DOCS} optional={OPTIONAL} what="면접 준비 자료를">{docs => <Prep docs={docs} />}</PrivateDocs>
  </div>;
}

/** 질문 추가: 묶음을 고르고 질문과 답변을 적으면 그 묶음 끝에 붙는다 */
function AddQuestion({ group, add, addMany, saving }) {
  const [form, setForm] = useState(null);
  const [paste, setPaste] = useState(null);
  const [replace, setReplace] = useState(false);
  const [flow, setFlow] = useState(ADD_GROUPS.find(g => g.name === group)?.id || 'resume');
  if (paste !== null) {
    const found = parseOutline(paste);
    const count = found.questions.length + found.topics.length;
    const follow = found.questions.reduce((n, q) => n + q.followups.length, 0) + found.topics.reduce((n, t) => n + t.questions.length - 1, 0);
    return <form className="ih-edit-form wf-add" aria-label="붙여 넣어 한 번에 추가" onSubmit={async e => { e.preventDefault(); if (count && await addMany(found, replace)) { setPaste(null); setReplace(false); } }}>
      <label>준비한 글 붙여 넣기<textarea rows={12} value={paste} onChange={e => setPaste(e.target.value)} autoFocus
        placeholder={'* 질문\n답변 글\n   * 꼬리질문\n   꼬리질문 답변\n* 다음 질문\n답변 글'} /></label>
      <p className="wf-add-hint" role="status">글머리표(*)로 시작하는 줄이 질문, 그 아래가 답변이에요. 들여 쓴 글머리표는 꼬리질문이 돼요. 번호가 붙은 주제와 Depth 줄 아래의 질문은 프로젝트 경험에 단계별로 들어가요. 질문 {count}개, 꼬리질문 {follow}개를 찾았어요.</p>
      {/* 준비한 글만 남기고 싶을 때: 지금 있는 문항을 모두 지우고 붙여 넣은 글로 바꾼다 */}
      <label className="ih-check wf-replace"><input type="checkbox" checked={replace} onChange={e => setReplace(e.target.checked)} /> 지금 있는 문항을 모두 지우고 이 글만 남기기</label>
      <div className="ih-edit-actions">
        <button type="submit" disabled={saving || !count}>{saving ? '저장 중…' : replace ? `모두 지우고 ${count}개로 바꾸기` : `${count}개 추가`}</button>
        <button type="button" className="ih-ghost" onClick={() => setPaste(null)}>취소</button>
      </div>
    </form>;
  }
  if (!form) return <p className="wf-add-row">
    <button type="button" className="ih-add-btn" onClick={() => setForm({ question: '', answer: '' })}>+ 질문 추가</button>
    <button type="button" className="wf-paste-btn" onClick={() => setPaste('')}>붙여 넣어 한 번에 추가</button>
  </p>;
  const submit = async e => {
    e.preventDefault();
    const question = form.question.trim();
    if (question && await add(flow, { question, answer: form.answer.trim() })) setForm(null);
  };
  return <div className="wf-add">
    <label className="wf-add-group">넣을 묶음 <select value={flow} onChange={e => setFlow(e.target.value)}>
      {ADD_GROUPS.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
    </select></label>
    <QuestionForm title="질문 추가" form={form} setForm={setForm} onSubmit={submit} onCancel={() => setForm(null)} saving={saving} />
  </div>;
}

function Prep({ docs: loaded }) {
  // 문항을 지우면 서버 문서를 고쳐 저장하고, 화면은 저장된 새 문서로 바로 바꾼다
  const [saved, setSaved] = useState(null);
  const [removal, setRemoval] = useState({ busy: false, error: '' });
  const docs = useMemo(() => (saved ? { ...loaded, 'prep-plan': saved } : loaded), [loaded, saved]);
  const { meta, all } = useMemo(() => {
    const plan = planData(docs);
    const edited = docs['prep-plan']?.BUILTIN_EDITS || {};
    return { meta: plan.meta, all: withTargetedFollowups(withBuiltin(studyFlow(plan), PREP_TOPICS, edited), TARGETED_FOLLOWUPS, edited, QUESTION_ALIASES) };
  }, [docs]);
  // 바뀐 문서를 통째로 저장한다. 성공하면 true
  const store = async next => {
    if (!next || removal.busy) return false;
    setRemoval({ busy: true, error: '' });
    try {
      // 이제 쓰지 않는 주제별 확인 글(check)은 저장할 때 문서에서도 지운다
      if (Array.isArray(next.PROJECT_TOPICS)) next = { ...next, PROJECT_TOPICS: next.PROJECT_TOPICS.map(topic => { const copy = { ...topic }; delete copy.check; return copy; }) };
      await writePrivate('prep-plan', next, account()?.token);
      forgetPrivate('prep-plan');
      setSaved(next);
      setRemoval({ busy: false, error: '' });
      return true;
    } catch (error) {
      setRemoval({ busy: false, error: error?.response?.data?.error || '저장하지 못했어요. 잠시 후 다시 해 주세요.' });
      return false;
    }
  };
  // 카드의 수정, 삭제 단추가 부르는 저장. 삭제는 되돌릴 수 없어 한 번 묻는다
  const edits = {
    rows: [], saving: removal.busy, followups: true, followupDelete: true,
    save: row => {
      const plan = docs['prep-plan'];
      if (!row.deleted) return store(withEdit(plan, row.id, row));
      const card = all.find(c => c.id === row.id);
      if (!card) {
        const follow = all.flatMap(c => c.followups).find(f => f.id === row.id);
        if (!window.confirm(`"${follow?.question || '이'}" 꼬리질문을 지울까요? 답변도 함께 지워지고 되돌릴 수 없어요.`)) return false;
        return store(withoutFollowup(plan, row.id));
      }
      if (!window.confirm(`"${card?.question || '이'}" 질문을 자료에서 완전히 지울까요? 꼬리질문과 답변도 함께 지워지고 되돌릴 수 없어요.`)) return false;
      return store(withoutCard(plan, row.id));
    },
  };
  // 모두 지우고 바꾸기는 되돌릴 수 없어 한 번 묻는다
  const addMany = (found, replace = false) => {
    const id = `pasted-${Date.now().toString(36)}`;
    if (!replace) return store(withImported(docs['prep-plan'], found, id));
    if (!window.confirm('지금 있는 문항과 답변을 모두 지우고 붙여 넣은 글만 남길까요? 되돌릴 수 없어요.')) return false;
    return store(withReplaced(docs['prep-plan'], found, id));
  };
  const add = (flow, row) => store(withAdded(docs['prep-plan'], flow, row, `added-${Date.now().toString(36)}`));
  // 꼬리질문(단계별 질문)도 하나씩 학습 완료를 표시한다
  const ids = useMemo(() => all.flatMap(c => [c.id, ...c.followups.map(f => f.id)]), [all]);
  const { completed, status, toggle, retry } = useChanungCompletion(account(), ids, '', { bank: 'woorifis-completion-v1' });
  const [params, setParams] = useSearchParams();
  // 실전 목록과 전체 목록은 보기만 달라지고 학습 기록은 같은 ID를 사용한다.
  const [showAll, setShowAll] = useState(false);
  const practice = useMemo(() => focusCompanyCards(all, showAll, docs['prep-plan']?.REVIEW_FOCUS), [all, showAll, docs]);
  const groups = PREP_TABS.map(name => ({ id: name, name, count: practice.filter(c => tabOf(c) === name).length })).filter(g => g.count);
  const group = tabFor(params.get('group'), all);
  const inTab = group === 'all' ? practice : practice.filter(c => tabOf(c) === group);
  const [query, setQuery] = useState('');
  const [depths, setDepths] = useState([]);
  const [hideDone, setHideDone] = useState(false);
  // 핵심어는 가린 채로 시작한다(먼저 떠올려 보고, 필요할 때 켜서 본다)
  const [hideCores, setHideCores] = useState(true);
  const [focus, setFocus] = useState(null);
  // 단계를 먼저 고르고 그 안에서 찾는다(가려진 단계의 글만 맞는 카드가 나오지 않게)
  // 단계 필터로 꼬리질문이 대표 위치에 올라와도 실제 문항 ID로 수정·삭제·완료한다.
  const scoped = onlyDepth(inTab, depths).map(c => c.answerId ? { ...c, id: c.answerId } : c);
  const visible = filterPlan(scoped, { query, hideDone, completed });
  const hiddenCards = hideDone ? filterPlan(scoped, { query, hideDone: false, completed }).length - visible.length : 0;
  const go = next => setParams(next === 'all' ? {} : { group: next }, { replace: true });
  const openFocus = (cardId = null) => {
    // 완료 숨기기를 켰으면 완료한 꼬리질문도 건너뛴다
    const deck = focusDeck(visible).filter(d => !hideDone || !completed.includes(d.id));
    if (deck.length) setFocus({ deck, start: Math.max(0, deck.findIndex(d => d.cardId === cardId)) });
  };

  const removeFromFocus = async id => {
    const card = all.find(c => c.id === id);
    if (!await edits.save({ id, deleted: true })) return null;
    return card ? [id, ...card.followups.map(f => f.id)] : [id];
  };
  const followIds = practice.flatMap(c => c.followups.map(f => f.id));

  return <>
    {/* 한 줄 소개와 제출 안내가 자료에 없으면 빈 상자를 그리지 않는다 */}
    {(meta.keyline || meta.submitted || meta.certs.length > 0) && <div className="wf-summary">
      {meta.keyline && <strong>{meta.keyline}</strong>}
      <span>{[meta.submitted, ...meta.certs].filter(Boolean).join(', ')}</span>
    </div>}
    <div className="ih-layout">
      <SideTabs label="공부 순서" groups={[
        { label: '공부 순서', current: group, choose: go, items: [{ id: 'all', name: '전체', count: practice.length }, ...groups] },
      ]} />

      <div className="ih-main">
        <Toolbar query={query} setQuery={setQuery} depths={depths} setDepths={setDepths} hideDone={hideDone} setHideDone={setHideDone}
          done={practice.filter(c => completed.includes(c.id)).length} total={practice.length} canFocus={visible.length > 0} openFocus={() => openFocus()}>
          <label className="ih-check"><input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} /> 기존 공통 CS·중복 질문 포함</label>
          <label className="ih-check"><input type="checkbox" checked={hideCores} onChange={e => setHideCores(e.target.checked)} /> 핵심어 가리기</label>
        </Toolbar>
        <CompletionStatus status={status} retry={retry} />
        <p className="ih-status" role="status">꼬리질문 완료 {followIds.filter(id => completed.includes(id)).length}/{followIds.length}</p>

        {!showAll && <p className="ih-intro">실전 질문 위주로 표시해요. 숨긴 질문과 학습 기록은 기존 공통 CS·중복 질문 포함을 켜면 확인할 수 있어요.</p>}
        <AnswerTemplate open />
        {removal.error && <p role="alert">{removal.error}</p>}
        <AddQuestion key={group} add={add} addMany={addMany} saving={removal.busy} />
        {PREP_TABS.map(name => ({ name, list: visible.filter(c => tabOf(c) === name) })).filter(g => g.list.length).map(g => <section key={g.name} className="ih-section" aria-label={g.name}>
          <h2>{g.name}<small>{g.list.length}</small></h2>
          {g.list.map((card, i) => <Card key={card.id} card={card} index={i} hideCores={hideCores}
            done={completed.includes(card.id)} toggleDone={() => toggle(card.id)} startFocus={() => openFocus(card.id)} edits={edits} follow={{ completed, toggle, hideDone }} />)}
        </section>)}
        {hideDone && hiddenCards > 0 && <p className="ih-hidden-note" role="status">완료한 질문 {hiddenCards}개를 숨겼어요. 완료 숨기기를 끄면 다시 보여요.</p>}
        {!visible.length && <p className="ih-empty">표시할 질문이 없어요. 검색어나 볼 단계를 바꾸거나 완료 숨기기를 꺼 보세요.</p>}

        <details className="ih-manage">
          <summary>다른 자료</summary>
          <ul>
            <li><Link to={BASE + '/companies'}>기업 선택</Link></li>
            <li><Link to={BASE + '/experience'}>경험 정리</Link></li>
            <li><Link to={privatePath('data')}>자료 관리</Link></li>
          </ul>
        </details>
      </div>
      {focus && <FocusMode loop stepDone hideCores={hideCores} deck={focus.deck} start={focus.start} completed={completed} toggle={toggle} onDelete={removeFromFocus} deleting={removal.busy} deleteError={removal.error} onClose={() => setFocus(null)} />}
    </div>
  </>;
}

import { useMemo, useState, type FormEvent, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { Card, CompletionStatus, FocusMode, SideTabs } from '../components/InterviewCards';
import { STUDY_CARDS, STUDY_CATEGORIES, STUDY_GROUPS } from '../data/techStudyDeck';
import { applyQuestionEdits, focusDeck } from '../data/interviewHub';
import useChanungCompletion from '../hooks/useChanungCompletion';
import useOfficialInterviewEdits from '../hooks/useOfficialInterviewEdits';
import { privatePath } from '../privatePath';
import { account, onAccountChange } from '../sync';

const KINDS = [['all', '전체'], ['basic', '기본 질문'], ['did', '마이쿠키 경험']];
const VIEWS = [['all', '전체'], ['todo', '완료 숨기기'], ['done', '완료만']];
const textOf = card => [card.topic, card.question, card.did, card.answer, ...card.followups.flatMap(f => [f.question, f.answer])].join(' ').toLowerCase();

const tokenSnapshot = () => account()?.token || '';

/** 백엔드 면접 총정리(/backend-interview). 누구나 보는 화면이라 권한이 필요한 고친 답변은 읽지 않는다 */
export function BackendInterviewPage() {
  // 화면을 둔 채 로그인하거나 로그아웃하면 그 계정의 완료 기록으로 새로 그린다
  const token = useSyncExternalStore(onAccountChange, tokenSnapshot, () => '');
  return <TechStudyPage key={token} open />;
}

/** 백엔드 신입 기본 질문과 마이쿠키에서 실제로 한 일을 같은 분야로 묶어 묻고 답한다. 카드는 data/techStudyDeck.ts. open은 공개 화면 */
export default function TechStudyPage({ open = false }: { open?: boolean }) {
  const user = account();
  const [tab, setTab] = useState('all');
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState('all');
  const [focus, setFocus] = useState(null);
  const edits = useOfficialInterviewEdits(open ? '' : user?.token || '');
  const [parentId, setParentId] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const cards = useMemo(() => applyQuestionEdits(STUDY_CARDS, edits.rows).map(card => ({
    ...card,
    followups: [...card.followups, ...edits.rows.filter(row => row.parentId === card.id && !row.deleted)
      .map(row => ({ id: row.id, question: row.question ?? '', answer: row.answer ?? '', depth: 2, format: 'original' }))],
  })), [edits.rows]);
  const ids = useMemo(() => cards.flatMap(card => [card.id, ...card.followups.map(followup => followup.id)]), [cards]);
  async function addFollowup(event: FormEvent) {
    event.preventDefault();
    if (!parentId || !question.trim() || edits.saving) return;
    if (await edits.save({ id: crypto.randomUUID(), parentId, question: question.trim(), answer: answer.trim() })) {
      setQuestion('');
      setAnswer('');
      setParentId('');
    }
  }
  // 면접 준비 화면에서 완료한 기본 질문은 읽어 와서 함께 표시한다(그 화면의 기록은 바꾸지 않는다)
  const { completed, status, toggle, retry } = useChanungCompletion(user, ids, '', { bank: 'tech-study-completion-v1', importBank: open ? '' : 'interview-hub-completion-v1' });
  const isDone = card => completed.includes(card.id);

  const ofKind = cards.filter(c => kind === 'all' || (kind === 'did') === Boolean(c.did));
  const picked = STUDY_CATEGORIES.filter(c => tab === 'all' || c.id === tab);
  const inTab = ofKind.filter(c => picked.some(p => p.id === c.category));
  const q = query.trim().toLowerCase();
  const sections = picked
    .map(c => ({ ...c, shown: inTab.filter(card => card.category === c.id && (view === 'all' || (view === 'done') === isDone(card)) && (!q || `${c.name} ${textOf(card)}`.toLowerCase().includes(q))) }))
    .filter(s => s.shown.length);
  const openFocus = (id = null) => {
    const deck = focusDeck(sections.flatMap(s => s.shown));
    if (deck.length) setFocus({ deck, start: Math.max(0, deck.findIndex(item => item.id === id)) });
  };
  const item = c => ({ id: c.id, name: c.name, count: ofKind.filter(card => card.category === c.id).length });

  return <div className="ih-page fade-in">
    <header className="ih-head">
      {!open && <Link to={privatePath()} className="back-link">← 면접 준비</Link>}
      <h1>{open ? '백엔드 면접 총정리' : '기술 공부'}</h1>
      {!open && <p>백엔드 신입 기본 질문과 마이쿠키를 만들며 쓴 기술을 분야별로 모았어요. 먼저 말로 답해 본 뒤 모범답안을 열어 보세요.</p>}
    </header>
    <div className="ih-layout ih-layout--line">
      <SideTabs label="기술 분야" groups={[
        { label: '모두', current: tab, choose: setTab, items: [{ id: 'all', name: '전체', count: ofKind.length }] },
        ...STUDY_GROUPS.map(g => ({ label: g.name, current: tab, choose: setTab, items: STUDY_CATEGORIES.filter(c => g.categories.includes(c.id)).map(item) })),
      ]} />
      <div className="ih-main">
        <div className="ih-toolbar">
          <div className="ih-toolbar-row">
            <input type="search" aria-label="질문 검색" placeholder="기술, 질문, 답변 검색" value={query} onChange={e => setQuery(e.target.value)} />
            <button type="button" className="ih-focus-btn" disabled={!sections.length} onClick={() => openFocus()}>하나씩 보기</button>
          </div>
          <div className="ih-toolbar-row">
            <fieldset className="ih-seg">
              <legend className="sr-only">질문 종류</legend>
              {KINDS.map(([id, name]) => <label key={id}><input type="radio" name="study-kind" checked={kind === id} onChange={() => setKind(id)} /><span>{name}</span></label>)}
            </fieldset>
            <fieldset className="ih-seg">
              <legend className="sr-only">학습 완료</legend>
              {VIEWS.map(([id, name]) => <label key={id}><input type="radio" name="study-view" checked={view === id} onChange={() => setView(id)} /><span>{name}</span></label>)}
            </fieldset>
            <span className="ih-progress">완료 {inTab.filter(isDone).length}/{inTab.length}</span>
          </div>
        </div>
        <CompletionStatus status={status} retry={retry} />
        {edits.error && <p role="alert" className="ih-edit-error">{edits.error}</p>}
        {sections.map(s => <section className="ih-section" key={s.id} aria-label={s.name}>
          <h2>{s.name} <small>{s.shown.length}개</small></h2>
          {s.shown.map(card => <div key={card.id}><Card card={card} done={isDone(card)} toggleDone={() => toggle(card.id)}
            follow={{ completed, toggle, hideDone: view === 'todo' }} startFocus={() => openFocus(card.id)} />
            {edits.ready && (parentId === card.id ? <form className="ih-toolbar" onSubmit={addFollowup}>
              <label>꼬리질문 <textarea value={question} onChange={e => setQuestion(e.target.value)} /></label>
              <label>답변 <textarea value={answer} onChange={e => setAnswer(e.target.value)} /></label>
              <button type="submit" disabled={!question.trim() || edits.saving}>저장</button>
              <button type="button" disabled={edits.saving} onClick={() => { setParentId(''); setQuestion(''); setAnswer(''); }}>취소</button>
            </form> : <button className="ih-focus-btn" type="button" onClick={() => { setParentId(card.id); setQuestion(''); setAnswer(''); }}>꼬리질문 추가</button>)}
          </div>)}
        </section>)}
        {!sections.length && <p className="ih-empty">{view === 'done' && !inTab.some(isDone) ? '아직 완료한 질문이 없어요. 답해 본 질문에 학습 완료를 눌러 보세요.'
          : view === 'todo' && inTab.length > 0 && inTab.every(isDone) ? '이 분야의 질문을 모두 완료했어요.' : '조건에 맞는 질문이 없어요. 분야나 검색어를 바꿔 보세요.'}</p>}
      </div>
    </div>
    {open && <p className="ih-status">일부 설명은 <a href="https://github.com/gyoogle/tech-interview-for-developer" target="_blank" rel="noopener noreferrer">tech-interview-for-developer</a>(MIT, Copyright 2019 Gyuseok Kim)를 참고했어요.</p>}
    {focus && <FocusMode deck={focus.deck} start={focus.start} completed={completed} toggle={toggle} stepDone onClose={() => setFocus(null)} />}
  </div>;
}

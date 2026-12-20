import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CompletionStatus, FocusMode, SideTabs } from '../components/InterviewCards';
import { TECH_STUDY, techStudyCards } from '../data/techStudy';
import { focusDeck } from '../data/interviewHub';
import useChanungCompletion from '../hooks/useChanungCompletion';
import { privatePath } from '../privatePath';
import { account } from '../sync';

const GROUPS = TECH_STUDY.map(category => ({ ...category, cards: techStudyCards(category) }));
const CARDS = GROUPS.flatMap(g => g.cards);
const IDS = CARDS.flatMap(c => [c.id, ...c.followups.map(f => f.id)]);
const textOf = card => [card.topic, card.question, card.note, card.answer, ...card.followups.flatMap(f => [f.question, f.answer])].join(' ').toLowerCase();

/** 기술 공부: 마이쿠키를 개발하고 배포하며 쓴 기술을 분야별로 묻고 답한다. 내용은 data/techStudy.ts */
export default function TechStudyPage() {
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [focus, setFocus] = useState(null);
  const { completed, status, toggle, retry } = useChanungCompletion(account(), IDS, '', { bank: 'tech-study-completion-v1' });
  const isDone = card => completed.includes(card.id);
  const q = query.trim().toLowerCase();
  const groups = GROUPS.filter(g => tab === 'all' || g.id === tab)
    .map(g => ({ ...g, shown: g.cards.filter(c => (!hideDone || !isDone(c)) && (!q || `${g.name} ${textOf(c)}`.toLowerCase().includes(q))) }))
    .filter(g => g.shown.length);
  const inTab = GROUPS.filter(g => tab === 'all' || g.id === tab).flatMap(g => g.cards);
  const openFocus = (id = null) => {
    const deck = focusDeck(groups.flatMap(g => g.shown));
    if (deck.length) setFocus({ deck, start: Math.max(0, deck.findIndex(item => item.id === id)) });
  };

  return <div className="ih-page fade-in">
    <header className="ih-head">
      <Link to={privatePath()} className="back-link">← 면접 준비</Link>
      <h1>기술 공부</h1>
      <p>마이쿠키를 개발하고 배포하면서 쓴 기술을 질문과 모범답안으로 정리했어요. 먼저 말로 답해 본 뒤 모범답안을 열어 보세요.</p>
    </header>
    <div className="ih-layout">
      <SideTabs label="기술 분야" groups={[{
        label: '분야', current: tab, choose: setTab,
        items: [{ id: 'all', name: '전체', count: CARDS.length }, ...GROUPS.map(g => ({ id: g.id, name: g.name, count: g.cards.length }))],
      }]} />
      <div className="ih-main">
        <div className="ih-toolbar">
          <div className="ih-toolbar-row">
            <input type="search" aria-label="질문 검색" placeholder="기술, 질문, 답변 검색" value={query} onChange={e => setQuery(e.target.value)} />
            <button type="button" className="ih-focus-btn" disabled={!groups.length} onClick={() => openFocus()}>하나씩 보기</button>
          </div>
          <div className="ih-toolbar-row">
            <label className="ih-check"><input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} /> 완료 숨기기</label>
            <span className="ih-progress">완료 {inTab.filter(isDone).length}/{inTab.length}</span>
          </div>
        </div>
        <CompletionStatus status={status} retry={retry} />
        {groups.map(g => <section className="ih-section" key={g.id} aria-label={g.name}>
          <h2>{g.name} <small>{g.shown.length}개, {g.stack}</small></h2>
          {g.shown.map(card => <Card key={card.id} card={card} done={isDone(card)} toggleDone={() => toggle(card.id)}
            follow={{ completed, toggle, hideDone }} startFocus={() => openFocus(card.id)} />)}
        </section>)}
        {!groups.length && <p className="ih-empty">조건에 맞는 질문이 없어요. 분야나 검색어를 바꿔 보세요.</p>}
      </div>
    </div>
    {focus && <FocusMode deck={focus.deck} start={focus.start} completed={completed} toggle={toggle} stepDone onClose={() => setFocus(null)} />}
  </div>;
}

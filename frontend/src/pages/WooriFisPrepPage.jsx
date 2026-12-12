import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PrivateDocs from '../components/PrivateDocs';
import { Card, CompletionStatus, FocusMode, SideTabs, Toolbar } from '../components/InterviewCards';
import { focusDeck, onlyDepth } from '../data/interviewHub';
import { filterPlan, groupsOf, planData } from '../data/planCards';
import useChanungCompletion from '../hooks/useChanungCompletion';
import { privatePath } from '../privatePath';
import { account } from '../sync';
import './WooriFisPrep.css';

const BASE = '/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9';
// 준비 자료는 소유자 전용이라 화면 코드에 두지 않고 서버 문서에서 권한으로 받는다. 단계별 질문 문서는 없어도 화면을 연다
const DOCS = ['prep-plan', 'prep-plan-depth'];
const OPTIONAL = ['prep-plan-depth'];
const INTRO = {
  project: '첫 질문은 1분 안으로, 꼬리질문은 30초 안으로 소리 내어 답한 뒤 답변을 열어 보세요.',
  essay: '문항마다 1분 안으로 답한 뒤 꼬리질문까지 이어서 답해 보세요.',
  cs: 'Depth 1부터 차례로 답해 보세요. 막힌 단계가 다음에 공부할 곳이에요.',
};

// 면접 준비 화면(InterviewHubPage)과 같은 양식이다. 카드와 메뉴는 components/InterviewCards.jsx를 같이 쓴다
export default function WooriFisPrepPage() {
  return <div className="ih-page fade-in">
    <header className="ih-head">
      <Link to={privatePath()} className="back-link">← 면접 준비</Link>
      <h1>우리FIS 면접 준비</h1>
    </header>
    <PrivateDocs keys={DOCS} optional={OPTIONAL} what="면접 준비 자료를">{docs => <Prep docs={docs} />}</PrivateDocs>
  </div>;
}

function Prep({ docs }) {
  const { meta, sections, pt, cards } = useMemo(() => planData(docs), [docs]);
  const all = useMemo(() => sections.flatMap(s => cards[s.id] || []), [sections, cards]);
  const ids = useMemo(() => all.map(c => c.id), [all]);
  const { completed, status, toggle, retry } = useChanungCompletion(account(), ids, '', { bank: 'woorifis-completion-v1' });
  const [params, setParams] = useSearchParams();
  const section = sections.some(s => s.id === params.get('section')) ? params.get('section') : sections[0]?.id;
  const inSection = cards[section] || [];
  const groups = groupsOf(inSection);
  const group = groups.some(g => g.id === params.get('group')) ? params.get('group') : 'all';
  const [query, setQuery] = useState('');
  const [depth, setDepth] = useState(0);
  const [hideDone, setHideDone] = useState(false);
  const [hideCores, setHideCores] = useState(false);
  const [focus, setFocus] = useState(null);
  const visible = onlyDepth(filterPlan(inSection, { group, query, hideDone, completed }), depth);
  const go = (nextSection, nextGroup = 'all') => setParams({
    ...(nextSection === sections[0]?.id ? {} : { section: nextSection }), ...(nextGroup === 'all' ? {} : { group: nextGroup }),
  }, { replace: true });
  const openFocus = (cardId = null) => {
    const deck = focusDeck(visible);
    if (deck.length) setFocus({ deck, start: Math.max(0, deck.findIndex(d => d.cardId === cardId && d.followupIndex === 0)) });
  };

  return <>
    <div className="wf-summary">
      {meta.keyline && <strong>{meta.keyline}</strong>}
      <span>{[meta.submitted, ...meta.certs].filter(Boolean).join(', ')}</span>
    </div>
    <div className="ih-layout">
      <SideTabs label="준비 영역" groups={[
        { label: '준비 영역', current: section, choose: id => go(id), items: sections.map(s => ({ id: s.id, name: s.label, count: (cards[s.id] || []).length })) },
        { label: '주제', sub: true, soft: true, current: group, choose: id => go(section, id), items: groups.length > 1 ? [{ id: 'all', name: '전체', count: inSection.length }, ...groups] : [] },
      ]} />

      <div className="ih-main">
        <Toolbar query={query} setQuery={setQuery} depth={depth} setDepth={setDepth} hideDone={hideDone} setHideDone={setHideDone}
          done={all.filter(c => completed.includes(c.id)).length} total={all.length} canFocus={visible.length > 0} openFocus={() => openFocus()}>
          <label className="ih-check"><input type="checkbox" checked={hideCores} onChange={e => setHideCores(e.target.checked)} /> 핵심어 가리기</label>
        </Toolbar>
        <CompletionStatus status={status} retry={retry} />

        {INTRO[section] && <p className="ih-intro">{INTRO[section]}</p>}
        {section === 'pt' && <PtPlan pt={pt} />}
        {groupsOf(visible).map(g => <section key={g.id} className="ih-section" aria-label={g.name}>
          <h2>{g.name}<small>{g.count}</small></h2>
          {visible.filter(c => c.group === g.id).map((card, i) => <Card key={card.id} card={card} index={i} hideCores={hideCores}
            done={completed.includes(card.id)} toggleDone={() => toggle(card.id)} startFocus={() => openFocus(card.id)} />)}
        </section>)}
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
      {focus && <FocusMode deck={focus.deck} start={focus.start} completed={completed} toggle={toggle} onClose={() => setFocus(null)} />}
    </div>
  </>;
}

/** 발표 시간 배분과 요령 */
function PtPlan({ pt }) {
  return <div className="ih-intro">
    <strong>전체 {pt.total}, 슬라이드 {pt.slides.length}장</strong>
    <div className="wf-timeline" aria-label="시간 배분">{pt.slides.map(s => <span key={s.no} style={{ flexGrow: s.seconds }} title={s.title}>{s.no}<small>{s.seconds}초</small></span>)}</div>
    {pt.tips.length > 0 && <ul className="wf-tips">{pt.tips.map(t => <li key={t}>{t}</li>)}</ul>}
  </div>;
}

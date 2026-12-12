import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PrivateDocs from '../components/PrivateDocs';
import { Card, CompletionStatus, FocusMode, SideTabs, Toolbar } from '../components/InterviewCards';
import { focusDeck, onlyDepth } from '../data/interviewHub';
import { filterPlan, groupsOf, planData, studyFlow, withoutCard } from '../data/planCards';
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
const INTRO = '순서대로 소리 내어 답한 뒤 답변을 열어 보세요. 하나씩 보기는 끝까지 가면 처음으로 돌아가 계속 이어져요.';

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

function Prep({ docs: loaded }) {
  // 문항을 지우면 서버 문서를 고쳐 저장하고, 화면은 저장된 새 문서로 바로 바꾼다
  const [saved, setSaved] = useState(null);
  const [removal, setRemoval] = useState({ busy: false, error: '' });
  const docs = useMemo(() => (saved ? { ...loaded, 'prep-plan': saved } : loaded), [loaded, saved]);
  const { meta, all } = useMemo(() => { const plan = planData(docs); return { meta: plan.meta, all: studyFlow(plan) }; }, [docs]);
  const remove = async card => {
    const next = withoutCard(docs['prep-plan'], card.id);
    if (!next || removal.busy) return;
    if (!window.confirm(`"${card.question}" 질문을 자료에서 완전히 지울까요? 꼬리질문과 답변도 함께 지워지고 되돌릴 수 없어요.`)) return;
    setRemoval({ busy: true, error: '' });
    try {
      await writePrivate('prep-plan', next, account()?.token);
      forgetPrivate('prep-plan');
      setSaved(next);
      setRemoval({ busy: false, error: '' });
    } catch (error) {
      setRemoval({ busy: false, error: error?.response?.data?.error || '지우지 못했어요. 잠시 후 다시 해 주세요.' });
    }
  };
  const ids = useMemo(() => all.map(c => c.id), [all]);
  const { completed, status, toggle, retry } = useChanungCompletion(account(), ids, '', { bank: 'woorifis-completion-v1' });
  const [params, setParams] = useSearchParams();
  const groups = groupsOf(all);
  const group = groups.some(g => g.id === params.get('group')) ? params.get('group') : 'all';
  const [query, setQuery] = useState('');
  const [depth, setDepth] = useState(0);
  const [hideDone, setHideDone] = useState(false);
  const [hideCores, setHideCores] = useState(false);
  const [focus, setFocus] = useState(null);
  const visible = onlyDepth(filterPlan(all, { group, query, hideDone, completed }), depth);
  const go = next => setParams(next === 'all' ? {} : { group: next }, { replace: true });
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
      <SideTabs label="공부 순서" groups={[
        { label: '공부 순서', current: group, choose: go, items: [{ id: 'all', name: '전체', count: all.length }, ...groups] },
      ]} />

      <div className="ih-main">
        <Toolbar query={query} setQuery={setQuery} depth={depth} setDepth={setDepth} hideDone={hideDone} setHideDone={setHideDone}
          done={all.filter(c => completed.includes(c.id)).length} total={all.length} canFocus={visible.length > 0} openFocus={() => openFocus()}>
          <label className="ih-check"><input type="checkbox" checked={hideCores} onChange={e => setHideCores(e.target.checked)} /> 핵심어 가리기</label>
        </Toolbar>
        <CompletionStatus status={status} retry={retry} />

        <p className="ih-intro">{INTRO}</p>
        {removal.error && <p role="alert">{removal.error}</p>}
        {groupsOf(visible).map(g => <section key={g.id} className="ih-section" aria-label={g.name}>
          <h2>{g.name}<small>{g.count}</small></h2>
          {visible.filter(c => c.group === g.id).map((card, i) => <Card key={card.id} card={card} index={i} hideCores={hideCores}
            done={completed.includes(card.id)} toggleDone={() => toggle(card.id)} startFocus={() => openFocus(card.id)}
            onRemove={card.fixed ? null : () => remove(card)} />)}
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
      {focus && <FocusMode loop deck={focus.deck} start={focus.start} completed={completed} toggle={toggle} onClose={() => setFocus(null)} />}
    </div>
  </>;
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { account } from '../sync';
import { privatePath } from '../privatePath';
import { readPrivate } from '../privateDocs';
import { FocusMode } from '../components/InterviewCards';
import { GlossaryCapture } from '../components/StudyGlossary';
import { useCompanyPrepState } from '../hooks/useCompanyPrepState';
import { GROUPS, normalizeCompanies } from '../data/companyInterviews';
import './InterviewHub.css';
import './CompanyInterviews.css';

// 기업별 면접 질문(소유자 전용). 내가 본 곳과 지인이 본 곳을 나눠, 기업을 누르면 그곳에서 나온 질문을 모아 보여 준다.
// 후기는 외부에 공개하지 않는 자료라 화면 코드에 두지 않고 서버 문서(company-interviews)에서 권한으로 받는다.
export default function CompanyInterviewsPage() {
  const prep = useCompanyPrepState();
  const [state, setState] = useState<{ status: string; data; others? }>({ status: 'loading', data: null, others: null });
  useEffect(() => {
    let alive = true;
    const token = account()?.token || '';
    Promise.all([readPrivate('company-interviews', token), readPrivate('others-interviews', token)])
      .then(([main, others]) => { if (alive) setState({ status: 'ready', data: main.data, others: others.data }); })
      .catch(() => { if (alive) setState({ status: 'error', data: null }); });
    return () => { alive = false; };
  }, []);
  const prepGroup = <PrepGroup archived={prep.archived('woorifis')} />;
  const companies = useMemo(() => normalizeCompanies(state.data, state.others), [state.data, state.others]);

  return <div className="ih-page fade-in">
    <header className="ih-head">
      <Link to={privatePath()} className="back-link">← 면접 준비</Link>
      <h1>기업별 면접</h1>
    </header>
    {!companies.length && <nav className="ci-groups" aria-label="기업 고르기">{prepGroup}</nav>}
    {state.status === 'loading' && <p role="status">질문을 불러오는 중…</p>}
    {state.status === 'error' && <p role="alert">질문을 불러오지 못했어요. 소유자 계정으로 로그인했는지 확인해 주세요.</p>}
    {state.status === 'ready' && (companies.length
      ? <Companies companies={companies} prepGroup={prepGroup} />
      : <p className="ih-empty">아직 올린 기업별 질문이 없어요. <Link to={privatePath('data')}>자료 관리</Link>에서 파일을 올려 주세요.</p>)}
  </div>;
}

// 따로 준비 화면이 있는 기업. 질문을 여기로 복사하지 않고 그 화면으로 보낸다
function PrepGroup({ archived }: { archived?: boolean }) {
  return <section className="ci-group" aria-label="면접 준비">
    <h2>{archived ? '준비를 마친 곳' : '준비 중인 곳'}</h2>
    <div className="ci-chips"><Link className="ci-chip" to={privatePath('woorifis')}>우리FIS<span aria-hidden="true">→</span></Link></div>
  </section>;
}

function Companies({ companies, prepGroup }: { companies?; prepGroup? }) {
  const [params, setParams] = useSearchParams();
  const picked = companies.find(c => c.id === params.get('c')) || companies[0];
  const [focus, setFocus] = useState(null);
  const choose = id => setParams({ c: id }, { replace: true });
  const deck = picked.questions.map((q, i) => ({ id: `${picked.id}-${i}`, cardId: `${picked.id}-${i}`, question: q.q, topic: picked.name, answer: q.answer || '' }));

  return <div className="ci-layout">
    <nav className="ci-groups" aria-label="기업 고르기">
      {prepGroup}
      {GROUPS.map(g => {
        const list = companies.filter(c => c.group === g.id);
        return list.length ? <section key={g.id} className="ci-group" aria-label={g.name}>
          <h2>{g.name}<small>{list.length}</small></h2>
          <div className="ci-chips">
            {list.map(c => <button key={c.id} type="button" className="ci-chip" aria-pressed={c.id === picked.id} onClick={() => choose(c.id)}>
              {c.name}<small>{c.questions.length}</small>
            </button>)}
          </div>
        </section> : null;
      })}
    </nav>

    <section className="ci-detail" aria-label={`${picked.name} 질문`}>
      <div className="ci-detail-head">
        <div>
          <h2>{picked.name}</h2>
          <p className="ci-meta">{[GROUPS.find(g => g.id === picked.group)?.name, picked.date, picked.stage].filter(Boolean).join(', ')}</p>
        </div>
        <button type="button" className="ih-focus-btn" onClick={() => setFocus({ start: 0 })}>하나씩 보기</button>
      </div>
      {picked.track && <p><Link to={privatePath('interviews') + '?track=' + encodeURIComponent(picked.track)}>상세 답변과 꼬리질문 →</Link></p>}
      {picked.note && <p className="ih-intro">{picked.note}</p>}
      <ol className="ci-questions">
        {picked.questions.map((q, i) => <li key={i} className="ih-card">
          {q.tag && <div className="ih-card-top"><span className="ih-tag ih-tag--soft">{q.tag}</span></div>}
          <h3 className="ih-question">{q.q}</h3>
          <GlossaryCapture item={{ id: `${picked.id}-${i}`, question: q.q, topic: picked.name }} />
          {q.answer && <details className="ih-answer"><summary>답변 보기</summary><p>{q.answer}</p></details>}
        </li>)}
      </ol>
    </section>
    {focus && <FocusMode deck={deck} start={focus.start} onClose={() => setFocus(null)} />}
  </div>;
}

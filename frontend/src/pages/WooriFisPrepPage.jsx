import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PrivateDocs from '../components/PrivateDocs';
import './CompanyPrep.css';
import './WooriFisPrep.css';

const BASE = '/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9';
const DEPTH_NAMES = { 1: '개념, 경험', 2: '이유, 실무 적용', 3: '내부 동작, 한계, 장애' };
// 준비 자료는 소유자 전용이라 화면 코드에 두지 않고 서버 문서에서 권한으로 받는다. 단계별 질문 문서는 없어도 화면을 연다
const DOCS = ['prep-plan', 'prep-plan-depth'];
const OPTIONAL = ['prep-plan-depth'];
const list = value => (Array.isArray(value) ? value : []);
// 서버 문서 두 개를 화면이 쓰는 한 묶음으로 만든다. csChain은 CS 질문 하나를 depth 1(본 질문)부터 3까지 이어 붙인다
function prepData(docs) {
  const plan = docs['prep-plan'] || {};
  const depth = docs['prep-plan-depth']?.CS_DEPTH || {};
  const CS_QUESTIONS = list(plan.CS_QUESTIONS);
  const csChain = q => [{ q: q.q, a: q.a }, ...list(depth[q.id])].map((step, i) => ({ ...step, d: i + 1 }));
  const pt = plan.PT_PLAN || {};
  return {
    WOORIFIS_META: { submitted: '', keyline: '', ...plan.WOORIFIS_META, certs: list(plan.WOORIFIS_META?.certs) },
    WOORIFIS_SECTIONS: list(plan.WOORIFIS_SECTIONS),
    PROJECT_TOPICS: list(plan.PROJECT_TOPICS),
    ESSAY_QUESTIONS: list(plan.ESSAY_QUESTIONS),
    CS_QUESTIONS,
    PT_PLAN: { total: '', ...pt, slides: list(pt.slides), tips: list(pt.tips), after: list(pt.after) },
    csChain,
    counts: { ...plan.WOORIFIS_COUNTS, cs: CS_QUESTIONS.reduce((n, q) => n + csChain(q).length, 0) },
  };
}
const Depth = ({ d }) => <span className={'wf-depth wf-depth-' + d} title={DEPTH_NAMES[d]}>Depth {d}</span>;

function DepthPicker({ maxDepth, setMaxDepth }) {
  return <div className="wf-depth-picker" role="group" aria-label="볼 단계">
    <span>단계</span>
    {[1, 2, 3].map(d => <button key={d} aria-pressed={maxDepth === d} onClick={() => setMaxDepth(d)}>Depth {d}{d < 3 ? '까지' : ' 전체'}</button>)}
    <small>1 {DEPTH_NAMES[1]}, 2 {DEPTH_NAMES[2]}, 3 {DEPTH_NAMES[3]}</small>
  </div>;
}

function useOpen() {
  const [open, setOpen] = useState(new Set());
  const toggle = id => setOpen(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  return [open, toggle, () => setOpen(new Set())];
}

function Answer({ id, open, toggle, label = '답변 보기', children }) {
  const shown = open.has(id);
  return <>
    <button className="prep-answer-toggle" aria-expanded={shown} aria-controls={'wf-' + id} onClick={() => toggle(id)}>{shown ? '답변 숨기기' : label}</button>
    {shown && <div id={'wf-' + id} className="prep-answer">{children}</div>}
  </>;
}

const Tip = ({ text }) => text ? <p className="wf-tip">준비 메모: {text}</p> : null;

function ProjectSection({ data: { PROJECT_TOPICS }, recall, open, toggle, maxDepth }) {
  return <section aria-label="프로젝트와 경력 심층 질문">
    <p className="wf-lead">주제마다 첫 질문에 1분 안으로 답하고, 꼬리질문은 30초 안으로 답하는 연습을 하세요.</p>
    <nav className="wf-jump" aria-label="경력 주제">{PROJECT_TOPICS.map(t => <a key={t.id} href={'#wf-topic-' + t.id}>{t.title}</a>)}</nav>
    {PROJECT_TOPICS.map(t => <article className="wf-topic" id={'wf-topic-' + t.id} key={t.id}>
      <span className="prep-topic">{t.org}</span>
      <h2>{t.title}</h2>
      {!recall && <p className="prep-core">{t.cores.join(' → ')}</p>}
      <p className="wf-check">말하기 전 확인: {t.check}</p>
      <ol className="wf-chain">{t.questions.map((item, i) => item.d <= maxDepth && <li key={i} className={i === 0 ? 'wf-main' : ''}>
        <h3><span>{i === 0 ? '첫 질문' : '꼬리 ' + i}</span><Depth d={item.d} />{item.q}</h3>
        <Answer id={t.id + '-' + i} open={open} toggle={toggle}><p>{item.a}</p><Tip text={item.tip} /></Answer>
      </li>)}</ol>
    </article>)}
  </section>;
}

function EssaySection({ data: { ESSAY_QUESTIONS }, recall, open, toggle }) {
  const [category, setCategory] = useState('전체');
  const categories = ['전체', ...new Set(ESSAY_QUESTIONS.map(q => q.category))];
  const visible = ESSAY_QUESTIONS.filter(q => category === '전체' || q.category === category);
  return <section aria-label="자기소개, 지원동기, 직무 경험 질문">
    <div className="loyalty-tabs" role="group" aria-label="문항 종류">{categories.map(c => <button key={c} aria-pressed={c === category} onClick={() => setCategory(c)}>{c}</button>)}</div>
    {visible.map(q => <article className="prep-question" key={q.id}>
      <span className="prep-topic">{q.category}</span>
      <h2>{q.q}</h2>
      {!recall && <p className="prep-core">{q.cores.join(' → ')}</p>}
      <Answer id={q.id} open={open} toggle={toggle} label="답변과 꼬리질문 보기">
        <h3>말하기 예시</h3><p>{q.a}</p><Tip text={q.tip} />
        {q.followups.map((f, i) => <div className="prep-followup" key={i}><strong>꼬리질문 {i + 1}. {f.q}</strong><p>{f.a}</p><Tip text={f.tip} /></div>)}
      </Answer>
    </article>)}
  </section>;
}

function CsSection({ data: { CS_QUESTIONS, csChain }, recall, open, toggle, maxDepth }) {
  const [area, setArea] = useState('전체');
  const [query, setQuery] = useState('');
  const areas = ['전체', ...new Set(CS_QUESTIONS.map(q => q.area))];
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visible = CS_QUESTIONS.filter(q => (area === '전체' || q.area === area) && words.every(w => [...csChain(q).flatMap(x => [x.q, x.a]), ...q.cores].join(' ').toLowerCase().includes(w)));
  return <section aria-label="금융 IT CS 질문">
    <div className="loyalty-tabs" role="group" aria-label="CS 영역">{areas.map(a => <button key={a} aria-pressed={a === area} onClick={() => setArea(a)}>{a}<span className="wf-count">{a === '전체' ? CS_QUESTIONS.length : CS_QUESTIONS.filter(q => q.area === a).length}</span></button>)}</div>
    <label className="prep-search">질문, 핵심어 검색<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="예: 세마포어, 격리수준, 이중화" /></label>
    <p className="wf-status" role="status">{visible.length}개 질문</p>
    {!visible.length && <p>검색 결과가 없습니다. 다른 핵심어로 찾아보세요.</p>}
    {visible.map(q => <article className="prep-question" key={q.id}>
      <span className="prep-topic">{q.area}</span>
      <h2><Depth d={1} />{q.q}</h2>
      {!recall && <p className="prep-core">{q.cores.join(' → ')}</p>}
      <Answer id={q.id} open={open} toggle={toggle} label="Depth 1 답변 보기"><p>{q.a}</p></Answer>
      {csChain(q).slice(1).filter(x => x.d <= maxDepth).map(x => <div className="wf-depth-step" key={x.d}>
        <h3><Depth d={x.d} />{x.q}</h3>
        <Answer id={q.id + '-d' + x.d} open={open} toggle={toggle} label={'Depth ' + x.d + ' 답변 보기'}><p>{x.a}</p></Answer>
      </div>)}
    </article>)}
  </section>;
}

function PtSection({ data: { PT_PLAN }, open, toggle }) {
  return <section aria-label="자기소개 PT 5분 준비">
    <div className="loyalty-summary"><h2>전체 {PT_PLAN.total}, 슬라이드 {PT_PLAN.slides.length}장</h2>
      <div className="wf-timeline" aria-label="시간 배분">{PT_PLAN.slides.map(s => <span key={s.no} style={{ flexGrow: s.seconds }} title={s.title}>{s.no}<small>{s.seconds}초</small></span>)}</div>
      <ul className="wf-tips">{PT_PLAN.tips.map(t => <li key={t}>{t}</li>)}</ul>
    </div>
    {PT_PLAN.slides.map(s => <article className="prep-question wf-slide" key={s.no}>
      <span className="prep-topic">슬라이드 {s.no}, {s.time} ({s.seconds}초)</span>
      <h2>{s.title}</h2>
      <p className="wf-point">{s.point}</p>
      <Answer id={'slide-' + s.no} open={open} toggle={toggle} label="대본 보기"><h3>대본, 약 {s.script.replace(/\s/g, '').length}자</h3><p>{s.script}</p></Answer>
    </article>)}
    <h2 className="wf-subhead">PT 뒤에 나올 질문</h2>
    {PT_PLAN.after.map((q, i) => <article className="prep-question" key={i}>
      <span className="prep-topic">PT 꼬리질문 {i + 1}</span>
      <h2>{q.q}</h2>
      <Answer id={'pt-after-' + i} open={open} toggle={toggle}><p>{q.a}</p><Tip text={q.tip} /></Answer>
    </article>)}
  </section>;
}

export default function WooriFisPrepPage() {
  return <PrivateDocs keys={DOCS} optional={OPTIONAL} what="면접 준비 자료를">{docs => <Prep data={prepData(docs)} />}</PrivateDocs>;
}

function Prep({ data }) {
  const { WOORIFIS_META, WOORIFIS_SECTIONS, counts } = data;
  const [params, setParams] = useSearchParams();
  const section = WOORIFIS_SECTIONS.some(s => s.id === params.get('section')) ? params.get('section') : 'project';
  const [recall, setRecall] = useState(false);
  const [maxDepth, setMaxDepth] = useState(3);
  const [open, toggle, closeAll] = useOpen();
  const props = { data, recall, open, toggle, maxDepth };
  return <div className="company-prep woorifis-page">
    <header>
      <p className="prep-eyebrow">WOORI FIS, IT 개발/운영</p>
      <h1>우리FIS 면접 준비</h1>
      <p>{WOORIFIS_META.submitted}. 지원서의 경력, 자소서 소재, 자기소개 PT를 바탕으로 예상 질문과 말하기 예시를 모았어요.</p>
      <p className="prep-core">{WOORIFIS_META.keyline}</p>
      <p className="wf-certs">{WOORIFIS_META.certs.join(', ')}</p>
      <nav className="prep-links"><Link to={BASE + '/companies'}>기업 선택</Link><Link to={BASE + '/experience'}>경험 정리</Link></nav>
    </header>
    <nav className="wf-sections" aria-label="준비 영역">
      {WOORIFIS_SECTIONS.map((s, i) => <button key={s.id} aria-current={section === s.id ? 'page' : undefined} onClick={() => { setParams(s.id === 'project' ? {} : { section: s.id }, { replace: true }); closeAll(); }}>
        <span>{i + 1}</span>{s.label}<small>{counts[s.id]}</small>
      </button>)}
    </nav>
    <div className="prep-toolbar"><p>답을 먼저 소리 내어 말한 뒤 열어 보세요.</p><div>
      {section !== 'pt' && <button onClick={() => setRecall(!recall)}>{recall ? '핵심어 보이기' : '핵심어 가리고 복습'}</button>} <button onClick={closeAll}>답변 모두 숨기기</button>
    </div></div>
    {(section === 'project' || section === 'cs') && <DepthPicker maxDepth={maxDepth} setMaxDepth={setMaxDepth} />}
    {section === 'project' && <ProjectSection {...props} />}
    {section === 'essay' && <EssaySection {...props} />}
    {section === 'cs' && <CsSection {...props} />}
    {section === 'pt' && <PtSection {...props} />}
  </div>;
}

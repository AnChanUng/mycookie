import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import LineIcon from '../components/LineIcon';
import { BACKEND_TOPICS } from '../data/backendQuestions';
import { COOKIES, PREVIEW_ID, cookieTime, openCount } from '../data/cookieTree';
import { splashReady } from '../splash';
import { applySeo } from '../seo';
import './CookieTree.css';

const STORAGE = 'mycookie-tree-2027';

const questions = [PREVIEW_ID, ...COOKIES.map(c => c.id)].map(id => BACKEND_TOPICS.find(t => t.id === id));

function readOpened(): number[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE) || '[]');
    return COOKIES.map((_, i) => i + 1).filter(day => Array.isArray(saved) && saved.includes(day));
  } catch { return []; }
}

function Countdown({ day, onCount }: { day: number; onCount: (count: number) => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => {
      const time = Date.now();
      setNow(time);
      onCount(openCount(time));
    };
    const interval = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, [onCount]);
  const seconds = Math.max(0, Math.ceil((cookieTime(day) - now) / 1000));
  const days = Math.floor(seconds / 86400);
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
  return <div className="ct-clock">
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
    </svg>
    {day === 1 ? '첫' : '다음'} 쿠키까지 <b>{days > 0 && days + '일 '}{clock}</b>
  </div>;
}

function Question({ day }: { day: number }) {
  const topic = questions[day];
  const [main, follow] = topic.levels.map(l => l.questions[0]);
  return <>
    <span className="ct-label">{day ? '1월 ' + day + '일' : '맛보기'} / {topic.title}</span>
    <h2 id="ct-title">{main.q}</h2>
    {[main, follow].map((item, i) => <details key={item.q}>
      <summary>{i === 0 ? '답변 포인트' : '꼬리 질문'}<LineIcon name="chevron" size={18} /></summary>
      {i === 1 && <h3>{item.q}</h3>}
      <p>{item.answer.split('**').map((s, j) => j % 2 ? <strong key={j}>{s}</strong> : s)}</p>
    </details>)}
  </>;
}

type Panel = 'guide' | number;

function CookieDialog({ panel, count, close, show }: {
  panel: Panel; count: number; close: () => void; show: (panel: Panel) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const locked = typeof panel === 'number' && panel > count;
  return <dialog ref={ref} className="ct-dialog" aria-labelledby="ct-title" onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="ct-sheet">
      <button className="ct-close" aria-label="닫기" onClick={close}><LineIcon name="close" /></button>
      <div className="ct-stamp" aria-hidden="true">{panel === 'guide' ? '?' : panel || '★'}</div>
      {panel === 'guide' ? <>
        <h2 id="ct-title">쿠키 트리 참여 방법</h2>
        <p>1월 1일부터 7일까지 매일 오후 6시(한국 시간)에 그날의 숫자가 적힌 쿠키가 열려요.</p>
        <p>쿠키를 눌러 질문에 먼저 답해 보세요. 답변 포인트를 확인하고 꼬리 질문까지 연습할 수 있어요.</p>
        <p>지난 쿠키도 언제든 다시 열 수 있어요. 열어 본 기록은 이 브라우저에만 남아요.</p>
        <Link to="/backend-interview">백엔드 면접 총정리 보기 <LineIcon name="chevron" size={16} /></Link>
      </> : locked ? <>
        <h2 id="ct-title">아직 굽고 있어요</h2>
        <p>{panel}번 쿠키는 1월 {panel}일 오후 6시(한국 시간)에 열려요.</p>
        <button className="ct-primary" onClick={() => show(count)}>{count ? count + '번 쿠키 열기' : '맛보기 쿠키 열기'}</button>
      </> : <>
        <Question key={panel} day={panel} />
        {panel > 0 && panel < count && <button className="ct-next" onClick={() => show(panel + 1)}>
          다음 쿠키 열기 <LineIcon name="chevron" size={16} />
        </button>}
      </>}
    </div>
  </dialog>;
}

function Share() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 2500);
    return () => clearTimeout(timer);
  }, [message]);
  async function share() {
    const url = new URL('/cookie-tree', location.origin).href;
    if (navigator.share) {
      try { await navigator.share({ title: document.title, url }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); setMessage('링크를 복사했어요'); }
    catch { window.prompt('이 링크를 복사해 주세요.', url); }
  }
  return <>
    <button className="ct-share" onClick={share} aria-label="공유하기">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <circle cx="5" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/>
        <path d="m8 10.5 7-4m-7 7 7 4"/>
      </svg>
    </button>
    {message && <span role="status" className="ct-toast">{message}</span>}
  </>;
}

export default function CookieTreePage() {
  const [count, setCount] = useState(() => openCount(Date.now()));
  const [panel, setPanel] = useState<Panel | null>(null);
  const [opened, setOpened] = useState(readOpened);

  useEffect(() => {
    applySeo('/cookie-tree');
    splashReady();
  }, []);

  const viewed = typeof panel === 'number' && panel > 0 && panel <= count ? panel : 0;
  // 열리기 전부터 창을 띄워 둔 경우도 실제 질문을 보여 준 시점에 기록한다.
  if (viewed && !opened.includes(viewed)) setOpened([...opened, viewed]);
  useEffect(() => {
    if (!opened.length) return;
    try {
      const merged = [...new Set([...readOpened(), ...opened])];
      localStorage.setItem(STORAGE, JSON.stringify(merged));
    } catch { /* 이 탭에서만 표시 */ }
  }, [opened]);

  const complete = count === COOKIES.length;
  const remaining = COOKIES.findIndex((_, i) => !opened.includes(i + 1)) + 1;
  const target = complete ? remaining || 1 : count;
  const action = !target ? '맛보기 쿠키 열기' : complete && !remaining ? '첫 쿠키 다시 보기' : target + '번 쿠키 열기';
  return <div className="ct-page">
    <header className="ct-head">
      <Link to="/" className="ct-logo"><img src="/brand-cookie.svg" width="34" height="34" alt="" />마이쿠키</Link>
      <button className="ct-help" onClick={() => setPanel('guide')}>참여 방법</button>
      <Share />
    </header>
    <main className="ct-main">
      <section className="ct-intro">
        <div className="ct-date"><LineIcon name="gift" size={17} />2027. 1. 1 — 1. 7</div>
        <h1>신입 백엔드<br/>면접 <span>쿠키 트리</span></h1>
        <p>{complete ? <>일곱 개의 쿠키가 모두 열렸어요.<br/>원하는 쿠키를 골라 면접을 연습해 보세요.</> :
          <>새해 첫 일주일, 매일 오후 6시<br/>쿠키 속 면접 질문이 하나씩 열려요.</>}</p>
        <button className="ct-primary" onClick={() => setPanel(target)}>
          {action}
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
        </button>
        {complete ? <div className="ct-clock">열어 본 쿠키 <b>{opened.length} / 7</b></div> : <Countdown day={count + 1} onCount={setCount} />}
      </section>
      <div className="ct-tree" role="group" aria-label="날짜별 면접 쿠키">
        <img className="ct-art" src="/cookie/tree.webp" fetchPriority="high" alt="" />
        {COOKIES.map(({ id, x, y }, i) => {
          const day = i + 1;
          const seen = day <= count && opened.includes(day);
          const status = day > count ? '오후 6시 공개 예정' : seen ? '다시 보기' : '열기';
          return <button className={'ct-cookie' + (day === target && !seen ? ' ct-ready' : '')}
            key={id} style={{ left: x + '%', top: y + '%' }} aria-label={'1월 ' + day + '일 쿠키 ' + status}
            onClick={() => setPanel(day)}>
            {day}
            {seen && <span>✓</span>}
          </button>;
        })}
      </div>
    </main>
    <div className="ct-snow" aria-hidden="true" />
    {panel !== null && <CookieDialog panel={panel} count={count} close={() => setPanel(null)} show={setPanel} />}
  </div>;
}

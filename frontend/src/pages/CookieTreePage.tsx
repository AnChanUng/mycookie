import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import LineIcon from '../components/LineIcon';
import { BACKEND_TOPICS } from '../data/backendQuestions';
import { COOKIES, PREVIEW_ID, cookieDate, cookieTime, nextCookie, openCount } from '../data/cookieTree';
import { splashReady } from '../splash';
import { applySeo } from '../seo';
import './CookieTree.css';

const STORAGE = 'mycookie-tree-ornaments-2027';

const questions = [PREVIEW_ID, ...COOKIES.map(c => c.id)].map(id => BACKEND_TOPICS.find(t => t.id === id));

function readCollected() {
  try {
    const n = Number(localStorage.getItem(STORAGE));
    return Number.isInteger(n) && n >= 0 && n <= COOKIES.length ? n : 0;
  } catch { return 0; }
}

function Ornament({ day }: { day: number }) {
  const index = day - 1;
  const position = (index % 4) * 100 / 3 + '% ' + (index < 4 ? '0%' : '100%');
  return <span className="ct-ornament" aria-hidden="true" style={{ backgroundPosition: position }} />;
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
    {day === 1 ? '첫' : day === 6 ? '새해' : '다음'} 쿠키까지 <b>{days > 0 && days + '일 '}{clock}</b>
  </div>;
}

function Question({ day, collect }: { day: number; collect: () => void }) {
  const topic = questions[day];
  const [main, follow] = topic.levels.map(l => l.questions[0]);
  return <>
    <span className="ct-label">{day === 7 ? '새해 특별 질문' : day ? cookieDate(day) : '맛보기'} / {topic.title}</span>
    <h2 id="ct-title">{main.q}</h2>
    {[main, follow].map((item, i) => <details key={item.q} onToggle={event => { if (event.currentTarget.open) collect(); }}>
      <summary>{i === 0 ? '답변 포인트' : '꼬리 질문'}<LineIcon name="chevron" size={18} /></summary>
      {i === 1 && <h3>{item.q}</h3>}
      <p>{item.answer.split('**').map((s, j) => j % 2 ? <strong key={j}>{s}</strong> : s)}</p>
    </details>)}
  </>;
}

type Panel = 'guide' | number;

function CookieDialog({ panel, count, collected, collect, close, show }: {
  panel: Panel; count: number; collected: number; collect: () => void; close: () => void; show: (panel: Panel) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tasted, setTasted] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const next = nextCookie(count, collected);
  const earned = typeof panel === 'number' && panel > 0 && panel <= collected;
  const waiting = typeof panel === 'number' && panel > count;
  return <dialog ref={ref} className="ct-dialog" aria-labelledby="ct-title" onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="ct-sheet">
      <button className="ct-close" aria-label="닫기" onClick={close}><LineIcon name="close" /></button>
      {earned || (panel === 0 && tasted) ? <div className="ct-reward" key={panel}><Ornament day={panel || 8} /></div> :
        <div className="ct-stamp" aria-hidden="true">{panel === 'guide' ? '?' : panel || '★'}</div>}
      {panel === 'guide' ? <>
        <h2 id="ct-title">쿠키 트리 참여 방법</h2>
        <p>12월 27일 밤 10시에 첫 쿠키가 열려요. 28일부터 31일까지는 매일 오후 6시, 1월 1일 자정에는 마지막 쿠키와 특별 질문이 함께 열려요. 모두 한국 시간 기준이에요.</p>
        <p>맨 아래 1번부터 차례로 답해 보세요. 답변 포인트나 꼬리 질문을 펼치면 쿠키가 새로운 장식으로 바뀌어요.</p>
        <p>일곱 개를 모으면 꼭대기 별이 금빛으로 빛나요. 모은 쿠키는 이 브라우저에 저장되며 언제든 다시 열 수 있어요.</p>
        <Link to="/backend-interview">백엔드 면접 총정리 보기 <LineIcon name="chevron" size={16} /></Link>
      </> : waiting || panel > collected + 1 ? <>
        <h2 id="ct-title">{waiting ? '아직 굽고 있어요' : next + '번 쿠키부터 열어 주세요'}</h2>
        <p>{waiting ? panel + '번 쿠키는 ' + cookieDate(panel, true) + '(한국 시간)에 열려요.' :
          '아래에서부터 쿠키를 하나씩 완성하면 꼭대기 별이 금빛으로 차올라요.'}</p>
        <button className="ct-primary" onClick={() => show(next)}>{next ? next + '번 쿠키 열기' : '맛보기 쿠키 열기'}</button>
      </> : <>
        <Question key={panel} day={panel} collect={panel === 0 ? () => setTasted(true) : collect} />
        {panel === 0 && <p className="ct-notice" role="status">{tasted
          ? '맛보기 별 쿠키예요. 12월 27일 밤 10시부터 트리에 장식을 달 수 있어요.'
          : '답변 포인트를 펼치면 맛보기 쿠키가 변해요.'}</p>}
        {panel > 0 && <p className="ct-notice" role="status">{earned ?
          (panel === COOKIES.length ? '일곱 쿠키를 모두 모아 별을 완성했어요!' : COOKIES[panel - 1].ornament + ' 쿠키를 트리에 달았어요!') :
          '답변 포인트나 꼬리 질문을 펼쳐 쿠키를 꾸며 보세요.'}</p>}
        {earned && panel < count && <button className="ct-next" onClick={() => show(panel + 1)}>
          다음 쿠키 열기 <LineIcon name="chevron" size={16} />
        </button>}
        {earned && panel === count && <button className="ct-next" onClick={close}>
          {panel === COOKIES.length ? '완성한 트리 보기' : '트리로 돌아가기'} <LineIcon name="chevron" size={16} />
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
  const [saved, setSaved] = useState(readCollected);
  // 질문 창을 닫고 트리가 보일 때 새 쿠키를 달고 별을 채운다.
  const [displayed, setDisplayed] = useState(saved);
  const collected = Math.min(displayed, count);
  function closePanel() {
    setPanel(null);
    setDisplayed(saved);
  }

  useEffect(() => {
    applySeo('/cookie-tree');
    splashReady();
  }, []);

  function collect() {
    if (typeof panel !== 'number' || panel !== saved + 1 || panel > count) return;
    setSaved(panel);
    try { localStorage.setItem(STORAGE, String(Math.max(readCollected(), panel))); }
    catch { /* 이 탭에서만 표시 */ }
  }

  const complete = collected === COOKIES.length;
  const target = nextCookie(count, collected);
  const action = !target ? '맛보기 쿠키 열기' : target + '번 쿠키 ' + (target <= collected ? '다시 보기' : '열기');
  return <div className="ct-page">
    <header className="ct-head">
      <Link to="/" className="ct-logo"><img src="/brand-cookie.svg" width="34" height="34" alt="" />마이쿠키</Link>
      <button className="ct-help" onClick={() => setPanel('guide')}>참여 방법</button>
      <Share />
    </header>
    <main className="ct-main">
      <section className="ct-intro">
        <div className="ct-date"><LineIcon name="gift" size={17} />2026. 12. 27 — 2027. 1. 1</div>
        <h1>신입 백엔드<br/>면접 <span>쿠키 트리</span></h1>
        <p>{complete ? <>일곱 개의 쿠키로 별을 완성했어요!<br/>새해 첫 면접도 응원할게요.</> :
          <>면접 질문 일곱 개가 트리에 걸렸어요.<br/>아래부터 쿠키를 모아 별을 채워 보세요.</>}</p>
        <button className="ct-primary" onClick={() => setPanel(target)}>
          {action}
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
        </button>
        {count < COOKIES.length && <Countdown day={count + 1} onCount={setCount} />}
      </section>
      <div className={'ct-tree' + (complete ? ' ct-finished' : '')} role="group" aria-label="날짜별 면접 쿠키">
        <img className="ct-art" src="/cookie/tree.webp" fetchPriority="high" alt="" />
        <div className="ct-star" role="progressbar" aria-label="모은 쿠키" aria-valuenow={collected}
          aria-valuemin={0} aria-valuemax={COOKIES.length}>
          <div className="ct-silver" style={{ height: (1 - collected / COOKIES.length) * 100 + '%' }} />
        </div>
        <div className="ct-meter" aria-hidden="true">★ <b>{collected}</b> / {COOKIES.length}</div>
        {COOKIES.map(({ id, x, y }, i) => {
          const day = i + 1;
          const seen = day <= collected;
          const status = day > count ? cookieDate(day, true) + ' 공개 예정' : seen ? COOKIES[i].ornament + ' 다시 보기' : day === target ? '열기' : '이전 쿠키 완성 후 열기';
          return <button className={'ct-cookie' + (seen ? ' ct-earned' : day === target ? ' ct-ready' : '')}
            key={id} style={{ left: x + '%', top: y + '%' }} title={day + '번 쿠키 ' + status}
            aria-label={day + '번 쿠키 ' + status}
            onClick={() => setPanel(day)}>
            {seen ? <Ornament day={day} /> : day}
          </button>;
        })}
      </div>
    </main>
    <div className="ct-snow" aria-hidden="true" />
    {panel !== null && <CookieDialog panel={panel} count={count} collected={Math.min(saved, count)} collect={collect} close={closePanel} show={setPanel} />}
  </div>;
}

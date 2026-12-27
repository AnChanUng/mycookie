import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import TreeExtras from './TreeExtras';
import api from '../api';
import { account, onAccountChange } from '../sync';
import { membershipHeaders } from '../membership';
import LineIcon from '../components/LineIcon';
import { BACKEND_TOPICS } from '../data/backendQuestions';
import { COOKIES, PREVIEW_ID, TREE_START, TREE_NOTICE_END, nextCookie, openCount } from '../data/cookieTree';
import { splashReady } from '../splash';
import { applySeo } from '../seo';
import './CookieTree.css';

const STORAGE = 'mycookie-tree-ornaments-2027';

const questions = [PREVIEW_ID, ...COOKIES.map(c => c.id)].map(id => BACKEND_TOPICS.find(t => t.id === id));

type Progress = { id: string; completed: number };
const snapshot = () => account()?.token || '';

function readProgress(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    if (typeof p?.id === 'string' && Number.isInteger(p.completed) && p.completed >= 1 && p.completed <= COOKIES.length) return p;
  } catch { /* 브라우저 저장소를 사용할 수 없으면 이 탭에서만 진행한다. */ }
  return { id: '', completed: 0 };
}

function TreeReward({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{ earned: number; balance: number } | null>(null);
  async function claim() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/points/cookie-tree/reward', { id }, { headers: membershipHeaders(), timeout: 15000 });
      setReceipt(data);
    } catch (e) {
      setError(e.response?.data?.error || '포인트를 확인하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }
  if (receipt) return <>
    <div role="status" className="ct-balance">{receipt.earned ? '700P를 받았어요!' : '이미 받은 보상이에요.'} 현재 {receipt.balance.toLocaleString()}P</div>
    <Link to="/shop" className="ct-primary">포인트 상점 가기 <LineIcon name="chevron" size={19} /></Link>
  </>;
  return <>
    <button className="ct-primary" disabled={busy} onClick={claim}>{busy ? '지급 확인 중' : '상점 포인트 700P 받기'}</button>
    {error && <div className="ct-balance" role="alert">{error}</div>}
  </>;
}

function Ornament({ day }: { day: number }) {
  const index = day - 1;
  const position = (index % 4) * 100 / 3 + '% ' + (index < 4 ? '0%' : '100%');
  return <span className="ct-ornament" aria-hidden="true" style={{ backgroundPosition: position }} />;
}

function Question({ day, collect }: { day: number; collect: () => void }) {
  const topic = questions[day];
  const [main, follow] = topic.levels.map(l => l.questions[0]);
  return <>
    <span className="ct-label">{day === 7 ? '새해 특별 질문' : day ? day + '번 쿠키' : '맛보기'} / {topic.title}</span>
    <h2 id="ct-title">{main.q}</h2>
    {[main, follow].map((item, i) => <details key={item.q} onToggle={event => { if (event.currentTarget.open) collect(); }}>
      <summary>{i === 0 ? '답변 포인트' : '꼬리 질문'}<LineIcon name="chevron" size={18} /></summary>
      {i === 1 && <h3>{item.q}</h3>}
      <p>{item.answer.split('**').map((s, j) => j % 2 ? <strong key={j}>{s}</strong> : s)}</p>
    </details>)}
  </>;
}

type Panel = 'guide' | number;

function CookieDialog({ panel, count, collected, collect, progressMessage, close, show }: {
  panel: Panel; progressMessage: string; count: number; collected: number; collect: () => void; close: () => void; show: (panel: Panel) => void;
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
        <p>12월 28일부터 1월 3일까지 하루에 일곱 문제를 모두 풀 수 있어요.</p>
        <p>맨 아래 1번부터 차례로 답해 보세요. 답변 포인트나 꼬리 질문을 펼치면 쿠키가 새로운 장식으로 바뀌어요.</p>
        <p>일곱 개를 모으면 꼭대기 별이 금빛으로 빛나요. 트리를 완성한 브라우저에서 로그인하면 상점에서 쓸 수 있는 700P를 받을 수 있어요. 계정과 트리마다 한 번씩만 지급돼요.</p>
        <Link to="/backend-interview">백엔드 면접 총정리 보기 <LineIcon name="chevron" size={16} /></Link>
      </> : waiting || panel > collected + 1 ? <>
        <h2 id="ct-title">{waiting ? '아직 굽고 있어요' : next + '번 쿠키부터 열어 주세요'}</h2>
        <p>{waiting ? '12월 28일에 일곱 쿠키가 함께 열려요.' :
          '아래에서부터 쿠키를 하나씩 완성하면 꼭대기 별이 금빛으로 차올라요.'}</p>
        <button className="ct-primary" onClick={() => show(next)}>{next ? next + '번 쿠키 열기' : '맛보기 쿠키 열기'}</button>
      </> : <>
        <Question key={panel} day={panel} collect={panel === 0 ? () => setTasted(true) : collect} />
        {panel === 0 && <p className="ct-notice" role="status">{tasted
          ? '맛보기 별 쿠키예요. 12월 28일부터 트리에 장식을 달 수 있어요.'
          : '답변 포인트를 펼치면 맛보기 쿠키가 변해요.'}</p>}
        {panel > 0 && <p className="ct-notice" role="status">{earned ?
          (panel === COOKIES.length ? '일곱 쿠키를 모두 모아 별을 완성했어요!' : COOKIES[panel - 1].ornament + ' 쿠키를 트리에 달았어요!') :
          progressMessage || '답변 포인트나 꼬리 질문을 펼쳐 쿠키를 꾸며 보세요.'}</p>}
        {!earned && panel > 0 && progressMessage && <button className="ct-next" onClick={collect}>다시 저장하기</button>}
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
    <button className="ct-share" onClick={share} aria-label="친구에게 공유하기" title="친구에게 공유하기">
      <span>친구에게 공유</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <circle cx="5" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/>
        <path d="m8 10.5 7-4m-7 7 7 4"/>
      </svg>
    </button>
    {message && <span role="status" className="ct-toast">{message}</span>}
  </>;
}

const wishBranches = [
  [74, 29], [24, 29], [80, 50], [13, 49], [84, 71], [13, 71],
];

function HangingWishes({ wishes }: { wishes: string[] }) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  if (!wishes.length) return null;

  const pageCount = Math.ceil(wishes.length / wishBranches.length);
  const visiblePage = Math.min(page, pageCount - 1);
  const offset = visiblePage * wishBranches.length;

  return <div className="ct-hanging-wishes" role="group" aria-label="트리에 걸린 소원">
    {wishes.slice(offset, offset + wishBranches.length).map((wish, index) => {
      const [left, top] = wishBranches[index];
      return <button type="button" className="ct-wish-tag" key={offset + index}
        style={{ left: left + '%', top: top + '%' }}
        aria-label={'소원 읽기: ' + wish}
        onClick={() => { setSelected(wish); dialog.current?.showModal(); }}>
        <span aria-hidden="true">✦</span>
        <span className="ct-wish-tag-text">{wish}</span>
      </button>;
    })}
    {pageCount > 1 && <nav className="ct-wish-pages" aria-label="트리 소원 페이지">
      <button type="button" aria-label="이전 소원" disabled={visiblePage === 0}
        onClick={() => setPage(visiblePage - 1)}>‹</button>
      <span aria-live="polite">{visiblePage + 1} / {pageCount}</span>
      <button type="button" aria-label="다음 소원" disabled={visiblePage + 1 === pageCount}
        onClick={() => setPage(visiblePage + 1)}>›</button>
    </nav>}
    <dialog className="ct-dialog" ref={dialog} aria-labelledby="ct-wish-reading-title"
      onClick={event => { if (event.target === dialog.current) dialog.current?.close(); }}>
      <div className="ct-sheet">
        <button className="ct-close" aria-label="닫기" onClick={() => dialog.current?.close()}><LineIcon name="close" /></button>
        <div className="ct-stamp" aria-hidden="true">✦</div>
        <h2 id="ct-wish-reading-title">트리에 걸린 소원</h2>
        <p className="ct-wish-reading">{selected}</p>
      </div>
    </dialog>
  </div>;
}

export default function CookieTreePage() {
  const [wishes, setWishes] = useState<string[]>([]);
  const [wishView, setWishView] = useState(0);
  const updateWishes = useCallback((recent: string[], showLatest?: boolean) => {
    setWishes(recent);
    if (showLatest) setWishView(view => view + 1);
  }, []);
  const [time, setTime] = useState(Date.now);
  const count = openCount(time);
  const ended = time >= TREE_NOTICE_END;
  useEffect(() => {
    if (ended) return;
    const update = () => setTime(Date.now());
    const timer = window.setTimeout(update, Math.max(0, (count ? TREE_NOTICE_END : TREE_START) - Date.now()));
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [count, ended]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const token = useSyncExternalStore(onAccountChange, snapshot, () => '');
  const [progress, setProgress] = useState(readProgress);
  const [progressMessage, setProgressMessage] = useState('');
  const saving = useRef(false);
  const saved = progress.completed;
  // 질문 창을 닫고 트리가 보일 때 새 쿠키를 달고 별을 채운다.
  const [beforeOpen, setBeforeOpen] = useState(saved);
  const collected = Math.min(panel === null ? saved : beforeOpen, count);
  function openPanel(next: Panel) {
    setBeforeOpen(saved);
    setProgressMessage('');
    setPanel(next);
  }

  useEffect(() => {
    applySeo('/cookie-tree');
    splashReady();
  }, []);

  async function collect() {
    if (saving.current || typeof panel !== 'number' || panel !== saved + 1 || panel > count) return;
    saving.current = true;
    setProgressMessage('');
    try {
      const { data } = await api.post<Progress>('/points/cookie-tree/step',
        { id: progress.id || null, day: panel }, { timeout: 15000 });
      setProgress(data);
      try { localStorage.setItem(STORAGE, JSON.stringify(data)); } catch { /* 이 탭에서만 표시 */ }
    } catch (e) {
      setProgressMessage(e.response?.data?.error || '쿠키를 저장하지 못했어요. 연결을 확인해 주세요.');
    } finally {
      saving.current = false;
    }
  }

  const complete = collected === COOKIES.length;
  const target = nextCookie(count, collected);
  const action = !target ? '맛보기 쿠키 열기' : target + '번 쿠키 ' + (target <= collected ? '다시 보기' : '열기');
  return <div className="ct-page">
    <header className="ct-head">
      <Link to="/" className="ct-logo"><img src="/brand-cookie.svg" width="34" height="34" alt="" />마이쿠키</Link>
      <button className="ct-help" onClick={() => openPanel('guide')}>참여 방법</button>
      <Share />
    </header>
    <main className="ct-main">
      <section className="ct-intro">
        <div className="ct-date"><LineIcon name="gift" size={17} />12.28 – 1.3</div>
        <h1>신입 백엔드 면접<br/><span>쿠키 트리</span></h1>
        <p>{ended ? <>기획전이 끝났어요.<br/>면접 질문은 계속 열어 볼 수 있어요.</> : complete ? <>일곱 개의 쿠키로 별을 완성했어요!<br/>{token ? '새해 첫 면접도 응원할게요.' : '로그인한 뒤 이 창에서 700P를 받으세요.'}</> :
          <>12월 28일부터 일곱 문제를 한 번에!<br/>별을 완성하면 상점 포인트 <strong>700P</strong>를 드려요.</>}</p>
        {complete && !ended ? token ? <TreeReward id={progress.id} key={token} /> :
          <Link to="/account#settings" target="_blank" rel="noopener" className="ct-primary">로그인하고 700P 받기</Link>
          : <button className="ct-primary" onClick={() => openPanel(target)}>
          {action}
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
        </button>}
        <TreeExtras onWishes={updateWishes} />
      </section>
      <div className={'ct-tree' + (complete ? ' ct-finished' : '')} role="group" aria-label="날짜별 면접 쿠키">
        <img className="ct-art" src="/cookie/tree.webp" fetchPriority="high" alt="" />
        <HangingWishes key={wishView} wishes={wishes} />
        <div className="ct-star" role="progressbar" aria-label="모은 쿠키" aria-valuenow={collected}
          aria-valuemin={0} aria-valuemax={COOKIES.length}>
          <div className="ct-silver" style={{ height: (1 - collected / COOKIES.length) * 100 + '%' }} />
        </div>
        <div className="ct-meter" aria-hidden="true">★ <b>{collected}</b> / {COOKIES.length}</div>
        {COOKIES.map(({ id, x, y }, i) => {
          const day = i + 1;
          const seen = day <= collected;
          const status = day > count ? '12월 28일 공개 예정' : seen ? COOKIES[i].ornament + ' 다시 보기' : day === target ? '열기' : '이전 쿠키 완성 후 열기';
          return <button className={'ct-cookie' + (seen ? ' ct-earned' : day === target ? ' ct-ready' : '')}
            key={id} style={{ left: x + '%', top: y + '%' }} title={day + '번 쿠키 ' + status}
            aria-label={day + '번 쿠키 ' + status}
            onClick={() => openPanel(day)}>
            {seen ? <Ornament day={day} /> : day}
          </button>;
        })}
      </div>
    </main>
    <div className="ct-snow" aria-hidden="true" />
    {panel !== null && <CookieDialog panel={panel} count={count} collected={Math.min(saved, count)} collect={collect} progressMessage={progressMessage} close={() => setPanel(null)} show={openPanel} />}
  </div>;
}

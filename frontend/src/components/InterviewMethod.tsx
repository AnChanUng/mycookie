import { createContext, Fragment, useContext, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode, RefObject } from 'react';
import { Link } from 'react-router-dom';
import { loadPrivate } from '../hooks/usePrivateDoc';
import { privatePath } from '../privatePath';

// 면접준비 방법(소유자 전용). 글과 도식에 들어갈 내용은 서버 문서(interview-method)로만 받는다.
// 이 파일에는 보여 주는 틀만 둔다. 영상은 이 기기에서 고른 파일을 바로 재생하고 서버로 보내지 않는다
export const METHOD_DOC = 'interview-method';

// 서버 문서의 모양. 올린 파일이라 값이 비거나 모양이 다를 수 있어, 목록 칸은 unknown으로 두고 아래 list와 objects로 걸러 읽는다
interface MethodItem { tag?: string; title?: string; text?: string; label?: string; note?: string; strong?: boolean; value?: number; points?: unknown; t?: number }
interface MethodSide { title?: string; points?: unknown }
interface MethodBlock {
  type?: string; title?: string; text?: string; items?: unknown; head?: unknown; rows?: unknown; rowHead?: boolean; lines?: unknown;
  bad?: MethodSide; good?: MethodSide;
}
interface MethodSection { id?: string; title?: string; summary?: string; at?: number; blocks?: unknown }
export interface MethodDoc { title?: string; intro?: string; chapters?: unknown; sections?: unknown }

// 고른 영상은 이 브라우저 전용 저장 공간(OPFS)에만 복사해 두고 다음에 들어오면 바로 연다. 서버로는 보내지 않는다
const VIDEO_FILE = 'interview-method-video';
const videoDir = async () => (navigator.storage?.getDirectory ? navigator.storage.getDirectory() : null);
async function loadSavedVideo() {
  try {
    const dir = await videoDir();
    return dir ? await (await dir.getFileHandle(VIDEO_FILE)).getFile() : null;
  } catch { return null; }
}
async function saveVideo(file: File) {
  const dir = await videoDir();
  if (!dir) return false;
  const handle = await dir.getFileHandle(VIDEO_FILE, { create: true });
  if (typeof handle.createWritable !== 'function') { await dir.removeEntry(VIDEO_FILE).catch(() => {}); return false; }
  const out = await handle.createWritable();
  try { await out.write(file); await out.close(); } catch (e) { await out.abort?.().catch(() => {}); await dir.removeEntry(VIDEO_FILE).catch(() => {}); throw e; }
  // 저장 공간이 모자랄 때 브라우저가 먼저 지우지 않게 부탁한다
  navigator.storage.persist?.().catch(() => {});
  return true;
}
async function forgetVideo() {
  try { await (await videoDir())?.removeEntry(VIDEO_FILE); } catch { /* 없으면 그대로 */ }
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
// 객체 항목만 남긴다. 올린 자료에 null 같은 값이 섞여도 화면이 멈추지 않게 한다
const objects = (value: unknown) => list(value).filter(v => v && typeof v === 'object' && !Array.isArray(v)) as MethodItem[];
const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** **굵게** 표시만 살린 글. 나머지는 그대로 글자로 보여 준다 */
export function Rich({ value }: { value?: unknown }) {
  const parts = text(value).split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : <Fragment key={i}>{p}</Fragment>))}</>;
}

const clock = (seconds: number) => {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${m}:${String(s % 60).padStart(2, '0')}`;
};

function Flow({ block }: { block: MethodBlock }) {
  return <ol className="im-flow">
    {objects(block.items).map((item, i) => <li key={i}>
      <span className="im-flow-step">{text(item.tag) || i + 1}</span>
      <b><Rich value={item.title} /></b>
      {item.text && <p><Rich value={item.text} /></p>}
    </li>)}
  </ol>;
}

function Cards({ block }: { block: MethodBlock }) {
  return <div className="im-cards">
    {objects(block.items).map((item, i) => <div className={`im-card${item.strong ? ' im-card--strong' : ''}`} key={i}>
      <b><Rich value={item.title} /></b>
      {item.text && <p><Rich value={item.text} /></p>}
      {list(item.points).length > 0 && <ul>{list(item.points).map((p, j) => <li key={j}><Rich value={p} /></li>)}</ul>}
    </div>)}
  </div>;
}

function Table({ block }: { block: MethodBlock }) {
  return <div className="im-table-wrap">
    <table className="im-table">
      {list(block.head).length > 0 && <thead><tr>{list(block.head).map((h, i) => <th key={i} scope="col"><Rich value={h} /></th>)}</tr></thead>}
      <tbody>{list(block.rows).map((row, i) => <tr key={i}>{list(row).map((cell, j) => (j === 0 && block.rowHead
        ? <th key={j} scope="row"><Rich value={cell} /></th> : <td key={j}><Rich value={cell} /></td>))}</tr>)}</tbody>
    </table>
  </div>;
}

function Bars({ block }: { block: MethodBlock }) {
  return <ul className="im-bars">
    {objects(block.items).map((item, i) => {
      const value = Math.min(100, Math.max(0, Number(item.value) || 0));
      return <li key={i}>
        <span className="im-bar-label"><Rich value={item.label} /></span>
        <span className="im-bar-track" aria-hidden="true"><span className="im-bar-fill" style={{ width: `${value}%` }} /></span>
        <span className="im-bar-value">{value}%</span>
        {item.note && <small><Rich value={item.note} /></small>}
      </li>;
    })}
  </ul>;
}

function Compare({ block }: { block: MethodBlock }) {
  return <div className="im-compare">
    {(['bad', 'good'] as const).map(side => block[side] && <div key={side} className={`im-compare-side im-compare-side--${side}`}>
      <b><Rich value={block[side].title} /></b>
      <ul>{list(block[side].points).map((p, i) => <li key={i}><Rich value={p} /></li>)}</ul>
    </div>)}
  </div>;
}

function Template({ block }: { block: MethodBlock }) {
  return <figure className="im-template">
    {block.title && <figcaption><Rich value={block.title} /></figcaption>}
    <dl>{list(block.lines).map((line, i) => <div key={i}>
      <dt>{text((line as unknown[] | null)?.[0])}</dt>
      <dd><Rich value={(line as unknown[] | null)?.[1]} /></dd>
    </div>)}</dl>
  </figure>;
}

// 체크 표시는 이 기기에만 남긴다(몇 번째 칸인지만 적고 글은 적지 않는다)
const CHECKS = 'interview-method-checks-v1';
function Checklist({ block, id }: { block: MethodBlock; id: string }) {
  const [checked, setChecked] = useState<number[]>(() => {
    try { return JSON.parse(localStorage.getItem(CHECKS) || '{}')[id] || []; } catch { return []; }
  });
  const toggle = (i: number) => {
    const next = checked.includes(i) ? checked.filter(v => v !== i) : [...checked, i];
    setChecked(next);
    try {
      const all = JSON.parse(localStorage.getItem(CHECKS) || '{}');
      localStorage.setItem(CHECKS, JSON.stringify({ ...all, [id]: next }));
    } catch { /* 저장소를 못 쓰면 이번 화면에서만 표시한다 */ }
  };
  return <ul className="im-checklist">
    {list(block.items).map((item, i) => <li key={i}>
      <label><input type="checkbox" checked={checked.includes(i)} onChange={() => toggle(i)} /> <span><Rich value={item} /></span></label>
    </li>)}
  </ul>;
}

// 슬라이드 그림은 문서와 따로, 한 장씩 소유자 전용 문서(interview-method-slide-001 …)로 받는다
const SlideContext = createContext<{ token?: string; watch?: (seconds: number) => void }>({});
const slideKey = (n: unknown) => `interview-method-slide-${String(Math.max(0, Math.floor(Number(n) || 0))).padStart(3, '0')}`;

function Slide({ n }: { n: unknown }) {
  const { token, watch } = useContext(SlideContext);
  const box = useRef(null);
  const [slide, setSlide] = useState<{ img: string; at?: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = box.current;
    let alive = true;
    const load = () => loadPrivate(slideKey(n), token).then(r => {
      if (!alive) return;
      const img = text(r?.data?.img);
      if (r?.status === 'ready' && img.startsWith('data:image/')) setSlide({ img, at: r.data.at });
      else setFailed(true);
    });
    // 화면에 가까워질 때 받는다
    if (!el || typeof IntersectionObserver === 'undefined') { load(); return () => { alive = false; }; }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); load(); }
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => { alive = false; io.disconnect(); };
  }, [n, token]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  return <figure className="im-slide" ref={box}>
    {slide
      ? <button type="button" className="im-slide-img" onClick={() => setOpen(true)} aria-label="슬라이드 크게 보기"><img src={slide.img} alt="" loading="lazy" /></button>
      : <div className="im-slide-empty">{failed ? '슬라이드를 불러오지 못했어요' : ''}</div>}
    {slide && watch && Number.isFinite(Number(slide.at)) && <figcaption><button type="button" className="im-watch" onClick={() => watch(slide.at)}>영상 {clock(slide.at)}</button></figcaption>}
    {open && slide && <div className="im-slide-full" role="dialog" aria-modal="true" aria-label="슬라이드" onClick={() => setOpen(false)}>
      <img src={slide.img} alt="" />
    </div>}
  </figure>;
}

function Slides({ block }: { block: MethodBlock }) {
  return <div className="im-slides">{list(block.items).map((n, i) => <Slide key={`${n}-${i}`} n={n} />)}</div>;
}

function Block({ block, id }: { block: MethodBlock | null; id: string }) {
  if (!block || typeof block !== 'object') return null;
  const title = block.title && block.type !== 'template' ? <h4><Rich value={block.title} /></h4> : null;
  const body = ({
    slides: () => <Slides block={block} />,
    flow: () => <Flow block={block} />,
    cards: () => <Cards block={block} />,
    table: () => <Table block={block} />,
    bars: () => <Bars block={block} />,
    compare: () => <Compare block={block} />,
    template: () => <Template block={block} />,
    checklist: () => <Checklist block={block} id={id} />,
    quote: () => <blockquote className="im-quote"><Rich value={block.text} /></blockquote>,
    text: () => <p className="im-text"><Rich value={block.text} /></p>,
    note: () => <p className="im-note"><Rich value={block.text} /></p>,
  } as Record<string, () => ReactNode>)[block.type];
  if (!body) return null;
  return <div className="im-block">{title}{body()}</div>;
}

/** 이 기기의 영상 파일을 골라 재생한다. 파일은 브라우저 안에서만 열고 어디로도 보내지 않는다 */
type VideoProps = { videoRef: RefObject<HTMLVideoElement | null>; src: string; setSrc: (url: string) => void };
type SavedProps = { saved?: string; setSaved?: (saved: string) => void };
function LocalVideo({ chapters, videoRef, src, setSrc, saved, setSaved }: VideoProps & SavedProps & { chapters?: unknown }) {
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // 주소는 한 번만 만든다. 앞서 고른 영상의 주소는 아래 InterviewMethod의 정리 effect가 놓아 준다
    setSrc(URL.createObjectURL(file));
    setSaved('saving');
    try { setSaved(await saveVideo(file) ? 'saved' : 'temp'); } catch { setSaved('temp'); }
  };
  const forget = async () => {
    await forgetVideo();
    setSrc('');
    setSaved('');
  };
  const jump = (t: unknown) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Number(t) || 0;
    v.play?.().catch(() => {});
  };
  return <section className="im-video" aria-label="강의 영상">
    <div className="im-video-head">
      <h3>강의 영상</h3>
      <div className="im-video-acts">
        {saved === 'saved' && <button type="button" className="im-forget" onClick={forget}>저장한 영상 지우기</button>}
        <label className="im-file">{src ? '다른 영상 열기' : '영상 파일 열기'}<input type="file" accept="video/*" onChange={pick} /></label>
      </div>
    </div>
    {src
      ? <video ref={videoRef} src={src} controls preload="metadata" />
      : <p className="im-note">이 기기에 있는 영상 파일을 한 번 골라 주세요. 다음부터는 이 브라우저에 기억해 두고 바로 재생해요. 영상은 서버에 올라가지 않아요.</p>}
    {saved === 'saving' && <p className="im-note" role="status">다음에 바로 볼 수 있게 이 브라우저에 저장하는 중…</p>}
    {saved === 'temp' && <p className="im-note" role="status">이 브라우저에는 저장하지 못해서 이번에만 재생해요.</p>}
    {objects(chapters).length > 0 && <ol className="im-chapters">
      {objects(chapters).map((c, i) => <li key={i}>
        <button type="button" disabled={!src} onClick={() => jump(c.t)}><span>{clock(c.t)}</span> {text(c.label)}</button>
      </li>)}
    </ol>}
  </section>;
}

export default function InterviewMethod({ token }: { token: string }) {
  const [state, setState] = useState<{ status: string; data?: MethodDoc | null; error?: string }>({ status: 'loading' });
  const [src, setSrc] = useState('');
  const [saved, setSaved] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  // 저장해 둔 영상을 읽는 동안 사용자가 영상을 새로 고르거나 지웠으면, 늦게 읽힌 저장본으로 덮지 않는다
  const picked = useRef(false);
  const choose = (url: string) => { picked.current = true; setSrc(url); };
  useEffect(() => {
    let alive = true;
    loadPrivate(METHOD_DOC, token).then(result => { if (alive) setState(result); });
    return () => { alive = false; };
  }, [token]);
  // 전에 고른 영상이 이 브라우저에 있으면 바로 연다
  useEffect(() => {
    let alive = true;
    loadSavedVideo().then(file => {
      if (!alive || !file || picked.current) return;
      // 주소는 상태 갱신 함수 밖에서 한 번만 만든다(개발 모드에서 갱신 함수가 두 번 돌아도 주소가 새지 않게)
      setSrc(URL.createObjectURL(file));
      setSaved('saved');
    });
    return () => { alive = false; };
  }, []);
  // 고른 영상은 화면을 떠나면 놓아 준다
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  if (state.status === 'loading') return <p role="status">면접준비 방법을 불러오는 중…</p>;
  if (state.status === 'denied' || state.status === 'error') return <p role="alert">{state.error || '면접준비 방법을 불러오지 못했어요.'}</p>;
  const doc = state.data && typeof state.data === 'object' ? state.data : null;
  const sections = list(doc?.sections).filter(s => s && typeof s === 'object');
  if (!doc || !sections.length) return <p role="status" className="ih-intro">서버에 아직 면접준비 방법 자료가 없어요. <Link to={privatePath('data')}>자료 관리</Link>에서 파일을 올려 주세요.</p>;

  return <MethodView doc={doc} token={token} videoRef={videoRef} src={src} setSrc={choose} saved={saved} setSaved={setSaved} />;
}

/** 받은 문서를 그린다(불러오기와 나눠 둔다) */
export function MethodView({ doc, token, videoRef, src, setSrc, saved = '', setSaved = () => {} }: VideoProps & SavedProps & { doc: MethodDoc; token?: string }) {
  const sections = list(doc?.sections).filter(s => s && typeof s === 'object') as MethodSection[];
  const go = (id: string | number) => document.getElementById(`im-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const watch = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Number(t) || 0;
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return <SlideContext.Provider value={{ token, watch: src ? watch : undefined }}><article className="im-page" aria-label="면접준비 방법">
    <header className="im-head">
      <h2><Rich value={doc.title || '면접준비 방법'} /></h2>
      {doc.intro && <p><Rich value={doc.intro} /></p>}
      <nav className="im-toc" aria-label="면접준비 방법 차례">
        {sections.map((s, i) => <button type="button" key={s.id || i} onClick={() => go(s.id || i)}>
          <span>{i + 1}</span><Rich value={s.title} />
        </button>)}
      </nav>
    </header>
    <LocalVideo chapters={doc.chapters} videoRef={videoRef} src={src} setSrc={setSrc} saved={saved} setSaved={setSaved} />
    {sections.map((s, i) => <section key={s.id || i} id={`im-${s.id || i}`} className="im-section" aria-labelledby={`im-${s.id || i}-title`}>
      <div className="im-section-head">
        <span className="im-section-no">{i + 1}</span>
        <div>
          <h3 id={`im-${s.id || i}-title`}><Rich value={s.title} /></h3>
          {s.summary && <p><Rich value={s.summary} /></p>}
        </div>
        {src && Number.isFinite(Number(s.at)) && s.at !== undefined && <button type="button" className="im-watch" onClick={() => watch(s.at)}>영상 {clock(s.at)}</button>}
      </div>
      {list(s.blocks).map((b, j) => <Block key={j} block={b as MethodBlock | null} id={`${s.id || i}-${j}`} />)}
    </section>)}
  </article></SlideContext.Provider>;
}

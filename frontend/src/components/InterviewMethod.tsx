import { Fragment, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadPrivate } from '../hooks/usePrivateDoc';
import { privatePath } from '../privatePath';

// 면접준비 방법(소유자 전용). 글과 도식에 들어갈 내용은 서버 문서(interview-method)로만 받는다.
// 이 파일에는 보여 주는 틀만 둔다. 영상은 이 기기에서 고른 파일을 바로 재생하고 서버로 보내지 않는다
export const METHOD_DOC = 'interview-method';

const list = value => (Array.isArray(value) ? value : []);
// 객체 항목만 남긴다. 올린 자료에 null 같은 값이 섞여도 화면이 멈추지 않게 한다
const objects = value => list(value).filter(v => v && typeof v === 'object' && !Array.isArray(v));
const text = value => (typeof value === 'string' ? value : '');

/** **굵게** 표시만 살린 글. 나머지는 그대로 글자로 보여 준다 */
export function Rich({ value }: { value? }) {
  const parts = text(value).split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : <Fragment key={i}>{p}</Fragment>))}</>;
}

const clock = seconds => {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${m}:${String(s % 60).padStart(2, '0')}`;
};

function Flow({ block }: { block? }) {
  return <ol className="im-flow">
    {objects(block.items).map((item, i) => <li key={i}>
      <span className="im-flow-step">{text(item.tag) || i + 1}</span>
      <b><Rich value={item.title} /></b>
      {item.text && <p><Rich value={item.text} /></p>}
    </li>)}
  </ol>;
}

function Cards({ block }: { block? }) {
  return <div className="im-cards">
    {objects(block.items).map((item, i) => <div className={`im-card${item.strong ? ' im-card--strong' : ''}`} key={i}>
      <b><Rich value={item.title} /></b>
      {item.text && <p><Rich value={item.text} /></p>}
      {list(item.points).length > 0 && <ul>{list(item.points).map((p, j) => <li key={j}><Rich value={p} /></li>)}</ul>}
    </div>)}
  </div>;
}

function Table({ block }: { block? }) {
  return <div className="im-table-wrap">
    <table className="im-table">
      {list(block.head).length > 0 && <thead><tr>{list(block.head).map((h, i) => <th key={i} scope="col"><Rich value={h} /></th>)}</tr></thead>}
      <tbody>{list(block.rows).map((row, i) => <tr key={i}>{list(row).map((cell, j) => (j === 0 && block.rowHead
        ? <th key={j} scope="row"><Rich value={cell} /></th> : <td key={j}><Rich value={cell} /></td>))}</tr>)}</tbody>
    </table>
  </div>;
}

function Bars({ block }: { block? }) {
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

function Compare({ block }: { block? }) {
  return <div className="im-compare">
    {['bad', 'good'].map(side => block[side] && <div key={side} className={`im-compare-side im-compare-side--${side}`}>
      <b><Rich value={block[side].title} /></b>
      <ul>{list(block[side].points).map((p, i) => <li key={i}><Rich value={p} /></li>)}</ul>
    </div>)}
  </div>;
}

function Template({ block }: { block? }) {
  return <figure className="im-template">
    {block.title && <figcaption><Rich value={block.title} /></figcaption>}
    <dl>{list(block.lines).map((line, i) => <div key={i}>
      <dt>{text(line?.[0])}</dt>
      <dd><Rich value={line?.[1]} /></dd>
    </div>)}</dl>
  </figure>;
}

// 체크 표시는 이 기기에만 남긴다(몇 번째 칸인지만 적고 글은 적지 않는다)
const CHECKS = 'interview-method-checks-v1';
function Checklist({ block, id }: { block?; id? }) {
  const [checked, setChecked] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CHECKS) || '{}')[id] || []; } catch { return []; }
  });
  const toggle = i => {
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

function Block({ block, id }: { block?; id? }) {
  if (!block || typeof block !== 'object') return null;
  const title = block.title && block.type !== 'template' ? <h4><Rich value={block.title} /></h4> : null;
  const body = {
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
  }[block.type];
  if (!body) return null;
  return <div className="im-block">{title}{body()}</div>;
}

/** 이 기기의 영상 파일을 골라 재생한다. 파일은 브라우저 안에서만 열고 어디로도 보내지 않는다 */
function LocalVideo({ chapters, videoRef, src, setSrc }: { chapters?; videoRef?; src?; setSrc? }) {
  const pick = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    // 주소는 한 번만 만든다. 앞서 고른 영상의 주소는 아래 InterviewMethod의 정리 effect가 놓아 준다
    setSrc(URL.createObjectURL(file));
  };
  const jump = t => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Number(t) || 0;
    v.play?.().catch(() => {});
  };
  return <section className="im-video" aria-label="강의 영상">
    <div className="im-video-head">
      <h3>강의 영상</h3>
      <label className="im-file">영상 파일 열기<input type="file" accept="video/*" onChange={pick} /></label>
    </div>
    {src
      ? <video ref={videoRef} src={src} controls preload="metadata" />
      : <p className="im-note">이 기기에 있는 영상 파일을 골라 주세요. 영상은 이 브라우저 안에서만 열리고 서버에 올라가지 않아요.</p>}
    {objects(chapters).length > 0 && <ol className="im-chapters">
      {objects(chapters).map((c, i) => <li key={i}>
        <button type="button" disabled={!src} onClick={() => jump(c.t)}><span>{clock(c.t)}</span> {text(c.label)}</button>
      </li>)}
    </ol>}
  </section>;
}

export default function InterviewMethod({ token }: { token? }) {
  const [state, setState] = useState<{ status: string; data?; error? }>({ status: 'loading' });
  const [src, setSrc] = useState('');
  const videoRef = useRef(null);
  useEffect(() => {
    let alive = true;
    loadPrivate(METHOD_DOC, token).then(result => { if (alive) setState(result); });
    return () => { alive = false; };
  }, [token]);
  // 고른 영상은 화면을 떠나면 놓아 준다
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  if (state.status === 'loading') return <p role="status">면접준비 방법을 불러오는 중…</p>;
  if (state.status === 'denied' || state.status === 'error') return <p role="alert">{state.error || '면접준비 방법을 불러오지 못했어요.'}</p>;
  const doc = state.data && typeof state.data === 'object' ? state.data : null;
  const sections = list(doc?.sections).filter(s => s && typeof s === 'object');
  if (!doc || !sections.length) return <p role="status" className="ih-intro">서버에 아직 면접준비 방법 자료가 없어요. <Link to={privatePath('data')}>자료 관리</Link>에서 파일을 올려 주세요.</p>;

  return <MethodView doc={doc} videoRef={videoRef} src={src} setSrc={setSrc} />;
}

/** 받은 문서를 그린다(불러오기와 나눠 둔다) */
export function MethodView({ doc, videoRef, src, setSrc }: { doc?; videoRef?; src?; setSrc? }) {
  const sections = list(doc?.sections).filter(s => s && typeof s === 'object');
  const go = id => document.getElementById(`im-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const watch = t => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Number(t) || 0;
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return <article className="im-page" aria-label="면접준비 방법">
    <header className="im-head">
      <h2><Rich value={doc.title || '면접준비 방법'} /></h2>
      {doc.intro && <p><Rich value={doc.intro} /></p>}
      <nav className="im-toc" aria-label="면접준비 방법 차례">
        {sections.map((s, i) => <button type="button" key={s.id || i} onClick={() => go(s.id || i)}>
          <span>{i + 1}</span><Rich value={s.title} />
        </button>)}
      </nav>
    </header>
    <LocalVideo chapters={doc.chapters} videoRef={videoRef} src={src} setSrc={setSrc} />
    {sections.map((s, i) => <section key={s.id || i} id={`im-${s.id || i}`} className="im-section" aria-labelledby={`im-${s.id || i}-title`}>
      <div className="im-section-head">
        <span className="im-section-no">{i + 1}</span>
        <div>
          <h3 id={`im-${s.id || i}-title`}><Rich value={s.title} /></h3>
          {s.summary && <p><Rich value={s.summary} /></p>}
        </div>
        {src && Number.isFinite(Number(s.at)) && s.at !== undefined && <button type="button" className="im-watch" onClick={() => watch(s.at)}>영상 {clock(s.at)}</button>}
      </div>
      {list(s.blocks).map((b, j) => <Block key={j} block={b} id={`${s.id || i}-${j}`} />)}
    </section>)}
  </article>;
}

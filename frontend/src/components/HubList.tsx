import { Link } from 'react-router-dom';
import '../styles/hub-list.css';

// 메뉴 첫 화면(전공필기, 웹 개발, AI, 인적성)이 함께 쓰는 목록.
// 줄마다 버튼 한 번으로 시험이 바로 열리게 하고, 영역 고르기와 오답은 문제집 화면으로 넘기는 작은 링크로 둔다

export function HubHead({ title, lede, stats, back }: { title?; lede?; stats?; back? }) {
  return (
    <header className="eh-head">
      <div>
        {back && <Link to={back.to} className="back-link">← {back.label}</Link>}
        <h1>{title}</h1>
        {lede && <p>{lede}</p>}
      </div>
      {stats?.length > 0 && (
        <ul className="eh-stats" aria-label="요약">
          {stats.map(s => <li key={s.label}><b>{s.value}</b><small>{s.label}</small></li>)}
        </ul>
      )}
    </header>
  );
}

/**
 * 한 묶음. grid면 넓은 화면에서 두 칸으로 촘촘하게 보여 준다
 * rows: [{ key, title, meta, score, acts: [{ label, to | href, small, look: 'line'|'done'|'off' }], more: 주소 }]
 */
export function HubSection({ title, note, rows, grid }: { title?; note?; rows?; grid? }) {
  if (!rows.length) return null;
  const body = rows.map(r => <Row key={r.key || r.title} r={r} />);
  return (
    <section aria-label={title}>
      <div className="eh-group"><h2>{title}</h2>{note && <span>{note}</span>}</div>
      <div className="eh-list">{grid ? <div className="eh-grid">{body}</div> : body}</div>
    </section>
  );
}

function Row({ r }: { r? }) {
  return (
    <div className="eh-row">
      <div className="eh-info">
        {/* 휴대폰에서는 영역, 오답 링크를 숨기므로 이름을 눌러도 문제집 화면으로 간다 */}
        {r.more ? <Link to={r.more} className="eh-name">{r.title}</Link> : <b>{r.title}</b>}
        {(r.meta || r.score) && <small>{r.meta}{r.meta && r.score && ', '}{r.score && <span className="eh-score">{r.score}</span>}</small>}
      </div>
      <div className="eh-acts">
        {r.acts.map(a => <Act key={a.label} a={a} />)}
        {r.more && <Link to={r.more} className="eh-more">영역, 오답 ›</Link>}
      </div>
    </div>
  );
}

function Act({ a }: { a? }) {
  const cls = `eh-btn${a.look ? ` ${a.look}` : ''}`;
  const inner = <>{a.label}{a.small && <small>{a.small}</small>}</>;
  if (a.look === 'off') return <span className={cls}>{inner}</span>;
  if (a.href) return <a className={cls} href={a.href} target="_blank" rel="noopener noreferrer" title={a.title} aria-label={`${a.title || a.label} (새 탭에서 열림)`}>{inner} ↗</a>;
  return <Link className={cls} to={a.to} title={a.title}>{inner}</Link>;
}

export function HubLinks({ title, note, links }: { title?; note?; links? }) {
  return (
    <section aria-label={title}>
      <div className="eh-group"><h2>{title}</h2>{note && <span>{note}</span>}</div>
      <div className="eh-practice">
        {links.map(p => <Link key={p.to} to={p.to}><b>{p.title}</b><span>{p.sub}</span></Link>)}
      </div>
    </section>
  );
}

export const HubNote = ({ children }: { children? }) => <p className="eh-note">{children}</p>;

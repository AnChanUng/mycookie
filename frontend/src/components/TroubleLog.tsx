import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import '../pages/CsNotesPage.css';

const STATUS = { solved: '해결', open: '진행 중', note: '관찰' };
// 개발하면서 겪은 기술 문제 기록. 데이터는 잠금을 푼 뒤에만 불러온다.
// 기술면접 노트처럼 왼쪽에 카테고리별 목록, 오른쪽에 카테고리별 본문을 둔다
const CATEGORIES = ['AI', 'Infra', 'DB', 'Backend', 'Frontend', 'CI/CD', 'Security', 'Test'];
const troubleGroup = t => t.category || '기타';

export default function TroubleLog({ back = null }: { back? }) {
  const [items, setItems] = useState(null);
  const [group, setGroup] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    import('../data/troubleLog').then(m => { if (alive) setItems(m.TROUBLES); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  if (failed) return <div className="fade-in"><p role="alert">기록을 불러오지 못했습니다. 새로고침해 주세요.</p></div>;
  if (!items) return <div className="fade-in"><p role="status">기록을 불러오는 중…</p></div>;
  const groups = [...CATEGORIES, ...new Set<string>(items.map(troubleGroup).filter(g => !CATEGORIES.includes(g)))]
    .filter(g => items.some(t => troubleGroup(t) === g));
  const q = query.trim().toLowerCase();
  const visible = items.filter(t => (!group || troubleGroup(t) === group)
    && (!q || [t.category, t.title, t.area, t.symptom, t.cause, t.fix, t.result, t.lesson].some(v => v?.toLowerCase().includes(q))));
  const open = items.filter(t => t.status === 'open').length;
  const choose = id => {
    setSelected(id);
    document.getElementById(`trouble-${id}`)?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  return (
    <div className="cs-notes fade-in">
      <header className="notes-heading">
        <div>
          {back && <Link to={back.to}>{back.label}</Link>}
          <h1>트러블슈팅 기록</h1>
          <p>개발하면서 실제로 겪은 기술 문제와 원인, 해결, 측정 결과. 전체 {items.length}건, 해결 {items.length - open}건, 진행 중 {open}건</p>
        </div>
      </header>
      <div className="notes-layout">
        <aside className="notes-index">
          <div className="notes-filters">
            <input type="search" aria-label="기록 검색" value={query} onChange={e => setQuery(e.target.value)} placeholder="기록 검색…" />
            <select aria-label="카테고리" value={group} onChange={e => setGroup(e.target.value)}>
              <option value="">전체 카테고리</option>
              {groups.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <nav className="notes-questions" aria-label="트러블슈팅 목록">
            {groups.map(g => {
              const list = visible.filter(t => troubleGroup(t) === g);
              if (!list.length) return null;
              return <section key={g}><h2>{g}<small>{list.length}건</small></h2><ul>{list.map(t => (
                <li key={t.id} className={selected === t.id ? 'is-selected' : ''}>
                  <button type="button" aria-current={selected === t.id ? 'true' : undefined} onClick={() => choose(t.id)}>
                    {t.status === 'open' && <span className="exam-tag soon" style={{ marginRight: 6 }}>진행 중</span>}{t.title}
                  </button>
                </li>
              ))}</ul></section>;
            })}
            {!visible.length && <p className="notes-empty">조건에 맞는 기록이 없습니다.</p>}
          </nav>
        </aside>
        <div className="notes-content">
          {groups.map(g => {
            const list = visible.filter(t => troubleGroup(t) === g);
            if (!list.length) return null;
            return <section className="notes-subject" key={g} aria-labelledby={`trouble-group-${g.replace(/\W/g, '')}`}>
              <h2 id={`trouble-group-${g.replace(/\W/g, '')}`} className="notes-subject-title">{g}<small>{list.length}건</small></h2>
              {list.map(t => (
                <article key={t.id} id={`trouble-${t.id}`} className="notes-detail-card" aria-label={t.title}>
                  <div className="notes-detail-top">
                    <span><span className="exam-tag" style={{ marginRight: 8 }}>{troubleGroup(t)}</span><time dateTime={t.date}>{t.date}</time>, {t.area}</span>
                    <span className={`exam-tag${t.status === 'open' ? ' soon' : ''}`}>{STATUS[t.status] || t.status}</span>
                  </div>
                  <h3 className="notes-question">{t.title}</h3>
                  <dl style={{ margin: 0, display: 'grid', gap: 10, lineHeight: 1.65 }}>
                    {[['증상', t.symptom], ['원인', t.cause], ['해결', t.fix], ['결과', t.result], ['측정 환경', t.env], ['배운 점', t.lesson]]
                      .filter(([, v]) => v)
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt style={{ fontWeight: 700, fontSize: 13, color: 'var(--accent-blue)' }}>{k}</dt>
                          <dd style={{ margin: 0, wordBreak: 'keep-all' }}>{v}</dd>
                        </div>
                      ))}
                    {!!t.links?.length && <div>
                      <dt style={{ fontWeight: 700, fontSize: 13, color: 'var(--accent-blue)' }}>관련 자료</dt>
                      <dd style={{ margin: 0 }}>
                        <ul style={{ margin: '4px 0 0', paddingLeft: 18, display: 'grid', gap: 4 }}>
                          {t.links.map(l => <li key={l.url}>{l.url.startsWith('/')
                            ? <Link to={l.url}>{l.label}</Link>
                            : <a href={l.url} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>}</li>)}
                        </ul>
                      </dd>
                    </div>}
                  </dl>
                </article>
              ))}
            </section>;
          })}
          {!visible.length && <div className="notes-empty"><h2>표시할 기록이 없습니다.</h2><p>검색어나 카테고리를 바꿔 보세요.</p></div>}
        </div>
      </div>
    </div>
  );
}

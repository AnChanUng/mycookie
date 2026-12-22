import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Kpi } from './AdminDashboard';
import type { TroubleLevel } from '../data/troubleLevels';
import './TroubleLog.css';

type Trouble = { id: string; category: string; date: string; area: string; title: string; status: string; symptom: string; cause: string; fix: string; result?: string; env?: string; lesson?: string; links?: { label: string; url: string }[]; level: TroubleLevel; study: string };
const STATUS: Record<string, string> = { solved: '해결', open: '진행 중', note: '관찰' };
const CATEGORIES = ['AI', 'Infra', 'DB', 'Backend', 'Frontend', 'CI/CD', 'Security', 'Test'];
const LEVELS: [TroubleLevel, string, string][] = [
  [5, '가장 먼저', '면접에서 깊게 파고드는 핵심'],
  [4, '꼭 준비', '꼬리질문까지 답할 것'],
  [3, '원리 이해', '왜 그런지 알면 좋은 것'],
  [2, '한 번 읽기', '상황과 해결만 알면 충분'],
  [1, '건너뛰어도 됨', '사소하거나 기술 깊이가 얕음'],
];
const DONE_KEY = 'trouble-studied';
const readDone = (): string[] => { try { const v = JSON.parse(localStorage.getItem(DONE_KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };

/** 개발하면서 겪은 기술 문제와 공부 우선순위(lv5부터). 데이터는 권한을 확인한 화면에서만 불러온다 */
export default function TroubleLog() {
  const [items, setItems] = useState<Trouble[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [level, setLevel] = useState<TroubleLevel | 0>(0);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<'study' | 'date'>('study');
  const [left, setLeft] = useState(false);
  const [done, setDone] = useState(readDone);
  useEffect(() => {
    let alive = true;
    Promise.all([import('../data/troubleLog'), import('../data/troubleLevels')]).then(([log, levels]) => {
      if (alive) setItems(log.TROUBLES.map(t => { const [lv, study] = levels.TROUBLE_LEVELS[t.id] || [1, '']; return { ...t, level: lv as TroubleLevel, study }; }));
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  if (failed) return <p role="alert">기록을 불러오지 못했습니다. 새로고침해 주세요.</p>;
  if (!items) return <p role="status">기록을 불러오는 중…</p>;

  const isDone = (t: Trouble) => done.includes(t.id);
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter(v => v !== id) : [...done, id];
    setDone(next);
    try { localStorage.setItem(DONE_KEY, JSON.stringify(next)); } catch { /* 저장할 수 없으면 이번 화면에서만 유지한다 */ }
  };
  const q = query.trim().toLowerCase();
  const visible = items.filter(t => (!level || t.level === level) && (!category || t.category === category) && (!left || !isDone(t))
    && (!q || [t.category, t.title, t.area, t.symptom, t.cause, t.fix, t.result, t.lesson, t.study].some(v => v?.toLowerCase().includes(q))))
    .sort((a, b) => (order === 'study' ? b.level - a.level : 0) || b.date.localeCompare(a.date));
  const groups: [string, string, Trouble[]][] = order === 'study'
    ? LEVELS.map(([lv, name, note]) => [`lv${lv} ${name}`, note, visible.filter(t => t.level === lv)])
    : [...new Set(visible.map(t => t.date.slice(0, 7)))].map(month => [`${month.slice(0, 4)}년 ${Number(month.slice(5))}월`, '', visible.filter(t => t.date.startsWith(month))]);
  const key = items.filter(t => t.level >= 4);
  const studied = items.filter(isDone).length;
  const next = [...items].sort((a, b) => b.level - a.level || b.date.localeCompare(a.date)).find(t => !isDone(t));
  const openNext = () => {
    setLevel(0); setCategory(''); setQuery(''); setOrder('study');
    requestAnimationFrame(() => {
      const card = document.getElementById(`trouble-${next.id}`) as HTMLDetailsElement | null;
      if (!card) return;
      card.open = true;
      card.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  };

  return (
    <>
      <div className="ad-kpis">
        <Kpi label="전체 기록" value={items.length} unit="건" note={`${items.at(-1).date.slice(0, 4)}년 4월 첫 배포부터`} />
        <Kpi label="먼저 공부할 것" value={key.length} unit="건" note={`lv5 ${items.filter(t => t.level === 5).length}건, lv4 ${items.filter(t => t.level === 4).length}건`} />
        <Kpi label="해결" value={items.filter(t => t.status === 'solved').length} unit="건" note={`진행 중 ${items.filter(t => t.status === 'open').length}건, 관찰 ${items.filter(t => t.status === 'note').length}건`} />
        <Kpi label="공부한 것" value={studied} unit="건" note={`lv4 이상 ${key.filter(isDone).length}/${key.length}건, 이 브라우저에 저장`} />
      </div>

      <article className="ad-card">
        <header className="ad-card-head">
          <div><h2>공부 우선순위</h2><p>lv5부터 차례로 보면 됩니다. 단계를 누르면 그 단계만 보입니다.</p></div>
          {next && <button type="button" className="ad-link" onClick={openNext}>다음에 볼 것 열기</button>}
        </header>
        <div className="tr-levels">
          {LEVELS.map(([lv, name, note]) => {
            const all = items.filter(t => t.level === lv);
            const finished = all.filter(isDone).length;
            return (
              <button key={lv} type="button" className={`tr-level lv${lv}${level === lv ? ' on' : ''}`} aria-pressed={level === lv} onClick={() => setLevel(level === lv ? 0 : lv)}>
                <span><b className="tr-badge">lv{lv}</b><em>{finished}/{all.length}</em></span>
                <strong>{name}</strong>
                <small>{note}</small>
                <i aria-hidden="true"><u style={{ width: `${all.length ? finished / all.length * 100 : 0}%` }} /></i>
              </button>
            );
          })}
        </div>
      </article>

      <div className="tr-tools">
        <input type="search" aria-label="기록 검색" value={query} onChange={e => setQuery(e.target.value)} placeholder="제목, 원인, 공부할 것 검색" />
        <select aria-label="분야" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">전체 분야</option>
          {CATEGORIES.filter(c => items.some(t => t.category === c)).map(c => <option key={c} value={c}>{c} {items.filter(t => t.category === c).length}</option>)}
        </select>
        <label><input type="checkbox" checked={left} onChange={e => setLeft(e.target.checked)} />안 본 것만</label>
        <div className="ad-seg" role="group" aria-label="정렬">
          <button type="button" className={order === 'study' ? 'on' : ''} aria-pressed={order === 'study'} onClick={() => setOrder('study')}>공부 순서</button>
          <button type="button" className={order === 'date' ? 'on' : ''} aria-pressed={order === 'date'} onClick={() => setOrder('date')}>최신순</button>
        </div>
      </div>

      {groups.map(([name, note, list]) => !!list.length && (
        <section className="ad-card tr-group" key={name} aria-label={name}>
          <header className="ad-card-head"><div><h2>{name} <small>{list.length}건</small></h2>{note && <p>{note}</p>}</div></header>
          {list.map(t => (
            <details key={t.id} id={`trouble-${t.id}`} className={`tr-item lv${t.level}${isDone(t) ? ' done' : ''}`}>
              <summary>
                <b className="tr-badge">lv{t.level}</b>
                <span className="tr-title"><strong>{t.title}</strong><small>{t.category}, {t.area}, {t.date.replaceAll('-', '.')}{t.status !== 'solved' && <em>{STATUS[t.status] || t.status}</em>}{isDone(t) && <em className="ok">공부함</em>}</small></span>
              </summary>
              <div className="tr-body">
                {t.study && <p className="tr-study"><b>공부할 것</b>{t.study}</p>}
                <ol className="tr-flow">
                  {[['증상', t.symptom], ['원인', t.cause], ['해결', t.fix], ['결과', t.result]].filter(([, v]) => v).map(([k, v]) => <li key={k}><b>{k}</b><p>{v}</p></li>)}
                </ol>
                {t.lesson && <p className="tr-lesson"><b>배운 점</b>{t.lesson}</p>}
                <footer>
                  <p>{t.env && <>환경: {t.env}</>}
                    {t.links?.map(l => l.url.startsWith('/') ? <Link key={l.url} to={l.url}>{l.label}</Link> : <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>)}</p>
                  <label><input type="checkbox" checked={isDone(t)} onChange={() => toggle(t.id)} />공부했어요</label>
                </footer>
              </div>
            </details>
          ))}
        </section>
      ))}
      {!visible.length && <p className="ad-card ad-empty">조건에 맞는 기록이 없습니다. 단계나 검색어를 바꿔 보세요.</p>}
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { continueTarget } from '../continueTarget';
import { readProgress, recentScore } from '../bankRecords';
import '../styles/bank-table.css';

// 메뉴 첫 화면(웹 개발, AI, 전공필기, 인적성)의 "바로 시작" 표.
// 문제집을 시험 목록처럼 한 줄씩 두고, 줄마다 모의고사와 영역 고르기로 바로 문제에 들어간다.
// 기록은 각 문제은행이 쓰는 이 브라우저의 저장 위치(exam-progress:키)를 읽기만 한다

// 화면 머리: 분야색 띠, 작은 라벨, 큰 제목, 요약 숫자
export function BankHeader({ eyebrow, title, tone, stats = [], back }) {
  return (
    <div className="bt-head" style={tone ? { '--tone': tone } : undefined}>
      <div className="bt-head-text">
        {back && <Link to={back.to} className="back-link">← {back.label}</Link>}
        {eyebrow && <p className="bt-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
      </div>
      {stats.length > 0 && (
        <ul className="bt-stats" aria-label="요약">
          {stats.map(s => <li key={s.label}><b>{s.value}</b><span>{s.label}</span></li>)}
        </ul>
      )}
    </div>
  );
}

// 이 메뉴 안에서 풀던 문제집이 있으면 맨 위에 이어 풀기를 둔다
export function ContinueStrip({ within }) {
  const [t] = useState(() => continueTarget(within));
  if (!t) return null;
  const pct = t.total ? Math.round(Math.min(t.done, t.total) / t.total * 100) : null;
  return (
    <Link to={t.to} className="bt-cont">
      <span className="bt-cont-text">
        <small>{t.kind}</small>
        <b>{t.name}</b>
        {t.total ? <small>{t.done} / {t.total} 답변</small> : null}
      </span>
      <span className="bt-btn primary">이어 풀기</span>
      {pct !== null && <span className="bt-cont-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>}
    </Link>
  );
}

// 줄 하나의 버튼. to는 사이트 안, href는 바깥(새 탭)
function Action({ a }) {
  const cls = `bt-btn${a.primary ? ' primary' : ''}`;
  if (a.href) return <a className={cls} href={a.href} target="_blank" rel="noopener noreferrer" aria-label={`${a.label} (새 탭에서 열림)`}>{a.label} ↗</a>;
  return <Link className={cls} to={a.to}>{a.label}</Link>;
}

/**
 * groups: [{ title, note, rows }]
 * row: { key, title, topics?: string[], sub?: string, count, bank?, to?, sets?, areas?: false, score?: false, badge?, actions?, disabled? }
 * bank가 있으면 최근 점수와 기본 버튼(모의고사 또는 회차 고르기, 영역 고르기)을 붙인다. actions를 주면 그 버튼만 쓴다
 */
export function BankTable({ groups, label = '문제집' }) {
  const [open, setOpen] = useState(null);
  const hasScore = groups.some(g => g.rows.some(r => r.bank && r.score !== false));
  return (
    <div className={`bt${hasScore ? '' : ' no-score'}`}>
      <div className="bt-row bt-th" aria-hidden="true">
        <span>{label}</span><span className="num">문항</span>{hasScore && <span className="num">최근 점수</span>}<span className="num">시작</span>
      </div>
      {groups.filter(g => g.rows.length).map(g => (
        <section key={g.title} aria-label={g.title}>
          <div className="bt-group"><h2>{g.title}</h2>{g.note && <span>{g.note}</span>}</div>
          {g.rows.map(r => {
            const key = r.key || r.bank || r.to;
            const isOpen = open === key;
            return (
              <div key={key} className={`bt-item${isOpen ? ' open' : ''}`}>
                <Row r={r} hasScore={hasScore} open={isOpen} onToggle={() => setOpen(isOpen ? null : key)} />
                {isOpen && <AreaPicker bank={r.bank} to={r.to} />}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function Row({ r, hasScore, open, onToggle }) {
  const sc = r.bank && r.score !== false ? recentScore(r.bank) : null;
  const actions = r.actions || (r.bank ? [r.sets
    ? { label: '회차 고르기', to: r.to, primary: true }
    : { label: '모의고사', to: `${r.to}?start=exam`, primary: true }] : []);
  return (
    <div className={`bt-row${r.disabled ? ' disabled' : ''}`}>
      <span className="bt-title">
        <b>{r.title}{r.badge && <em className="bt-badge">{r.badge}</em>}</b>
        {(r.topics?.length || r.sub) && <small>{r.topics ? r.topics.join(', ') : r.sub}</small>}
        {/* 휴대폰에서는 문항과 점수 칸을 접고 제목 아래 한 줄로 보여 준다 */}
        <small className="bt-mmeta">{r.count}{sc ? `, 최근 ${sc.pct}점` : ''}</small>
      </span>
      <span className="num bt-count">{r.count}</span>
      {hasScore && (
        <span className={`num bt-score${sc ? '' : ' none'}`}>
          {sc ? <>{sc.pct}점<small>{sc.tries}회 응시</small></> : r.bank && r.score !== false ? '안 풀었어요' : ''}
        </span>
      )}
      <span className="bt-actions">
        {r.disabled ? <span className="bt-soon">준비 중</span> : <>
          {actions.map(a => <Action key={a.label} a={a} />)}
          {r.bank && r.areas !== false && !r.actions && (
            <button type="button" className={`bt-btn${open ? ' on' : ''}`} aria-expanded={open} onClick={onToggle}>영역 고르기</button>
          )}
        </>}
      </span>
    </div>
  );
}

// 영역 고르기: 문제은행을 그때 불러와 영역과 문항 수를 보여 주고, 고른 영역만 바로 푼다
function AreaPicker({ bank, to }) {
  const navigate = useNavigate();
  const [areas, setAreas] = useState(null);
  const [picked, setPicked] = useState(() => new Set());
  const [wrongOnly, setWrongOnly] = useState(false);
  const [mix, setMix] = useState(true);

  useEffect(() => {
    let alive = true;
    import('../data/examQuestions').then(({ COMPANIES }) => {
      const c = COMPANIES.find(x => x.key === bank);
      if (!alive || !c) return;
      const stats = readProgress(bank)?.stats || {};
      const list = Object.entries(c.sections).filter(([, s]) => !s.extra).map(([k, s]) => {
        const qs = c.questions.filter(q => q.sec === k);
        return { key: k, name: s.name.replace(/\s*·\s*/g, ', '), n: qs.length, wrong: qs.filter(q => stats[q.id]?.last === 'w').length };
      }).filter(a => a.n > 0);
      setAreas(list);
      setPicked(new Set(list.map(a => a.key)));
    }).catch(() => { if (alive) setAreas([]); });
    return () => { alive = false; };
  }, [bank]);

  if (!areas) return <div className="bt-pick" role="status">영역을 불러오는 중이에요</div>;
  if (!areas.length) return <div className="bt-pick">고를 수 있는 영역이 없어요</div>;
  const chosen = areas.filter(a => picked.has(a.key));
  const n = chosen.reduce((s, a) => s + (wrongOnly ? a.wrong : a.n), 0);
  const toggle = k => setPicked(p => { const next = new Set(p); if (next.has(k)) next.delete(k); else next.add(k); return next; });
  const all = picked.size === areas.length;
  const start = () => {
    const q = new URLSearchParams({ secs: chosen.map(a => a.key).join(',') });
    if (wrongOnly) q.set('wrong', '1');
    if (!mix) q.set('order', '1');
    navigate(`${to}?${q}`);
  };

  return (
    <div className="bt-pick">
      <div className="bt-pick-head">
        <span>풀 영역을 고르세요</span>
        <button type="button" className="bt-link" onClick={() => setPicked(all ? new Set() : new Set(areas.map(a => a.key)))}>{all ? '모두 해제' : '모두 고르기'}</button>
      </div>
      <div className="bt-boxes">
        {areas.map(a => (
          <label key={a.key} className={picked.has(a.key) ? 'on' : ''}>
            <input type="checkbox" checked={picked.has(a.key)} onChange={() => toggle(a.key)} />
            {a.name} <small>{wrongOnly ? `오답 ${a.wrong}` : a.n}</small>
          </label>
        ))}
      </div>
      <div className="bt-boxes opts">
        <label className={wrongOnly ? 'on' : ''}><input type="checkbox" checked={wrongOnly} onChange={e => setWrongOnly(e.target.checked)} />틀린 문제만</label>
        <label className={mix ? 'on' : ''}><input type="checkbox" checked={mix} onChange={e => setMix(e.target.checked)} />문제 순서 섞기</label>
      </div>
      <div className="bt-pick-foot">
        <span><b>{n}문제</b> 선택, 시간 제한 없음</span>
        <button type="button" className="bt-btn primary" disabled={!n} onClick={start}>{n ? '선택한 영역 풀기' : wrongOnly ? '틀린 문제가 없어요' : '영역을 골라 주세요'}</button>
      </div>
    </div>
  );
}

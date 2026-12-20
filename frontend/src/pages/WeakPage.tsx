import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { allQuestions } from '../data/examQuestions';
import { ACCOUNT_BANKS, bankPath } from '../accountRecords';
import { useRecordsVersion } from '../hooks/useExamProgress';
import { dailyWrongRows } from '../dailyPracticeRecords';
import { ReviewCard } from './ExamCompanyPage';
import { areaName } from '../accountRetry';
import './DailyPracticePage.css';
import './WeakPage.css';

// 문제은행마다 따로 쌓이는 풀이 기록을 한자리에 모아, 어느 영역이 약한지 보여 준다.
// 이 브라우저의 기록을 읽는다. 로그인해 있으면 공통 틀이 다른 기기 기록을 받아 여기에 합쳐 두고(useProgressPull), 합쳐지면 다시 센다.
// 계정에 저장되는 문제집(ACCOUNT_BANKS: 공개 문제은행, 주제별 통합, 버그 찾기)만 돈다. 권한이 필요한 문제집은 문항이 화면 코드에 없어 여기에 나오지 않는다
function readStats(key) {
  try {
    const raw = localStorage.getItem(`exam-progress:${key}`);
    return raw ? (JSON.parse(raw) || {}) : {};
  } catch {
    return {};
  }
}

const rate = (c, w) => (c + w ? Math.round(c / (c + w) * 100) : null);

// 은행이 달라도 영역 이름이 같으면 한 줄로 합친다 (예: 여러 은행의 "데이터베이스")
function collect() {
  const areas = new Map();
  const topics = new Map();
  const banks = [];
  const wrongs = []; // 한 번이라도 틀린 문제를 문제집 구분 없이 한 목록으로
  let seen = 0, correct = 0, wrong = 0, total = 0, marks = 0, lastAt = 0;

  for (const bank of ACCOUNT_BANKS) {
    const saved = readStats(bank.key);
    const stats = saved.stats || {};
    const questions = allQuestions(bank);
    let bankSeen = 0, bankC = 0, bankW = 0, bankOpen = 0, bankEver = 0;

    for (const q of questions) {
      total++;
      const s = stats[q.id];
      if (!s || !(s.c || s.w)) continue;
      seen++;
      bankSeen++;
      correct += s.c;
      wrong += s.w;
      bankC += s.c;
      bankW += s.w;
      if (s.last === 'w') bankOpen++;
      if (s.w > 0) { bankEver++; wrongs.push({ key: `${bank.key}:${q.id}`, bank, q, s }); }
      if ((s.at || 0) > lastAt) lastAt = s.at || 0;

      const areaName = bank.sections?.[q.sec]?.name || q.sec || '기타';
      const area = areas.get(areaName) || { name: areaName, c: 0, w: 0, open: 0, banks: new Set() };
      area.c += s.c;
      area.w += s.w;
      if (s.last === 'w') area.open++;
      area.banks.add(bank.key);
      areas.set(areaName, area);

      if (q.topic) {
        const topic = topics.get(q.topic) || { name: q.topic, area: areaName, c: 0, w: 0 };
        topic.c += s.c;
        topic.w += s.w;
        topics.set(q.topic, topic);
      }
    }

    marks += Object.values<{ on?: boolean }>(saved.marks || {}).filter(m => m?.on).length;
    // 아직 손대지 않은 문제은행도 넣어서 전체 진도를 한눈에 보게 한다
    if ((bank as { ready?: boolean }).ready !== false) {
      banks.push({
        key: bank.key, name: bank.name, seen: bankSeen, total: questions.length,
        percent: rate(bankC, bankW), open: bankOpen, ever: bankEver,
        to: bankPath(bank),
      });
    }
  }

  const byWeakest = (a, b) => rate(a.c, a.w) - rate(b.c, b.w) || (b.c + b.w) - (a.c + a.w);
  return {
    seen, total, correct, wrong, marks, lastAt,
    percent: rate(correct, wrong),
    areas: [...areas.values()].sort(byWeakest),
    // 한 번만 푼 주제는 정답률이 0% 아니면 100%라 판단에 쓸 수 없어 2회 이상만 본다
    topics: [...topics.values()].filter(t => t.c + t.w >= 2).sort(byWeakest).slice(0, 15),
    banks: banks.sort((a, b) => b.open - a.open || b.seen - a.seen),
    everWrong: banks.reduce((n, b) => n + b.ever, 0),
    wrongs,
  };
}

const fmtDay = (ts) => {
  if (!ts) return '–';
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};

export default function WeakPage() {
  // 다른 기기 기록을 받아 합쳤거나 계정이 바뀌면 다시 센다
  const records = useRecordsVersion();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 기록은 저장소에 있어 바뀐 횟수로만 다시 읽는다
  const s = useMemo(() => collect(), [records]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const daily = useMemo(() => dailyWrongRows(), [records]);

  if (!s.seen && !daily.length) {
    return (
      <div className="fade-in">
        <section className="weak-hero">
          <div className="weak-hero-main">
            <Link to="/" className="back-link">← 홈으로</Link>
            <p className="weak-hero-k">오답노트</p>
            <h1>아직 틀린 문제가 없어요</h1>
            <p className="weak-hero-sub">문제를 풀다 틀리면 여기에 자동으로 모여요. 나중에 10문제씩 다시 풀 수 있어요.</p>
            <div className="weak-hero-acts"><Link className="weak-cta" to="/exam">문제 풀러 가기<span aria-hidden="true">→</span></Link></div>
          </div>
        </section>
        <PracticalLink />
      </div>
    );
  }

  const worst = s.areas[0];
  const hasExam = s.seen > 0;

  return (
    <div className="fade-in">
      <WrongNote rows={s.wrongs} daily={daily.length} />

      {daily.length > 0 && <DailyWrongSection rows={daily} />}

      {hasExam && <details className="weak-analysis">
      <summary><b>학습 분석</b><small>정답률, 약한 영역, 문제은행별 진도{s.lastAt ? `, 마지막 풀이 ${fmtDay(s.lastAt)}` : ''}</small></summary>
      <div className="exam-stats">
        <Tile k="푼 문제" v={s.seen} unit=" 문제" sub={`전체 ${s.total}문제 중 ${Math.round(s.seen / s.total * 100)}%`} />
        <Tile k="전체 정답률" v={s.percent} unit=" %" sub={`맞힘 ${s.correct}, 틀림 ${s.wrong}`} />
        <Tile k="다시 풀 문제" v={s.banks.reduce((n, b) => n + b.open, 0)} unit=" 문제" sub="마지막 풀이에서 틀린 문제" />
        <Tile k="북마크" v={s.marks} unit=" 문제" sub="별표로 표시해 둔 문제" />
      </div>

      {worst && worst.c + worst.w >= 3 && (
        <p className="weak-worst">가장 약한 영역은 <b>{worst.name}</b>, 정답률 {rate(worst.c, worst.w)}%</p>
      )}

      <div className="section-title">영역별 정답률</div>
      <ul className="weak-bars">
        {s.areas.map(a => <BarRow key={a.name} name={a.name} pct={rate(a.c, a.w)} meta={`${a.c + a.w}회 풀이${a.open ? `, 틀린 상태 ${a.open}` : ''}`} />)}
      </ul>

      {s.topics.length > 0 && <>
        <div className="section-title">약한 세부 주제</div>
        <ul className="weak-bars">
          {s.topics.map(t => <BarRow key={t.name} name={t.name} pct={rate(t.c, t.w)} meta={`${t.area}, ${t.c + t.w}회 풀이`} />)}
        </ul>
      </>}

      <div className="section-title">문제은행별 진도</div>
      <ul className="weak-banks">
        {s.banks.map(b => (
          <li key={b.key}>
            <Link to={b.to}>
              <span className="weak-bank-name">{b.name}<small>{b.seen} / {b.total}문제{b.seen ? `, 정답률 ${b.percent}%` : ''}</small></span>
              <span className="weak-bar" aria-hidden="true"><i style={{ width: `${Math.round(b.seen / b.total * 100)}%` }} /></span>
              <span className="weak-bank-go">{!b.seen ? '시작하기' : b.open ? `오답 ${b.open}` : '이어서 풀기'}</span>
            </Link>
          </li>
        ))}
      </ul>
      </details>}
      <PracticalLink />
    </div>
  );
}

const ROUND = 10; // 한 번에 다시 푸는 문제 수. 많이 쌓여도 부담 없이 시작하게 작게 둔다
const PAGE = 8;   // 목록에 한 번에 보이는 문제 수

// 다시 풀기는 '전체 오답 다시 풀기'(/account/retry) 엔진에 거르기 조건(area, open, n)을 넘긴다
const retryPath = ({ area = '', open = true, n = 0 } = {}) => {
  const params = new URLSearchParams();
  if (area) params.set('area', area);
  if (open) params.set('open', '1');
  if (n) params.set('n', String(n));
  return `/account/retry${params.size ? `?${params}` : ''}`;
};

// 문제집 구분 없이 틀린 문제를 한곳에 모은 오답노트. 남은 수보다 다시 맞힌 문제를 먼저 보여 주고, 한 번에 10문제만 권한다
function WrongNote({ rows, daily }: { rows?; daily? }) {
  const left = rows.filter(r => r.s.last === 'w');
  const won = rows.length - left.length;
  const areas = new Map();
  for (const r of rows) {
    const name = areaName(r.bank, r.q);
    const area = areas.get(name) || { name, total: 0, left: 0 };
    area.total++;
    if (r.s.last === 'w') area.left++;
    areas.set(name, area);
  }
  const open = [...areas.values()].filter(a => a.left).sort((a, b) => b.left - a.left);

  return <>
    <Hero left={left.length} won={won} total={rows.length} daily={daily} />
    {open.length > 1 && <AreaCards areas={open} />}
    {rows.length > 0 && <WrongList rows={rows} areas={[...areas.keys()]} />}
  </>;
}

function Hero({ left, won, total, daily }: { left?; won?; total?; daily? }) {
  const round = Math.min(ROUND, left);
  const percent = total ? Math.round(won / total * 100) : 0;
  return <section className="weak-hero">
    <div className="weak-hero-main">
      <Link to="/" className="back-link">← 홈으로</Link>
      <p className="weak-hero-k">오답노트</p>
      <h1>{left ? (left > ROUND ? `오늘은 ${round}문제만 다시 풀어요` : `${left}문제만 맞히면 다 끝나요`) : total ? '틀린 문제를 모두 다시 맞혔어요' : '학습 메일 오답만 남았어요'}</h1>
      <p className="weak-hero-sub">{left
        ? '틀렸던 문제를 섞어서 내 드려요. 맞히면 목록에서 빠져요.'
        : total ? '잊을 때쯤 한 번 더 풀어 보면 오래 기억에 남아요.' : `아래에서 ${daily}문제를 다시 풀 수 있어요.`}</p>
      {total > 0 && <div className="weak-hero-acts">
        <Link className="weak-cta" to={left ? retryPath({ n: left > ROUND ? ROUND : 0 }) : retryPath({ open: false, n: ROUND })}>{left ? `${round}문제 시작` : '한 번 더 확인하기'}<span aria-hidden="true">→</span></Link>
        {left > ROUND && <Link className="weak-all" to={retryPath()}>남은 {left.toLocaleString()}문제 모두 풀기</Link>}
      </div>}
    </div>
    {total > 0 && <div className="weak-ring">
      <svg viewBox="0 0 120 120" role="img" aria-label={`틀렸던 ${total}문제 중 ${won}문제를 다시 맞혔어요`}>
        <circle className="weak-ring-bg" cx="60" cy="60" r="50" />
        {won > 0 && <circle className="weak-ring-fg" cx="60" cy="60" r="50" pathLength="100" strokeDasharray={`${percent} 100`} />}
        <text x="60" y="58" className="weak-ring-n">{percent}%</text>
        <text x="60" y="77" className="weak-ring-k">다시 맞힘</text>
      </svg>
      <dl>
        <div><dt>다시 맞힌 문제</dt><dd>{won.toLocaleString()}문제</dd></div>
        <div><dt>남은 문제</dt><dd className="weak-left">{left.toLocaleString()}문제</dd></div>
      </dl>
    </div>}
  </section>;
}

// 과목 카드를 누르면 고르는 단계 없이 그 과목 오답을 바로 푼다
function AreaCards({ areas }: { areas? }) {
  const [all, setAll] = useState(false);
  const shown = all ? areas : areas.slice(0, 6);
  return <section className="weak-section" aria-labelledby="weak-areas">
    <div className="weak-section-head">
      <h2 id="weak-areas">과목별로 풀기</h2>
      {areas.length > 6 && <button type="button" onClick={() => setAll(v => !v)} aria-expanded={all}>{all ? '접기' : `${areas.length}과목 모두 보기`}</button>}
    </div>
    <ul className="weak-areas">
      {shown.map(a => <li key={a.name}>
        <Link to={retryPath({ area: a.name, n: a.left > ROUND ? ROUND : 0 })}>
          <b>{a.name}</b>
          <span>{a.left}문제 남음</span>
          <span className="weak-bar" aria-hidden="true"><i style={{ width: `${Math.round((a.total - a.left) / a.total * 100)}%` }} /></span>
        </Link>
      </li>)}
    </ul>
  </section>;
}

function WrongList({ rows, areas }: { rows?; areas? }) {
  const [area, setArea] = useState('all');
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [sort, setSort] = useState('many');
  const [count, setCount] = useState(PAGE);
  // 합쳐진 기록이 바뀌어 고른 과목이 사라지면 전체로 본다
  const pick = areas.includes(area) ? area : 'all';
  const list = rows.filter(r => (!onlyOpen || r.s.last === 'w') && (pick === 'all' || areaName(r.bank, r.q) === pick))
    .sort(sort === 'many' ? (x, y) => y.s.w - x.s.w || (y.s.at || 0) - (x.s.at || 0) : (x, y) => (y.s.at || 0) - (x.s.at || 0));
  const change = set => e => { set(e.target.type === 'checkbox' ? !e.target.checked : e.target.value); setCount(PAGE); };
  return <section className="weak-section" aria-labelledby="weak-rows">
    <div className="weak-section-head">
      <h2 id="weak-rows">틀린 문제 <small>{list.length.toLocaleString()}</small></h2>
      <div className="weak-opts">
        <label><input type="checkbox" checked={!onlyOpen} onChange={change(setOnlyOpen)} /> 맞힌 문제도 보기</label>
        {areas.length > 1 && <select value={pick} onChange={change(setArea)} aria-label="과목">
          <option value="all">모든 과목</option>
          {[...areas].sort((a, b) => a.localeCompare(b, 'ko')).map(name => <option key={name} value={name}>{name}</option>)}
        </select>}
        <select value={sort} onChange={change(setSort)} aria-label="정렬">
          <option value="many">많이 틀린 순</option>
          <option value="recent">최근에 푼 순</option>
        </select>
      </div>
    </div>
    {list.length
      ? <ol className="weak-list">{list.slice(0, count).map(r => <li key={r.key}><WrongRow r={r} area={areaName(r.bank, r.q)} /></li>)}</ol>
      : <p className="weak-none">남은 문제가 없어요. 맞힌 문제도 보려면 위에서 켜 주세요.</p>}
    {list.length > count && <button type="button" className="weak-more" onClick={() => setCount(n => n + 20)}>더 보기 <small>{(list.length - count).toLocaleString()}문제 남음</small></button>}
  </section>;
}

// 펼친 문제만 정답과 해설을 그린다(해설 그림, 쿠키에게 묻기는 펼칠 때 불러온다)
function WrongRow({ r, area }: { r?; area? }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>
      <span className="weak-qt"><span>{r.q.q}</span><small>{area}, {r.bank.name}</small></span>
      {r.s.last !== 'w' ? <span className="weak-qs done">다시 맞힘</span> : r.s.w > 1 && <span className="weak-qs open">{r.s.w}번 틀림</span>}
    </summary>
    {open && <ReviewCard studyBank={r.bank.key} q={r.q} sections={r.bank.sections || { [r.q.sec]: { name: area } }}
      extra={<span className="exam-chip wrong">오답 {r.s.w}회</span>} />}
  </details>;
}

const MARKS = ['①', '②', '③', '④'];

// 학습 메일 "오늘 주제 5문제"에서 마지막에 틀린 문제. 같은 문제를 다시 맞히면 목록에서 빠진다
function DailyWrongSection({ rows }: { rows? }) {
  return (
    <section className="weak-section" aria-labelledby="weak-daily">
      <div className="weak-section-head"><h2 id="weak-daily">학습 메일 오답 <small>{rows.length}</small></h2></div>
      <div className="weak-daily">
        {rows.map(r => (!r.question
          // 다른 기기에서 틀린 문제: 이 브라우저에는 본문이 없어 제목과 다시 풀기만 보여 준다
          ? <details key={r.id} className="weak-daily-item">
            <summary>{r.title} <small>{r.theme}</small></summary>
            <p>다른 기기에서 푼 문제라 이 기기에는 문제 내용이 없어요. 다시 풀면 여기에서도 볼 수 있어요.</p>
            <Link className="exam-btn sm" to={`/daily/${r.day}`}>이 주제 다시 풀기</Link>
          </details>
          : <details key={r.id} className="weak-daily-item">
            <summary>{r.question.title} <small>{r.theme}</small></summary>
            {r.question.code && <pre className="daily-code"><code>{r.question.code}</code></pre>}
            <p>{r.question.prompt}</p>
            <p><b>정답 {MARKS[r.question.answer]}</b> {r.question.options[r.question.answer]}</p>
            {r.question.explanation.map((line, i) => <p key={i}>{line}</p>)}
            <Link className="exam-btn sm" to={`/daily/${r.day}`}>이 주제 다시 풀기</Link>
          </details>
        ))}
      </div>
    </section>
  );
}

// 오답노트 맨 아래: 개념을 실무 상황에 적용해 보는 실무형 문제로 이어 준다
function PracticalLink() {
  return <Link to="/web/practical" className="weak-practical">
    <span><b>실무에서는 이렇게 나와요</b><small>실제 코드를 읽고 무엇이 문제인지 찾는 실무형 문제</small></span>
    <span aria-hidden="true">→</span>
  </Link>;
}

function BarRow({ name, pct, meta }: { name?; pct?; meta? }) {
  return <li>
    <span className="weak-bar-name">{name}<small>{meta}</small></span>
    <span className={`weak-bar ${pct < 50 ? 'low' : pct < 80 ? 'mid' : 'high'}`} aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
    <b className="weak-bar-pct">{pct}%</b>
  </li>;
}

function Tile({ k, v, sub, unit }: { k?; v?; sub?; unit? }) {
  return (
    <div className="exam-stat">
      <div className="k">{k}</div>
      <div className="v">{v}<small>{unit}</small></div>
      <div className="admin-sub">{sub}</div>
    </div>
  );
}

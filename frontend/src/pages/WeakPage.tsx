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
        <div className="page-header">
          <Link to="/" className="back-link">← 홈으로</Link>
          <h1>오답노트</h1>

        </div>
        <section className="weak-hero weak-hero--blank">
          <span className="weak-hero-icon" aria-hidden="true">📒</span>
          <b className="weak-hero-title">아직 틀린 문제가 없어요</b>
          <p className="weak-hero-empty">문제를 풀다 틀리면 여기에 자동으로 모여요.</p>
          <Link className="weak-hero-cta" to="/exam">문제 풀러 가기<span aria-hidden="true">→</span></Link>
        </section>
        <PracticalLink />
      </div>
    );
  }

  const worst = s.areas[0];
  const hasExam = s.seen > 0;

  return (
    <div className="fade-in">
      <div className="page-header">
        <Link to="/" className="back-link">← 홈으로</Link>
        <h1>오답노트</h1>

      </div>

      <WrongNote rows={s.wrongs} />

      {daily.length > 0 && <DailyWrongSection rows={daily} />}

      {hasExam && <details className="weak-analysis">
      <summary>학습 분석 보기 <small>정답률, 약한 영역, 문제은행별 진도{s.lastAt ? `, 마지막 풀이 ${fmtDay(s.lastAt)}` : ''}</small></summary>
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

// 문제집 구분 없이 틀린 문제를 한곳에 모은 오답노트. 자격증 CBT처럼 과목으로 거르고, 고른 범위를 바로 다시 푼다.
// 다시 풀기는 '전체 오답 다시 풀기'(/account/retry) 엔진에 거르기 조건(area, open, n)을 넘긴다
function WrongNote({ rows }: { rows? }) {
  const [area, setArea] = useState('all');
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [sort, setSort] = useState('many');
  const areaOf = r => areaName(r.bank, r.q);
  const scoped = rows.filter(r => !onlyOpen || r.s.last === 'w');
  const counts = new Map();
  for (const r of scoped) counts.set(areaOf(r), (counts.get(areaOf(r)) || 0) + 1);
  const areas = [...counts.entries()].sort((x, y) => y[1] - x[1]);
  const pick = area !== 'all' && !counts.has(area) ? 'all' : area;
  const list = scoped.filter(r => pick === 'all' || areaOf(r) === pick)
    .sort(sort === 'many' ? (x, y) => y.s.w - x.s.w || (y.s.at || 0) - (x.s.at || 0) : (x, y) => (y.s.at || 0) - (x.s.at || 0));
  const params = new URLSearchParams();
  if (pick !== 'all') params.set('area', pick);
  if (onlyOpen) params.set('open', '1');
  const retry = n => `/account/retry${params.size || n ? '?' : ''}${[params.toString(), n ? `n=${n}` : ''].filter(Boolean).join('&')}`;

  return <>
    <section className="weak-hero">
      <p className="weak-hero-k">{onlyOpen ? '아직 틀린 상태인 문제' : '한 번이라도 틀린 문제'}{pick !== 'all' && `, ${pick}`}</p>
      <p className="weak-hero-n"><b>{list.length.toLocaleString()}</b>문제</p>
      {list.length > 0
        ? <div className="weak-hero-acts">
          <Link className="weak-hero-cta" to={retry(0)}>{list.length}문제 다시 풀기<span aria-hidden="true">→</span></Link>
          {list.length > 20 && <Link className="weak-hero-sub" to={retry(20)}>20문제만 랜덤</Link>}
        </div>
        : <p className="weak-hero-empty">{rows.length ? '다시 풀 문제를 모두 맞혔어요.' : '아직 틀린 문제가 없어요. 문제를 풀다 틀리면 여기에 모입니다.'}</p>}
    </section>

    {rows.length > 0 && <>
      <div className="weak-tools">
        <div className="weak-chips" role="group" aria-label="과목">
          <button type="button" aria-pressed={pick === 'all'} onClick={() => setArea('all')}>전체 <b>{scoped.length}</b></button>
          {areas.map(([name, n]) => <button key={name} type="button" aria-pressed={pick === name} onClick={() => setArea(name)}>{name} <b>{n}</b></button>)}
        </div>
        <div className="weak-opts">
          <label><input type="checkbox" checked={onlyOpen} onChange={e => setOnlyOpen(e.target.checked)} /> 맞힌 문제 숨기기</label>
          <select value={sort} onChange={e => setSort(e.target.value)} aria-label="정렬">
            <option value="many">많이 틀린 순</option>
            <option value="recent">최근 틀린 순</option>
          </select>
        </div>
      </div>
      <ol className="weak-list">
        {list.map((r, i) => <li key={r.key}>
          <WrongRow r={r} n={i + 1} area={areaOf(r)} />
        </li>)}
      </ol>
    </>}
  </>;
}

// 펼친 문제만 정답과 해설을 그린다(해설 그림, 쿠키에게 묻기는 펼칠 때 불러온다)
function WrongRow({ r, n, area }: { r?; n?; area? }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>
      <span className="weak-qn">{n}</span>
      <span className="weak-qt">{r.q.q}<small>{area}, {r.bank.name}</small></span>
      <span className={`weak-qs ${r.s.last === 'w' ? 'open' : 'done'}`}>{r.s.last === 'w' ? `${r.s.w}회 틀림` : '맞힘'}</span>
    </summary>
    {open && <ReviewCard studyBank={r.bank.key} q={r.q} sections={r.bank.sections || { [r.q.sec]: { name: area } }}
      extra={<span className="exam-chip wrong">오답 {r.s.w}회</span>} />}
  </details>;
}

const MARKS = ['①', '②', '③', '④'];

// 학습 메일 "오늘 주제 5문제"에서 마지막에 틀린 문제. 같은 문제를 다시 맞히면 목록에서 빠진다
function DailyWrongSection({ rows }: { rows? }) {
  return (
    <>
      <div className="section-title">학습 메일 연습 오답 ({rows.length}문제)</div>
      <p className="exam-lede">학습 메일의 오늘의 문제와 "5문제 더 풀기"에서 틀린 문제입니다. 다시 풀어 맞히면 이 목록에서 빠집니다.</p>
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
    </>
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

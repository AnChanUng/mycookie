import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { allQuestions } from '../data/examQuestions';
import { ACCOUNT_BANKS, bankPath } from '../accountRecords';
import { useRecordsVersion } from '../hooks/useExamProgress';
import { dailyWrongRows } from '../dailyPracticeRecords';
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
      if (s.w > 0) bankEver++;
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
          <p>틀린 문제를 모아서 다시 풀 수 있어요.</p>
        </div>
        <div className="empty">
          <div className="empty-icon">📊</div>
          아직 풀이 기록이 없습니다. 문제은행에서 몇 문제만 풀고 오면 약한 영역이 바로 보입니다.
        </div>
        <div className="exam-filters">
          <Link className="exam-btn primary" to="/exam">기업별 기출문제</Link>
          <Link className="exam-btn" to="/ncs">NCS</Link>
        </div>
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
        <p>지금까지 틀린 문제를 모아서 다시 풀어요.</p>
      </div>

      <WrongHero total={s.everWrong} banks={s.banks.filter(b => b.ever > 0)} />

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
        <p className="exam-lede">
          지금 가장 약한 영역은 <b>{worst.name}</b>입니다. {worst.c + worst.w}번 풀어서 정답률 {rate(worst.c, worst.w)}%,
          아직 {worst.open}문제가 틀린 상태입니다.
        </p>
      )}

      <div className="section-title">영역별 정답률 (낮은 순)</div>
      <div className="exam-table-wrap">
        <table className="exam-table admin-table">
          <thead><tr><th>영역</th><th>정답률</th><th>푼 횟수</th><th>틀린 상태</th><th>문제은행</th><th className="admin-barcol">정답률</th></tr></thead>
          <tbody>
            {s.areas.map(a => (
              <tr key={a.name}>
                <td>{a.name}</td>
                <td className="num">{rate(a.c, a.w)}%</td>
                <td className="num">{a.c + a.w}</td>
                <td className="num">{a.open}</td>
                <td className="num">{a.banks.size}</td>
                <td className="admin-barcol"><span className="admin-bar"><i style={{ width: `${rate(a.c, a.w)}%` }} /></span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="exam-note">푼 횟수가 적은 영역은 정답률이 크게 흔들립니다. 5회 이상 푼 영역부터 믿을 만합니다.</p>

      {s.topics.length > 0 && (
        <>
          <div className="section-title">약한 세부 주제</div>
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>주제</th><th>영역</th><th>정답률</th><th>푼 횟수</th></tr></thead>
              <tbody>
                {s.topics.map(t => (
                  <tr key={t.name}>
                    <td>{t.name}</td>
                    <td>{t.area}</td>
                    <td className="num">{rate(t.c, t.w)}%</td>
                    <td className="num">{t.c + t.w}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="exam-note">두 번 이상 푼 주제만 모았습니다. 정답률이 낮은 순서입니다.</p>
        </>
      )}

      <div className="section-title">문제은행별 진도</div>
      <p className="exam-lede">전체 {s.banks.length}개 문제은행 중 {s.banks.filter(b => b.seen).length}개를 풀기 시작했습니다. 아직 시작하지 않은 문제은행도 함께 보여 줍니다.</p>
      <div className="exam-table-wrap">
        <table className="exam-table admin-table">
          <thead><tr><th>문제은행</th><th>푼 문제</th><th className="admin-barcol">진도</th><th>정답률</th><th>틀린 상태</th><th>바로 가기</th></tr></thead>
          <tbody>
            {s.banks.map(b => (
              <tr key={b.key}>
                <td>{b.name}</td>
                <td className="num">{b.seen} / {b.total}</td>
                <td className="admin-barcol"><span className="admin-bar"><i style={{ width: `${Math.round(b.seen / b.total * 100)}%` }} /></span></td>
                <td className="num">{b.seen ? `${b.percent}%` : '–'}</td>
                <td className="num">{b.seen ? b.open : '–'}</td>
                <td><Link className="exam-btn sm" to={b.to}>{!b.seen ? '시작하기' : b.open ? '오답 다시 풀기' : '이어서 풀기'}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </details>}
      <PracticalLink />
    </div>
  );
}

// 틀렸던 문제 전체를 한 번에 다시 풀게 하는 입구. 풀이 엔진은 '전체 오답 다시 풀기'(/account/retry)를 그대로 쓴다
function WrongHero({ total, banks }: { total?; banks? }) {
  return (
    <section className="weak-hero">
      <p className="weak-hero-k">지금까지 틀린 문제</p>
      <p className="weak-hero-n"><b>{total.toLocaleString()}</b>문제</p>
      {total > 0
        ? <Link className="weak-hero-cta" to="/account/retry">틀린 문제 다시 풀기<span aria-hidden="true">→</span></Link>
        : <p className="weak-hero-empty">아직 틀린 문제가 없어요. 문제를 풀다 틀리면 여기에 모입니다.</p>}
      {banks.length > 0 && <ul className="weak-hero-list" aria-label="문제집별 틀린 문제">
        {banks.map(b => <li key={b.key}><Link to={b.to}><span>{b.name}</span><b>{b.ever}</b></Link></li>)}
      </ul>}
    </section>
  );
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
            <summary>{r.question.title} <small>· {r.theme}</small></summary>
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

function Tile({ k, v, sub, unit }: { k?; v?; sub?; unit? }) {
  return (
    <div className="exam-stat">
      <div className="k">{k}</div>
      <div className="v">{v}<small>{unit}</small></div>
      <div className="admin-sub">{sub}</div>
    </div>
  );
}

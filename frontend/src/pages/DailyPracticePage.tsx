import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import api from '../api';
import { DAILY_BANK, dailyItems, mailPick, recordDailyAnswer, recordDailyStat } from '../dailyPracticeRecords';
import { useExamProgress } from '../hooks/useExamProgress';
import './DailyPracticePage.css';

const MARKS = ['①', '②', '③', '④'];

// 점수 문구(5문제 기준)
function scoreMessage(correct, total) {
  if (total > 0 && correct === total) return '모두 맞혔어요. 오늘 주제는 완벽해요!';
  if (correct >= Math.ceil(total * 0.6)) return '잘했어요. 틀린 문제 해설만 한 번 더 읽어 보세요.';
  return '해설을 읽고 다시 풀면 금방 익숙해져요.';
}

// 학습 메일로 들어오는 채점 화면. 메일 본문의 오늘의 문제부터 시작해 같은 주제의 연습 문제 5개로 이어지고, 한 문제씩 풀고 바로 정답과 해설을 본다.
// 메일에서 보기를 누르면 ?pick=번호(1부터)로 들어와 그 보기로 오늘의 문제를 바로 채점한다

// 한 문제의 풀이를 오답노트용 기록과 '내 학습' 기록(로그인하면 계정에도)에 남긴다
function recordItem(save, body, item, ok) {
  recordDailyAnswer(body.day, item.index, body.theme, item.q, ok);
  save(prev => ({ ...prev, stats: recordDailyStat(prev.stats, body.day, item.index, body.theme, item.q.title, ok) }));
}

// 세트별 반응 집계(열었는지, 한 문제라도 답했는지, 끝까지 풀었는지). 개인 정보 없이 횟수만 보내고, 실패해도 풀이에는 영향이 없다
function sendEvent(day, type) {
  api.post(`/daily/${encodeURIComponent(day)}/events`, { type }).catch(() => {});
}

// day가 바뀌면 key로 상태를 통째로 새로 시작한다
export default function DailyPracticePage() {
  const { day } = useParams();
  return <DailyPractice key={day} day={day} />;
}

function DailyPractice({ day }: { day? }) {
  const [params, setParams] = useSearchParams();
  const pickParam = useRef(params.get('pick'));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  // order: 이번 회차에 풀 문제 번호(0부터). 처음엔 전부, "틀린 문제만 다시"를 누르면 틀린 것만
  const [order, setOrder] = useState(null);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(null);
  const [results, setResults] = useState({});
  const [done, setDone] = useState(false);
  const counted = useRef({ open: false, start: false, finish: false, mail: false });
  const countStart = () => { if (!counted.current.start) { counted.current.start = true; sendEvent(day, 'start'); } };
  // 다른 문제집과 같은 기록에 남겨 '내 학습'에 보이고, 로그인해 있으면 계정에도 올라간다
  const { save } = useExamProgress(DAILY_BANK);
  // 문제를 불러온 뒤(비동기) 쓰는 저장 함수와 주소 변경 함수. 바뀌어도 문제를 다시 불러오지 않게 ref로 넘긴다
  const tools = useRef(null);
  useEffect(() => { tools.current = { save, setParams, countStart }; });


  useEffect(() => {
    let stale = false;
    api.get(`/daily/${encodeURIComponent(day)}`)
      .then(({ data: body }) => {
        if (stale) return;
        const items = dailyItems(body);
        setData(body); setOrder(items.map((_, i) => i));
        if (!counted.current.open) { counted.current.open = true; sendEvent(day, 'open'); }
        // 메일에서 고른 보기로 오늘의 문제를 한 번만 채점하고, 새로고침해도 다시 세지 않게 주소에서 pick을 지운다
        const pick = mailPick(pickParam.current, items[0]);
        if (pick !== null && !counted.current.mail) {
          counted.current.mail = true;
          tools.current.countStart();
          const ok = pick === items[0].q.answer;
          recordItem(tools.current.save, body, items[0], ok);
          setResults({ 0: ok });
          setPicked(pick);
        }
        if (pickParam.current !== null) tools.current.setParams(prev => { const next = new URLSearchParams(prev); next.delete('pick'); return next; }, { replace: true });
      })
      .catch(e => { if (!stale) setError(e?.response?.status === 404 ? '이 날짜의 연습 문제를 찾을 수 없어요.' : '문제를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'); });
    return () => { stale = true; };
  }, [day]);

  if (error) return <div className="daily-page fade-in"><p role="alert">{error}</p><Link className="exam-btn sm" to="/">첫 화면으로</Link></div>;
  if (!data || !order) return <div className="daily-page fade-in"><p role="status">문제를 불러오는 중…</p></div>;

  const items = dailyItems(data);
  const total = items.length;
  const current = order[Math.min(step, order.length - 1)];
  const item = items[current];
  const q = item.q;
  const answered = picked !== null;
  const correct = Object.values(results).filter(Boolean).length;
  const wrongIdx = items.map((_, i) => i).filter(i => results[i] === false);

  const choose = i => {
    if (answered) return;
    const ok = i === q.answer;
    setPicked(i);
    setResults(prev => ({ ...prev, [current]: ok }));
    recordItem(save, data, item, ok);
    countStart();
  };
  const next = () => { setStep(step + 1); setPicked(null); };
  const start = list => { setOrder(list); setStep(0); setPicked(null); setDone(false); if (list.length === total) setResults({}); };
  const all = items.map((_, i) => i);

  return <div className="daily-page fade-in">
    <header className="page-header">
      <p className="daily-kicker">오늘 주제, {data.theme}</p>
      <h1>{done ? '결과' : `${step + 1} / ${order.length}번 문제`}</h1>
    </header>

    {!done && <section className="daily-card" aria-live="polite">
      {item.mail && <p className="daily-tag">메일로 받은 오늘의 문제</p>}
      <h2 className="daily-title">{q.title}</h2>
      {q.context && <p className="daily-context">{q.context}</p>}
      {q.code && <pre className="daily-code"><code>{q.code}</code></pre>}
      <p className="daily-prompt">{q.prompt}</p>
      <ul className="daily-options">
        {q.options.map((option, i) => {
          const state = !answered ? '' : i === q.answer ? 'right' : i === picked ? 'wrong' : 'idle';
          return <li key={i}>
            <button type="button" className={`daily-option ${state}`} onClick={() => choose(i)} disabled={answered} aria-pressed={picked === i}>
              <span className="daily-mark">{MARKS[i]}</span>{option}
            </button>
          </li>;
        })}
      </ul>
      {answered && <div className="daily-explain" role="status">
        {/* 해설이 길어도 스크롤 없이 넘어가도록 버튼을 해설 위, 보기 바로 아래에 둔다 */}
        <div className="daily-verdict">
          <strong>{picked === q.answer ? '정답이에요' : `아쉬워요. 정답은 ${MARKS[q.answer]}번`}</strong>
          {step + 1 < order.length
            ? <button type="button" className="exam-btn sm" onClick={next} autoFocus>다음 문제</button>
            : <button type="button" className="exam-btn sm" onClick={() => { setDone(true); if (!counted.current.finish) { counted.current.finish = true; sendEvent(day, 'finish'); } }} autoFocus>결과 보기</button>}
        </div>
        {q.explanation.map((line, i) => <p key={i}>{line}</p>)}
      </div>}
    </section>}

    {done && <section className="daily-card">
      <p className="daily-score"><strong>{correct}</strong> / {total}</p>
      <p>{scoreMessage(correct, total)}</p>
      <ul className="daily-review">
        {items.map((row, i) => <li key={i} className={results[i] === false ? 'wrong' : results[i] ? 'right' : ''}>
          <span aria-hidden="true">{results[i] === false ? '✕' : results[i] ? '○' : '–'}</span> {row.mail ? '[메일] ' : ''}{row.q.title}
        </li>)}
      </ul>
      <div className="daily-actions">
        {wrongIdx.length > 0 && <button type="button" className="exam-btn sm primary" onClick={() => start(wrongIdx)}>틀린 {wrongIdx.length}문제만 다시 풀기</button>}
        <button type="button" className="exam-btn sm" onClick={() => start(all)}>처음부터 다시</button>
        {data.blog?.url && <a className="exam-btn sm" href={data.blog.url} target="_blank" rel="noopener noreferrer">{data.blog.company} 원문 읽기</a>}
        <Link className="exam-btn sm" to="/web/practical">실무형 문제 더 풀기</Link>
        <Link className="exam-btn sm" to="/">첫 화면으로</Link>
      </div>
    </section>}
  </div>;
}

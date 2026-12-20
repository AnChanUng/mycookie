import { useEffect, useState, useSyncExternalStore } from 'react';
import api from '../api';
import { Link } from 'react-router-dom';
import './SpringWritten.css';
import { account, onAccountChange } from '../sync';
import { Attempts, SpringScore, ReviewAction } from './SpringAttempts';

const currentToken = () => account()?.token || '';

const reviewMessages = {
  DISABLED: '지금은 AI 재검토를 사용할 수 없어요.',
  BUSY: '다른 답안을 검토 중이에요. 잠시 후 다시 시도해 주세요.',
  LIMIT: '오늘의 AI 재검토 한도에 도달했어요. 기존 결과를 유지해요.',
  INVALID_EVIDENCE: '답안에서 근거를 확인하지 못해 보류를 유지해요.',
  UNAVAILABLE: 'AI의 응답을 확인할 수 없어 기존 결과를 유지해요.',
  STALE: '저장된 기록이 변경됐어요. 제출 이력을 확인해 주세요.',
};

export default function SpringWrittenPractice() {
  const token = useSyncExternalStore(onAccountChange, currentToken, () => '');
  return <Practice key={token} token={token} />;
}

function Practice({ token }: { token? }) {
  const [save, setSave] = useState(false);
  const [previous, setPrevious] = useState(null);
  const [revision, setRevision] = useState(0);
  const [requestId, setRequestId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/practice/spring-written', { signal: controller.signal })
      .then(({ data }) => setQuestions(data))
      .catch(() => { if (!controller.signal.aborted) setError('문제를 불러오지 못했어요.'); });
    return () => controller.abort();
  }, [reload]);

  const question = questions[index];
  const [reviewEnabled, setReviewEnabled] = useState(false);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [historyNotice, setHistoryNotice] = useState(null);
  const [notice, setNotice] = useState('');
  const [attemptId, setAttemptId] = useState(null);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    api.get('/practice/spring-written/ai-review', { signal: controller.signal })
      .then(({ data }) => setReviewEnabled(data === true))
      .catch(() => setReviewEnabled(false));
    return () => controller.abort();
  }, [token]);

  async function review(entry = null) {
    const target = entry?.id ?? attemptId;
    const grade = entry?.grade ?? result;
    if (busy || !grade?.heldCount || !reviewEnabled) return;
    const notify = (message: string) => {
      if (entry) setHistoryNotice({ id: target, message });
      else setNotice(message);
    };
    setBusy(true);
    setReviewing(entry ? target : 'current');
    setHistoryNotice(null);
    if (!entry || target === attemptId) setNotice('');
    try {
      const { data } = await api.post('/practice/spring-written/' + question.id + '/ai-review',
        { answer: entry?.answer ?? answer, attemptId: target, consent: true },
        { headers: { Authorization: 'Bearer ' + token }, timeout: 12000 });
      if (data.status === 'REVIEWED' || data.status === 'UNCHANGED') {
        if (!entry || target === attemptId) setResult(data.grade);
        if (target) setPrevious(p => p?.id === target ? { ...p, grade: data.grade } : p);
        notify(data.status === 'REVIEWED' ? 'AI로 보류 항목을 다시 채점했어요. 근거와 점수를 확인해 주세요.'
          : '이미 검토했거나 다시 채점할 수 없는 기록이에요.');
      } else {
        notify(reviewMessages[data.status] || reviewMessages.UNAVAILABLE);
      }
    } catch {
      notify('결과를 받지 못해 기존 점수를 표시해요.' + (target ? ' 제출 이력도 확인해 주세요.' : ''));
    } finally {
      if (target) setRevision(r => r + 1);
      setBusy(false);
      setReviewing(null);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || !answer.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const base = '/practice/spring-written/' + question.id;
      if (token && save) {
        const id = requestId || crypto.randomUUID();
        setRequestId(id);
        const { data } = await api.post(base + '/attempts', { answer, id }, { headers: { Authorization: 'Bearer ' + token } });
        setAttemptId(data.id);
        setResult(data.grade);
        setRevision(r => r + 1);
      } else {
        const { data } = await api.post(base + '/grade', { answer });
        setAttemptId(null);
        setResult(data);
      }
    } catch { setError('채점을 마치지 못했어요. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }

  return <main className="sw-page fade-in">
    <header className="page-header">
      <Link to="/web" className="back-link">← 웹 개발</Link>
      <h1>Spring 서술형</h1>
    </header>
    {error && <p role="alert" className="sw-error">{error}</p>}
    {!question && (error
      ? <button type="button" className="exam-btn sm" onClick={() => { setError(''); setReload(reload + 1); }}>다시 불러오기</button>
      : <p role="status" className="sw-muted">문제를 불러오는 중이에요.</p>)}
    {question && <>
      <nav className="sw-picker" aria-label="문제 선택">
        {questions.map((q, i) => <button key={q.id} type="button" className="sw-pick" aria-label={`${i + 1}번 문제`} aria-pressed={i === index} disabled={busy}
          onClick={() => {
            if (i === index) return;
            setPrevious(null); setRequestId(null); setAttemptId(null); setHistoryNotice(null); setIndex(i); setAnswer(''); setResult(null); setError('');
          }}>{i + 1}</button>)}
      </nav>

      <section className="sw-card sw-question" aria-labelledby="sw-title">
        <h2 id="sw-title">{question.title}</h2>
        <p className="sw-prompt">{question.prompt}</p>
      </section>

      {previous && <aside className="sw-card sw-previous">
        <div className="sw-row">
          <strong>이전 답안, <SpringScore grade={previous.grade} /></strong>
          <button type="button" className="exam-btn sm ghost" disabled={busy} onClick={() => setPrevious(null)}>비교 끝내기</button>
        </div>
        <blockquote>{previous.answer}</blockquote>
      </aside>}

      <form className="sw-card sw-answer" onSubmit={submit}>
        <label htmlFor="sw-answer" className="sw-label">내 답안</label>
        <textarea id="sw-answer" maxLength={2000} rows={7} required disabled={busy} value={answer}
          placeholder="핵심 개념, 이유, 예시 순서로 적어 보세요."
          onChange={e => { setRequestId(null); setAttemptId(null); setAnswer(e.target.value); setResult(null); }} />
        <div className="sw-row">
          <span className="sw-count">{answer.length} / 2000</span>
          <button className="exam-btn primary" disabled={busy || !answer.trim()}>{reviewing === 'current' ? 'AI 재검토 중…' : busy ? '채점 중…' : '채점하기'}</button>
        </div>
        {token ? <label className="sw-save"><input type="checkbox" checked={save} disabled={busy}
          onChange={e => setSave(e.target.checked)} /> 답안과 채점 결과를 내 계정에 저장해요(삭제하기 전까지)</label>
          : <p className="sw-muted">로그인하면 답안을 저장하고 이전 점수와 비교할 수 있어요.</p>}
      </form>

      {result && <section className="sw-card sw-result" aria-live="polite">
        <div className="sw-score">
          <p>{result.heldCount ? <SpringScore grade={result} /> : <><strong>{result.score}</strong> / 5점</>}
            {previous && <span className="sw-delta"> (이전 <SpringScore grade={previous.grade} />)</span>}
          </p>
          <div className="sw-bar" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <span key={i} className={i < result.score ? 'on' : i < result.score + result.heldCount ? 'held' : ''} />)}</div>
        </div>
        {result.heldCount > 0 && <p>보류한 항목은 아직 점수에 포함하지 않았어요. 설명을 보완해 다시 제출해 주세요. 관리자에게 자동으로 전송되지는 않아요.</p>}
        {reviewEnabled && result.heldCount > 0 && <ReviewAction saved={!!attemptId}
          disabled={busy} reviewing={reviewing === 'current'} onReview={() => review()} />}
        {notice && <p role="status">{notice}</p>}
        <p className="sw-muted">기준 하나에 1점이에요. 다른 표현으로 쓴 답은 자동 채점이 놓칠 수 있어요.</p>
        <ul className="sw-criteria">{result.items.map(item => <li key={item.criterion} className={item.holdReason ? 'hold' : item.evidence ? 'ok' : 'miss'}>
          <div className="sw-row sw-criterion">
            <span className="sw-mark" aria-label={item.holdReason ? '판단 보류' : item.evidence ? '충족' : '부족'}>{item.holdReason ? '?' : item.evidence ? '✓' : '✕'}</span>
            <span>{item.criterion}{item.aiReviewed && <em className="sw-change">AI 재검토</em>}{previous && <Change item={item} previous={previous} />}</span>
          </div>
          {item.holdReason && <p><b>판단 보류</b> · {item.holdReason}</p>}
          {item.evidence ? <blockquote>{item.evidence}</blockquote> : <p className="sw-hint">{item.hint}</p>}
        </li>)}</ul>
        {result.score < 5 && question.note && <div className="sw-links">
          <a className="exam-btn sm" target="_blank" rel="noreferrer" href={'/web-essentials#web-' + question.note}>관련 웹노트 복습 ↗</a>
        </div>}
      </section>}

      {token && <Attempts key={question.id} revision={revision} token={token} question={question.id}
        busy={busy} onReview={reviewEnabled ? review : undefined} reviewing={reviewing}
        reviewNotice={historyNotice} onDelete={id => {
          if (previous?.id === id) setPrevious(null);
          if (attemptId === id) setAttemptId(null);
          setRequestId(null);
        }} onRewrite={entry => {
          setPrevious(entry);
          setAttemptId(null);
          setAnswer(entry.answer);
          setResult(null);
          setRequestId(null);
          document.querySelector<HTMLElement>('#sw-answer')?.focus();
        }} />}
    </>}
  </main>;
}

function Change({ item, previous }: { item?; previous? }) {
  const old = previous.grade.items.find(other => item.criterion === other.criterion);
  if (!old) return <em className="sw-change">기준 변경</em>;
  if (item.holdReason) return old.holdReason ? null : <em className="sw-change">판단 보류로 변경</em>;
  if (old.holdReason) return <em className="sw-change">보류 해제 · {item.evidence ? '충족' : '미충족'}</em>;
  if (Boolean(old.evidence) === Boolean(item.evidence)) return null;
  return <em className={'sw-change ' + (item.evidence ? 'up' : 'down')}>{item.evidence ? '새로 충족' : '다시 확인'}</em>;
}

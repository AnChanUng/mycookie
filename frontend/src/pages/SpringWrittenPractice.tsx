import { useEffect, useState, useSyncExternalStore } from 'react';
import api from '../api';
import { Link } from 'react-router-dom';
import './SpringWritten.css';
import { account, onAccountChange } from '../sync';
import { Attempts } from './SpringAttempts';

const currentToken = () => account()?.token || '';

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
  async function submit(event) {
    event.preventDefault();
    if (busy || !answer.trim()) return;
    setBusy(true);
    setError('');
    try {
      const base = '/practice/spring-written/' + question.id;
      if (token && save) {
        const id = requestId || crypto.randomUUID();
        setRequestId(id);
        const { data } = await api.post(base + '/attempts', { answer, id }, { headers: { Authorization: 'Bearer ' + token } });
        setResult(data.grade);
        setRevision(r => r + 1);
      } else {
        const { data } = await api.post(base + '/grade', { answer });
        setResult(data);
      }
    } catch { setError('채점을 마치지 못했어요. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }

  return <main className="sw-page fade-in">
    <header className="page-header">
      <Link to="/web" className="back-link">← 웹 개발</Link>
      <h1>Spring 서술형</h1>
      <p>개념을 내 말로 설명하면 채점 기준별로 5점 만점 피드백을 받아요.</p>
    </header>
    {error && <p role="alert" className="sw-error">{error}</p>}
    {!question && (error
      ? <button type="button" className="exam-btn sm" onClick={() => { setError(''); setReload(reload + 1); }}>다시 불러오기</button>
      : <p role="status" className="sw-muted">문제를 불러오는 중이에요.</p>)}
    {question && <>
      <nav className="sw-picker" aria-label="문제 선택">
        {questions.map((q, i) => <button key={q.id} type="button" className="sw-pick" aria-pressed={i === index} disabled={busy}
          onClick={() => {
            if (i === index) return;
            setPrevious(null); setRequestId(null); setIndex(i); setAnswer(''); setResult(null); setError('');
          }}><span className="sw-pick-num">{i + 1}</span>{q.title}</button>)}
      </nav>

      <section className="sw-card sw-question" aria-labelledby="sw-title">
        <p className="sw-kicker">문제 {index + 1} / {questions.length}</p>
        <h2 id="sw-title">{question.title}</h2>
        <p className="sw-prompt">{question.prompt}</p>
      </section>

      {previous && <aside className="sw-card sw-previous">
        <div className="sw-row">
          <strong>이전 답안, {previous.grade.score} / 5점</strong>
          <button type="button" className="exam-btn sm ghost" disabled={busy} onClick={() => setPrevious(null)}>비교 끝내기</button>
        </div>
        <blockquote>{previous.answer}</blockquote>
      </aside>}

      <form className="sw-card sw-answer" onSubmit={submit}>
        <label htmlFor="sw-answer" className="sw-label">내 답안</label>
        <textarea id="sw-answer" maxLength={2000} rows={7} required disabled={busy} value={answer}
          placeholder="핵심 개념, 이유, 예시 순서로 적어 보세요."
          onChange={e => { setRequestId(null); setAnswer(e.target.value); setResult(null); }} />
        <div className="sw-row">
          <span className="sw-count">{answer.length} / 2000</span>
          <button className="exam-btn primary" disabled={busy || !answer.trim()}>{busy ? '채점 중…' : '채점하기'}</button>
        </div>
        {token ? <label className="sw-save"><input type="checkbox" checked={save} disabled={busy}
          onChange={e => setSave(e.target.checked)} /> 답안과 채점 결과를 내 계정에 저장해요(삭제하기 전까지)</label>
          : <p className="sw-muted">로그인하면 답안을 저장하고 이전 점수와 비교할 수 있어요.</p>}
      </form>

      {result && <section className="sw-card sw-result" aria-live="polite">
        <div className="sw-score">
          <p><strong>{result.score}</strong> / 5점{previous && <span className="sw-delta"> (이전 {previous.grade.score}점)</span>}</p>
          <div className="sw-bar" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <span key={i} className={i < result.score ? 'on' : ''} />)}</div>
        </div>
        <p className="sw-muted">기준 하나에 1점이에요. 다른 표현으로 쓴 답은 자동 채점이 놓칠 수 있어요.</p>
        <ul className="sw-criteria">{result.items.map(item => <li key={item.criterion} className={item.evidence ? 'ok' : 'miss'}>
          <div className="sw-row sw-criterion">
            <span className="sw-mark" aria-label={item.evidence ? '충족' : '부족'}>{item.evidence ? '✓' : '✕'}</span>
            <span>{item.criterion}{previous && <Change item={item} previous={previous} />}</span>
          </div>
          {item.evidence ? <blockquote>{item.evidence}</blockquote> : <p className="sw-hint">{item.hint}</p>}
        </li>)}</ul>
        <div className="sw-links">
          {result.score < 5 && question.note && <a className="exam-btn sm" target="_blank" rel="noreferrer"
            href={'/web-essentials#web-' + question.note}>관련 웹노트 복습 ↗</a>}
          <a className="exam-btn sm" target="_blank" rel="noreferrer" href={question.url}>Spring 공식 설명 ↗</a>
        </div>
        <p className="sw-source">출처: {question.source.replace(/\s*·\s*/g, ', ')}</p>
      </section>}

      {token && <Attempts key={question.id} revision={revision} token={token} question={question.id}
        busy={busy} onDelete={id => {
          if (previous?.id === id) setPrevious(null);
          setRequestId(null);
        }} onRewrite={entry => {
          setPrevious(entry);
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
  if (Boolean(old.evidence) === Boolean(item.evidence)) return null;
  return <em className={'sw-change ' + (item.evidence ? 'up' : 'down')}>{item.evidence ? '새로 충족' : '다시 확인'}</em>;
}

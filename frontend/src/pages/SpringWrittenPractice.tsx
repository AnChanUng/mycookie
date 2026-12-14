import { useEffect, useState, useSyncExternalStore } from 'react';
import api from '../api';
import './ArchitecturePractice.css';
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

  return <main className="architecture-practice fade-in">
    <h1>Spring 서술형 연습</h1>
    {error && <p role="alert">{error}</p>}
    {!question && (error
      ? <button onClick={() => { setError(''); setReload(reload + 1); }}>다시 불러오기</button>
      : <p>문제를 불러오는 중이에요.</p>)}
    {question && <>
      <label>문제 선택 <select disabled={busy} value={index} onChange={e => {
        setPrevious(null); setRequestId(null); setIndex(Number(e.target.value)); setAnswer(''); setResult(null); setError('');
      }}>{questions.map((q, i) => <option key={q.id} value={i}>{q.title}</option>)}</select></label>
      <h2>{question.title}</h2><p>{question.prompt}</p>
      {previous && <aside className="architecture-scenario">
        <strong>이전 답안, {previous.grade.score}/5점</strong>
        <blockquote>{previous.answer}</blockquote>
        <button disabled={busy} onClick={() => setPrevious(null)}>비교 종료</button>
      </aside>}
      <form className="architecture-answer" onSubmit={submit}>
        <label>내 답안<textarea maxLength={2000} rows={6} required disabled={busy} value={answer}
          onChange={e => { setRequestId(null); setAnswer(e.target.value); setResult(null); }} /></label>
        {token ? <label><input type="checkbox" checked={save} disabled={busy}
          onChange={e => setSave(e.target.checked)} /> 답안 원문과 채점 결과를 내 계정에 삭제할 때까지 저장</label>
          : <p>로그인하면 답안을 저장하고 이전 점수와 비교할 수 있어요.</p>}
        <button className="exam-btn" disabled={busy || !answer.trim()}>{busy ? '채점 중…' : '연습 점수 확인'}</button>
      </form>
      {result && <section aria-live="polite">
        <h2>{previous && <>{previous.grade.score}점 → </>}{result.score} / 5점</h2>
        <p>항목당 1점입니다. 다른 표현으로 쓴 답은 자동 채점에서 놓칠 수 있어요.</p>
        <ul>{result.items.map(item => <li key={item.criterion}>
          <strong>{item.evidence ? '1점' : '0점'}</strong>, {item.criterion}
          {previous && <Change item={item} previous={previous} />}
          {item.evidence ? <blockquote>{item.evidence}</blockquote> : <p>{item.hint}</p>}
        </li>)}</ul>
        {result.score < 5 && question.note && <p><a target="_blank" rel="noreferrer"
          href={'/web-essentials#web-' + question.note}>관련 웹노트 복습하기 ↗</a></p>}
        <p>{question.source.replace(/\s*·\s*/g, ', ')}, <a target="_blank" rel="noreferrer" href={question.url}>Spring 공식 설명 읽기</a></p>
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
          document.querySelector<HTMLElement>('.architecture-answer textarea')?.focus();
        }} />}
    </>}
  </main>;
}

function Change({ item, previous }: { item?; previous? }) {
  const old = previous.grade.items.find(other => item.criterion === other.criterion);
  if (!old) return <strong> (기준 변경)</strong>;
  if (Boolean(old.evidence) === Boolean(item.evidence)) return null;
  return <strong>{item.evidence ? ' (새로 충족)' : ' (다시 확인)'}</strong>;
}

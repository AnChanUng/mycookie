import { useEffect, useState } from 'react';
import api from '../api';
import './ArchitecturePractice.css';

export default function SpringWrittenPractice() {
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
      const { data } = await api.post('/practice/spring-written/' + question.id + '/grade', { answer });
      setResult(data);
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
        setIndex(Number(e.target.value)); setAnswer(''); setResult(null); setError('');
      }}>{questions.map((q, i) => <option key={q.id} value={i}>{q.title}</option>)}</select></label>
      <h2>{question.title}</h2><p>{question.prompt}</p>
      <form className="architecture-answer" onSubmit={submit}>
        <label>내 답안<textarea maxLength={2000} rows={6} required disabled={busy} value={answer}
          onChange={e => { setAnswer(e.target.value); setResult(null); }} /></label>
        <button disabled={busy || !answer.trim()}>{busy ? '채점 중…' : '연습 점수 확인'}</button>
      </form>
      {result && <section aria-live="polite">
        <h2>{result.score} / 5점</h2>
        <p>항목당 1점입니다. 다른 표현으로 쓴 답은 자동 채점에서 놓칠 수 있어요.</p>
        <ul>{result.items.map(item => <li key={item.criterion}>
          <strong>{item.evidence ? '1점' : '0점'}</strong>, {item.criterion}
          {item.evidence ? <blockquote>{item.evidence}</blockquote> : <p>{item.hint}</p>}
        </li>)}</ul>
        {result.score < 5 && question.note && <p><a target="_blank" rel="noreferrer"
          href={'/web-essentials#' + question.note}>관련 웹노트 복습하기 ↗</a></p>}
        <p>{question.source.replace(/\s*·\s*/g, ', ')}, <a target="_blank" rel="noreferrer" href={question.url}>Spring 공식 설명 읽기</a></p>
      </section>}
    </>}
  </main>;
}

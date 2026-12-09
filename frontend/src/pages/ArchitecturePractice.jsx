import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api';
import { account, onAccountChange } from '../sync';
import './ArchitecturePractice.css';

const base = '/practice/architecture';
const route = '/web/practical/architecture';
const currentToken = () => account()?.token || '';

function loadDraft(key) {
  try { return JSON.parse(sessionStorage.getItem(key)) || {}; }
  catch { return {}; }
}

function AnswerForm({ question, token }) {
  const user = account();
  const owner = user?.id != null ? 'id:' + user.id : 'nickname:' + (user?.nickname || '');
  const key = 'architecture:' + owner + ':' + question.id + ':' + question.version;
  const [draft, setDraft] = useState(() => loadDraft(key));
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const answer = draft.answer || '';

  function save(next) {
    setDraft(next);
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* Storage can be disabled. */ }
  }

  useEffect(() => {
    if (!token || !draft.requestId || busy || (receipt && receipt.status !== 'pending')) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(base + '/submissions/' + draft.requestId, {
          headers: { Authorization: 'Bearer ' + token }, signal: controller.signal
        });
        setReceipt(data);
        setMessage('');
      } catch (error) {
        if (!controller.signal.aborted && error.response?.status !== 404) setMessage('결과를 조회하지 못했어요. 다시 확인해 주세요.');
      }
    }, receipt?.status === 'pending' ? 3000 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [token, draft.requestId, busy, receipt, refresh]);

  async function send() {
    if (busy || !token || !answer.trim()) return;
    const requestId = draft.requestId || crypto.randomUUID();
    save({ answer, requestId });
    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post(base + '/questions/' + question.id + '/submissions',
        { requestId, version: question.version, answer },
        { headers: { Authorization: 'Bearer ' + token }, timeout: 35000 });
      setReceipt(data);
    } catch (error) {
      setMessage(error.response?.data?.error || '연결을 확인해 주세요. 같은 답안으로 다시 제출하면 기존 접수 결과를 확인합니다.');
    } finally { setBusy(false); }
  }

  function edit(value) {
    save({ answer: value });
    setReceipt(null);
    setMessage('');
  }

  return <section className="architecture-answer">
    <h2>내 답안</h2>
    {token ? <>
      <label htmlFor="design-answer">{question.answerFields.join(' · ')}</label>
      <textarea id="design-answer" value={answer} maxLength={4000} rows={8} disabled={busy || receipt?.status === 'pending'}
        onChange={e => edit(e.target.value)} />
      <small>{answer.length.toLocaleString()} / 4,000자 · 채점 시 답안이 Gemini로 전송됩니다.</small>
      <div className="exam-actions">
        {(!receipt || receipt.status === 'pending') && <button className="exam-btn primary" disabled={busy || !answer.trim() || receipt?.status === 'pending'} onClick={send}>
          {busy || receipt?.status === 'pending' ? '채점 중…' : '답안 제출하고 채점받기'}
        </button>}
        {(receipt?.status === 'failed' || receipt?.status === 'unconfirmed') &&
          <button className="exam-btn" onClick={() => edit(answer)}>새 시도로 다시 풀기</button>}
        {message && draft.requestId && <button className="exam-btn" onClick={() => setRefresh(n => n + 1)}>접수 결과 확인</button>}
      </div>
      <div role="status">{message || (receipt?.status === 'failed' || receipt?.status === 'unconfirmed'
        ? '점수를 확정할 수 없어요. 답안을 확인한 뒤 새 시도로 제출할 수 있어요.' : '')}</div>
      {receipt?.status === 'complete' && <section aria-label="채점 결과">
        <h2>채점 결과 · {receipt.result.score} / {receipt.result.outOf}점</h2>
        <ol>{receipt.result.items.map(item => <li key={item.number}>
          <strong>{item.met ? '충족' : '미충족'}</strong> · {question.criteria[item.number - 1]}
          {item.met ? <blockquote>{item.quote}</blockquote> : question.followUpQuestions?.[item.number - 1] && (
            <p className="architecture-follow-up"><strong>다시 생각해 보기</strong> {question.followUpQuestions[item.number - 1]}</p>
          )}
        </li>)}</ol>
      </section>}
    </> : <Link className="exam-btn primary" to="/account">로그인하고 답안 작성하기</Link>}
  </section>;
}

export default function ArchitecturePractice() {
  const { id } = useParams();
  const token = useSyncExternalStore(onAccountChange, currentToken);
  const [questions, setQuestions] = useState(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get(base + '/questions', { signal: controller.signal, timeout: 20000 })
      .then(({ data }) => setQuestions(data))
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [reload]);
  const question = questions?.find(q => q.id === id);
  return <div className="architecture-practice fade-in">
    <Link to={id ? route : '/web/practical'}>← {id ? '설계 문제 목록' : '실무형 문제'}</Link>
    <h1>{question?.title || '아키텍처 설계 주관식'}</h1>
    {error ? <p role="alert">문제를 불러오지 못했어요. <button className="exam-btn" onClick={() => { setError(false); setReload(n => n + 1); }}>다시 불러오기</button></p>
      : !questions ? <p role="status">문제를 불러오는 중…</p>
      : !id ? <ul className="architecture-list">{questions.map(q => <li key={q.id}><Link to={route + '/' + q.id}>{q.title}</Link></li>)}</ul>
      : !question ? <p>해당 설계 문제를 찾을 수 없어요.</p>
      : <><p className="architecture-scenario">{question.scenario}</p>
        <h2>평가 기준</h2><ol>{question.criteria.map(c => <li key={c}>{c}</li>)}</ol>
        <AnswerForm key={question.id + ':' + token} question={question} token={token} />
      </>}
  </div>;
}

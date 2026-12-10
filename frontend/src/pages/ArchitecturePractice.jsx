import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import api from '../api';
import { account, onAccountChange } from '../sync';
import './ArchitecturePractice.css';

const base = '/practice/architecture';
const route = '/web/practical/architecture';
const currentToken = () => account()?.token || '';

const sentences = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('ko', { granularity: 'sentence' }) : null;

function EvidenceQuote({ answer, quote }) {
  let context = '';
  const start = quote && typeof answer === 'string' ? answer.indexOf(quote) : -1;
  // Receipts contain the quote text without offsets. Repeated matches have no reliable context.
  if (start > 0 && start === answer.lastIndexOf(quote)) {
    const segments = sentences?.segment(answer);
    const current = segments?.containing(start);
    const previous = current?.index > 0 ? segments.containing(current.index - 1) : null;
    context = answer.slice(previous?.index ?? 0, start).trim();
  }
  return <>
    {context && <details className="architecture-quote-context">
      <summary>앞 문맥 보기</summary>
      <p>{context}</p>
    </details>}
    <blockquote>{quote}</blockquote>
  </>;
}

function loadDraft(key) {
  try { return JSON.parse(sessionStorage.getItem(key)) || {}; }
  catch { return {}; }
}

function History({ token, questions }) {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api.get(base + '/history', { params: { page }, headers: { Authorization: 'Bearer ' + token }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setRows(data); })
      .catch(() => { if (!controller.signal.aborted) setError('제출 이력을 불러오지 못했어요.'); });
    return () => controller.abort();
  }, [token, page, revision]);

  function changePage(next) { setError(''); setRows(null); setPage(next); setRevision(n => n + 1); }
  async function remove(id) {
    if (!window.confirm('이 답안 원문과 채점 결과를 삭제할까요?')) return;
    try {
      await api.delete(base + '/history/' + id, { headers: { Authorization: 'Bearer ' + token } });
      changePage(rows.length === 1 && page > 0 ? page - 1 : page);
    } catch { setError('삭제 결과를 확인하지 못했어요. 목록을 다시 확인해 주세요.'); }
  }
  return <section><h2>내가 푼 설계 문제</h2>
    {error && <p role="alert">{error} <button onClick={() => changePage(page)}>다시 확인</button></p>}
    {rows === null ? !error && <p role="status">이력을 불러오는 중…</p>
      : rows.length === 0 ? <p>{page ? '마지막 페이지입니다.' : '채점 전에 이력 저장을 선택한 답안이 여기에 표시됩니다.'}</p>
      : <ul>{rows.map(row => <li key={row.id}>
        <Link to={route + '/' + row.question + '?attempt=' + row.id}>{questions.find(q => q.id === row.question)?.title || row.question}
          {' · '}{new Date(row.submittedAt).toLocaleString()}</Link>{' '}
        <button onClick={() => remove(row.id)}>삭제</button>
      </li>)}</ul>}
    {page > 0 && <button onClick={() => changePage(page - 1)}>이전</button>}
    {rows?.length === 20 && <button onClick={() => changePage(page + 1)}>다음</button>}
  </section>;
}

function SavedAttempt({ question, token, attempt }) {
  const [previous, setPrevious] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get(base + '/history/' + encodeURIComponent(attempt), { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) {
        if (data.question === question.id) setPrevious(data);
        else setError(true);
      } })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt, question.id, token]);
  if (error) return <p role="alert">저장된 답안을 열 수 없어요. 설계 문제 목록에서 다시 확인해 주세요.</p>;
  if (!previous) return <p role="status">이전 답안을 불러오는 중…</p>;
  const sameVersion = previous.version === question.version;
  return <><section><h2>이전 답안 · {previous.result.score} / {previous.result.outOf}점</h2>
    <blockquote>{previous.answer}</blockquote>
    <ol>{previous.result.items.map(item => <li key={item.number}>
      {sameVersion ? question.criteria[item.number - 1] : '기준 ' + item.number} · {item.met ? '충족' : '미충족'}
      {item.met && <EvidenceQuote answer={previous.answer} quote={item.quote} /> }
    </li>)}</ol></section>
    {sameVersion ? <AnswerForm question={question} token={token} previous={previous} attempt={attempt} />
      : <p>문항 버전이 바뀌어 직접 비교가 어렵습니다. <Link to={route + '/' + question.id}>현재 문항 풀기</Link></p>}</>;
}

function AnswerForm({ question, token, previous, attempt }) {
  const user = account();
  const owner = user?.id != null ? 'id:' + user.id : 'nickname:' + (user?.nickname || '');
  const key = 'architecture:' + owner + ':' + question.id + ':' + question.version + (attempt ? ':' + attempt : '');
  const [draft, setDraft] = useState(() => loadDraft(key));
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const answer = draft.answer ?? previous?.answer ?? '';
  const keepAnswer = draft.keepAnswer ?? false;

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
    save({ answer, requestId, keepAnswer });
    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post(base + '/questions/' + question.id + '/submissions',
        { requestId, version: question.version, answer, keepAnswer },
        { headers: { Authorization: 'Bearer ' + token }, timeout: 35000 });
      setReceipt(data);
    } catch (error) {
      setMessage(error.response?.data?.error || '연결을 확인해 주세요. 같은 답안으로 다시 제출하면 기존 접수 결과를 확인합니다.');
    } finally { setBusy(false); }
  }

  function edit(value) {
    save({ answer: value, keepAnswer });
    setReceipt(null);
    setMessage('');
  }

  return <section className="architecture-answer">
    <h2>{previous ? '답안 고쳐 쓰기' : '내 답안'}</h2>
    {token ? <>
      <label htmlFor="design-answer">{question.answerFields.join(' · ')}</label>
      <textarea id="design-answer" value={answer} maxLength={4000} rows={8} disabled={busy || receipt?.status === 'pending'}
        onChange={e => edit(e.target.value)} />
      <small>{answer.length.toLocaleString()} / 4,000자 · 채점 시 답안이 Gemini로 전송됩니다.</small>
      <label><input type="checkbox" checked={keepAnswer} disabled={busy || !!draft.requestId}
        onChange={e => save({ ...draft, keepAnswer: e.target.checked })} /> 내 제출 이력에 원문과 결과 저장</label>
      <small>선택한 답안은 다른 기기에서도 열 수 있으며, 직접 삭제하거나 탈퇴할 때까지 보관합니다.</small>
      <div className="exam-actions">
        {(!receipt || receipt.status === 'pending') && <button className="exam-btn primary" disabled={busy || !answer.trim() || receipt?.status === 'pending'} onClick={send}>
          {busy || receipt?.status === 'pending' ? '채점 중…' : '답안 제출하고 채점받기'}
        </button>}
        {(['failed', 'unconfirmed', 'deleted'].includes(receipt?.status)) &&
          <button className="exam-btn" onClick={() => edit(answer)}>새 시도로 다시 풀기</button>}
        {message && draft.requestId && <button className="exam-btn" onClick={() => setRefresh(n => n + 1)}>접수 결과 확인</button>}
      </div>
      <div role="status">{message || (receipt?.status === 'failed' || receipt?.status === 'unconfirmed'
        ? '점수를 확정할 수 없어요. 답안을 확인한 뒤 새 시도로 제출할 수 있어요.' : '')}</div>
      {receipt?.status === 'complete' && <section aria-label="채점 결과">
        <h2>채점 결과 · {receipt.result.score} / {receipt.result.outOf}점</h2>
        <ol>{receipt.result.items.map(item => <li key={item.number}>
          <strong>{item.met ? '충족' : '미충족'}</strong> · {question.criteria[item.number - 1]}
          {previous && <p>이전 답안과 비교 · {previous.result.items.find(old => old.number === item.number)?.met === item.met ? '유지' : item.met ? '미충족 → 충족' : '충족 → 미충족'}</p>}
          {item.met ? <EvidenceQuote answer={answer} quote={item.quote} /> : question.followUpQuestions?.[item.number - 1] && (
            <p className="architecture-follow-up"><strong>다시 생각해 보기</strong> {question.followUpQuestions[item.number - 1]}</p>
          )}
        </li>)}</ol>
      </section>}
    </> : <Link className="exam-btn primary" to="/account">로그인하고 답안 작성하기</Link>}
  </section>;
}

export default function ArchitecturePractice() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const attempt = params.get('attempt');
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
      : !id ? <><ul className="architecture-list">{questions.map(q => <li key={q.id}><Link to={route + '/' + q.id}>{q.title}</Link></li>)}</ul>{token && <History key={token} token={token} questions={questions} />}</>
      : !question ? <p>해당 설계 문제를 찾을 수 없어요.</p>
      : <><p className="architecture-scenario">{question.scenario}</p>
        <h2>평가 기준</h2><ol>{question.criteria.map(c => <li key={c}>{c}</li>)}</ol>
        {attempt && token ? <SavedAttempt key={[question.id, attempt, token].join(':')} question={question} attempt={attempt} token={token} />
          : <AnswerForm key={question.id + ':' + token} question={question} token={token} />}
      </>}
  </div>;
}

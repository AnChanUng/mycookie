import { useEffect, useState, useSyncExternalStore } from 'react';
import api from '../api';
import './SpringWritten.css';
import { account, onAccountChange } from '../sync';

const root = '/practice/spring-written';
const currentToken = () => account()?.token || '';
const requestOptions = token => ({ headers: { Authorization: 'Bearer ' + token } });
const labels = { saved: '저장됨', pending: '검수 대기', confirmed: '오판 확인', upheld: '기존 판정 유지' };

export function SpringScore({ grade }) {
  return grade.heldCount
    ? <>확인된 {grade.score}점 · {grade.heldCount}개 판단 보류</>
    : <>{grade.score}/5점</>;
}

export function ReviewAction({ saved, disabled, reviewing, onReview }) {
  return <div className="sw-ai-review">
    <p>아래 버튼을 누르면 문제와 보류 기준, 답안 전체를 Google Gemini에 보내는 데 동의하게 돼요. 개인정보는 입력하지 마세요.
      {saved && ' 이 기록의 보류 항목만 갱신하고 확정한 점수는 유지해요.'}</p>
    <button type="button" className="exam-btn sm primary" disabled={disabled} onClick={onReview}>
      {reviewing ? '검토 중…' : '동의하고 보류 항목 AI 재검토'}
    </button>
  </div>;
}

export function ReviewQueue() {
  const [open, setOpen] = useState(false);
  const token = useSyncExternalStore(onAccountChange, currentToken, () => '');
  return <details className="admin-public-metrics admin-review-queue" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Spring 서술형 오판 검수</summary>
    {open && token && <Attempts key={token} token={token} admin />}
  </details>;
}

export function Attempts({ token, question, busy, onReview, reviewing, reviewNotice, onRewrite, onDelete, revision = 0, admin = false }: { token?; question?; busy?; onReview?; reviewing?; reviewNotice?; onRewrite?; onDelete?; revision?; admin? }) {
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const path = admin ? '/reports' : '/' + question + '/attempts';

  useEffect(() => {
    const controller = new AbortController();
    api.get(root + path, { ...requestOptions(token), params: { page }, signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setData(data);
        setError('');
      })
      .catch(() => { if (!controller.signal.aborted) setError('목록을 불러오지 못했어요.'); });
    return () => controller.abort();
  // revision은 새 답안을 저장했을 때 바뀐다. 목록만 다시 읽어 작성 중인 신고 사유 입력을 지우지 않는다
  }, [path, token, page, reload, revision]);

  function refresh(next = 0) {
    setData(null);
    setPage(next);
    setReload(r => r + 1);
  }

  async function change(entry, action, text?) {
    setSaving(true);
    try {
      const options = requestOptions(token);
      if (action === 'delete') {
        if (!window.confirm('저장한 답안과 관련 신고, 검수 기록을 삭제할까요?')) return;
        await api.delete(root + '/attempts/' + entry.id, options);
        onDelete(entry.id);
      } else if (admin) {
        await api.post(root + '/reports/' + entry.id, { decision: action, text }, options);
      } else {
        await api.post(root + '/attempts/' + entry.id + '/report', { text }, options);
      }
      refresh();
    } catch { setError('처리하지 못했어요. 최신 목록을 확인하고 다시 시도해 주세요.'); }
    finally { setSaving(false); }
  }

  // 학생 화면은 저장한 답안이 있을 때만 이력을 보여 준다. 목록은 새 답안을 저장하면 다시 읽는다
  if (!admin && !error && !data?.items.length && page === 0) return null;
  return <section className="sw-attempts">
    <div className="sw-row">
      <h2>{admin ? '검수 대기 목록' : '내 제출 이력'}</h2>
      {admin && <button type="button" className="exam-btn sm" disabled={saving} onClick={() => refresh()}>새로고침</button>}
    </div>
    {error && <p role="alert" className="sw-error">{error}</p>}
    {admin && data?.items.length === 0 && <p className="sw-muted">대기 중인 신고가 없어요.</p>}
    {data?.items.map(entry => <details key={entry.id} className="sw-attempt">
      <summary>{new Date(entry.created).toLocaleString()}, <SpringScore grade={entry.grade} />, {labels[entry.status]}</summary>
      <p>{entry.prompt}</p>
      <blockquote>{entry.answer}</blockquote>
      <ul>{entry.grade.items.map(i => <li key={i.criterion}>{i.holdReason ? '판단 보류' : i.evidence ? '1점' : '0점'}, {i.criterion}{i.aiReviewed && <em className="sw-change">AI 재검토</em>}
        {i.holdReason && <p>{i.holdReason}</p>}
        {i.evidence && <blockquote>{i.evidence}</blockquote>}</li>)}</ul>
      {!admin && onReview && entry.status === 'saved' && entry.grade.heldCount > 0 &&
        <ReviewAction saved disabled={busy || saving} reviewing={reviewing === entry.id} onReview={() => onReview(entry)} />}
      {reviewNotice?.id === entry.id && <p role="status">{reviewNotice.message}</p>}
      {entry.reason && <p>신고 사유: {entry.reason}</p>}
      {entry.review && <p>검수 의견: {entry.review}</p>}
      {!admin && <div className="sw-links">
        <button type="button" className="exam-btn sm primary" disabled={busy || saving} onClick={() => onRewrite(entry)}>고쳐 쓰고 비교하기</button>
        <button type="button" className="exam-btn sm ghost" disabled={busy || saving} onClick={() => change(entry, 'delete')}>기록 삭제</button>
      </div>}
      {(admin || entry.status === 'saved') && <form className="sw-report" onSubmit={e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        change(entry, form.get('decision') || 'report', form.get('comment'));
      }}>
        {admin ? <label>검수 판정 <select name="decision" required defaultValue="">
          <option value="" disabled>선택</option><option value="confirmed">오판 확인</option>
          <option value="upheld">기존 판정 유지</option></select></label>
          : <p>신고하면 관리자에게 이 답안과 채점 결과, 사유가 공유됩니다. 개인정보는 입력하지 마세요.</p>}
        <label>{admin ? '학생에게 보일 검수 의견' : '오판으로 생각한 항목과 이유'}
          <textarea required name="comment" maxLength={500} /></label>
        <button className="exam-btn sm" disabled={busy || saving}>{admin ? '검수 완료' : '오판 신고'}</button>
      </form>}
    </details>)}
    {(page > 0 || data?.more) && <div className="sw-links">
      {page > 0 && <button type="button" className="exam-btn sm" disabled={saving || busy} onClick={() => refresh(page - 1)}>이전</button>}
      {data?.more && <button type="button" className="exam-btn sm" disabled={saving || busy} onClick={() => refresh(page + 1)}>다음</button>}
    </div>}
  </section>;
}

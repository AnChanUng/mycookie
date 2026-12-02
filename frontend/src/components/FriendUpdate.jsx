import { useEffect, useId, useRef, useState } from 'react';
import api from '../api';
import { loadKakaoShare } from './kakaoUpdateShare';

const kakaoKey = import.meta.env.VITE_KAKAO_JS_KEY;

export default function FriendUpdate({ token, onBack, onClose }) {
  const id = useId();
  const [days, setDays] = useState(30);
  const [depth, setDepth] = useState('LIGHT');
  const [draft, setDraft] = useState(null);
  const [text, setText] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [kakao, setKakao] = useState(null);
  const request = useRef(null);
  const period = useRef(null);
  const editor = useRef(null);
  const message = text.trim();

  useEffect(() => {
    period.current?.focus();
    return () => request.current?.abort();
  }, []);

  useEffect(() => {
    if (!kakaoKey) return;
    let active = true;
    loadKakaoShare(kakaoKey).then(sdk => {
      if (active) setKakao(sdk);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (draft) editor.current?.focus();
  }, [draft]);

  function resetDraft() {
    setDraft(null);
    setText('');
    setNotice('');
  }

  async function run(method) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setNotice('');
    try {
      const { data } = await api.request({
        method, url: '/chatbot/friend-update', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token },
        data: method === 'post' ? { days, depth } : undefined,
      });
      if (controller.signal.aborted) return;
      if (method === 'delete') {
        resetDraft();
        setConfirmClear(false);
        setNotice('저장된 근황용 주제를 모두 삭제했어요.');
        period.current?.focus();
      } else {
        setDraft(data);
        setText(data.text);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setNotice(error.response?.status === 401
          ? '다시 로그인한 뒤 시도해 주세요.'
          : '요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setNotice('복사했어요. 카카오톡 대화창에 붙여넣을 수 있어요.');
    } catch {
      editor.current?.focus();
      editor.current?.select();
      setNotice('선택한 문장을 직접 복사해 주세요.');
    }
  }

  async function share() {
    setNotice('');
    try {
      await navigator.share({ text: message });
    } catch (error) {
      if (error.name !== 'AbortError') setNotice('기기 공유를 열지 못했어요. 복사를 이용해 주세요.');
    }
  }

  function shareToKakao() {
    setNotice('');
    try {
      const home = new URL('/', window.location.origin).href;
      kakao.Share.sendDefault({ objectType: 'text', text: message, link: { webUrl: home, mobileWebUrl: home } });
    } catch {
      setNotice('카카오톡 공유를 열지 못했어요. 복사를 이용해 주세요.');
    }
  }

  return <div className="cookie-friend-update">
    <header><strong>친구에게 근황 전하기</strong><button type="button" onClick={onBack}>대화로</button><button type="button" onClick={onClose}>닫기</button></header>
    <div className="cookie-update-options">
      <label htmlFor={id + '-period'}>기간</label>
      <select id={id + '-period'} ref={period} value={days} disabled={busy} onChange={e => { setDays(Number(e.target.value)); resetDraft(); }}>
        {[7, 30, 90].map(value => <option key={value} value={value}>최근 {value}일</option>)}
      </select>
      <label htmlFor={id + '-depth'}>깊이</label>
      <select id={id + '-depth'} value={depth} disabled={busy} onChange={e => { setDepth(e.target.value); resetDraft(); }}>
        <option value="LIGHT">가벼운 근황</option>
        <option value="CANDID">조금 솔직한 근황</option>
        <option value="DEEP">깊고 진솔한 근황</option>
      </select>
    </div>
    <button type="button" disabled={busy || confirmClear} onClick={() => { resetDraft(); run('post'); }}>초안 생성</button>
    {busy && <p role="status">처리 중이에요…</p>}
    {draft && <>
      {!draft.text && draft.topics.length === 0 && <p>이 기간에 저장된 주제가 없어요. 대화에서 근황용 주제를 저장하거나 아래에 직접 적어 주세요.</p>}
      {draft.topics.length > 0 && <p>사용한 주제 · {draft.topics.join(', ')}</p>}
      <details open>
        <summary>기본 제외 항목</summary>
        <ul>{draft.exclusions.map(item => <li key={item}>{item}</li>)}</ul>
      </details>
      <label htmlFor={id + '-draft'}>보낼 메시지</label>
      <textarea id={id + '-draft'} ref={editor} rows={5} maxLength={2000} value={text} disabled={busy || confirmClear}
        onChange={e => { setText(e.target.value); setNotice(''); }} />
      <small>보내기 전에 남기고 싶은 내용만 있는지 확인해 주세요.</small>
      <div className="cookie-update-actions">
        <button type="button" disabled={!message || busy || confirmClear} onClick={copy}>복사</button>
        {typeof navigator.share === 'function' && <button type="button" disabled={!message || busy || confirmClear} onClick={share}>기기 공유</button>}
        {kakao && <button type="button" disabled={!message || message.length > 200 || busy || confirmClear} onClick={shareToKakao}>카카오톡 공유</button>}
      </div>
      <small>기기 공유 목록에 카카오톡이 있으면 선택할 수 있어요. 복사해서 카카오톡에 붙여넣어도 돼요.</small>
      {kakao && message.length > 200 && <small>카카오톡 공유 버튼은 200자까지 지원해요.</small>}
    </>}
    {confirmClear
      ? <div className="cookie-update-actions">
        <span>저장된 주제를 모두 삭제할까요?</span>
        <button type="button" disabled={busy} onClick={() => run('delete')}>모두 삭제</button>
        <button type="button" disabled={busy} onClick={() => setConfirmClear(false)}>취소</button>
      </div>
      : <button type="button" disabled={busy} onClick={() => setConfirmClear(true)}>저장된 주제 삭제</button>}
    <div role="status">{notice}</div>
  </div>;
}

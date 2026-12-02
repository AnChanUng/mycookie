import { useEffect, useId, useRef, useState } from 'react';
import api from '../api';
import { loadKakaoShare } from './kakaoUpdateShare';

const kakaoKey = import.meta.env.VITE_KAKAO_JS_KEY;

export default function FriendUpdate({ token, turns }) {
  const id = useId();
  const [source, setSource] = useState('conversation');
  const [conversation, setConversation] = useState('');
  const [consent, setConsent] = useState(false);
  const [days, setDays] = useState(30);
  const [depth, setDepth] = useState('LIGHT');
  const [draft, setDraft] = useState(null);
  const [text, setText] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [kakao, setKakao] = useState(null);
  const request = useRef(null);
  const sourceSelect = useRef(null);
  const editor = useRef(null);
  const message = text.trim();
  const availableTurns = turns.filter(turn => turn.status && turn.status !== 'UNAVAILABLE');

  useEffect(() => {
    sourceSelect.current?.focus();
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
        method, url: '/chatbot/friend-update', signal: controller.signal, timeout: 25000,
        headers: { Authorization: 'Bearer ' + token },
        data: method === 'post' ? (source === 'conversation'
          ? { conversation, consent, depth }
          : { days, depth }) : undefined,
      });
      if (controller.signal.aborted) return;
      if (method === 'delete') {
        resetDraft();
        setConfirmClear(false);
        setNotice('저장된 근황용 주제를 모두 삭제했어요.');
        sourceSelect.current?.focus();
      } else {
        setDraft(data);
        setText(data.text);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setNotice(error.response?.status === 401
          ? '다시 로그인한 뒤 시도해 주세요.'
          : error.response?.status === 429
            ? '오늘 요약 한도를 다 썼어요.'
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

  return <div className="friend-update-content">
    <div className="friend-update-options">
      <label className="friend-update-field">요약할 자료
        <select ref={sourceSelect} value={source} disabled={busy} onChange={e => {
          setSource(e.target.value); setConsent(false); setConfirmClear(false); resetDraft();
        }}>
          <option value="conversation">LLM 대화 내용</option>
          <option value="history">저장한 학습 주제</option>
        </select>
      </label>
      {source === 'history' && <label className="friend-update-field">기간
        <select value={days} disabled={busy} onChange={e => { setDays(Number(e.target.value)); resetDraft(); }}>
          {[7, 30, 90].map(value => <option key={value} value={value}>최근 {value}일</option>)}
        </select>
      </label>}
      <label className="friend-update-field">깊이
        <select value={depth} disabled={busy} onChange={e => { setDepth(e.target.value); resetDraft(); }}>
          <option value="LIGHT">가벼운 근황</option>
          <option value="CANDID">조금 솔직한 근황</option>
          <option value="DEEP">깊고 진솔한 근황</option>
        </select>
      </label>
    </div>
    {source === 'conversation' && <>
      {availableTurns.length > 0 && <div>
        <button className="ds-btn ds-btn--ghost ds-btn--sm" type="button" disabled={busy} onClick={() => {
          const currentChat = availableTurns
            .map(turn => '나: ' + turn.question + '\nAI: ' + turn.answer.slice(0, 500)).join('\n\n');
          setConversation(currentChat.slice(-12000));
          setConsent(false);
          resetDraft();
        }}>현재 쿠키 도우미 대화 가져오기</button>
      </div>}
      <label className="friend-update-field">LLM 대화 붙여넣기
        <textarea rows={5} maxLength={12000} value={conversation} disabled={busy} aria-describedby={id + '-privacy'}
          placeholder="ChatGPT·Claude 등에서 요약할 대화를 붙여넣으세요."
          onChange={e => { setConversation(e.target.value); setConsent(false); resetDraft(); }} />
      </label>
      <small id={id + '-privacy'}>이름, 연락처, 회사 내부 정보는 붙여넣기 전에 지워 주세요.</small>
      <label className="friend-update-consent"><input type="checkbox" checked={consent} disabled={busy}
        onChange={e => setConsent(e.target.checked)} /> 요약을 위해 입력 내용을 Gemini로 보내는 데 동의해요.</label>
    </>}
    <div className="friend-update-actions">
      <button type="button" className="ds-btn ds-btn--primary ds-btn--sm"
        disabled={busy || confirmClear || (source === 'conversation' && (!consent || !conversation.trim()))}
        onClick={() => { resetDraft(); run('post'); }}>{source === 'conversation' ? '대화 요약하기' : '초안 생성'}</button>
      {busy && <small role="status">처리 중이에요…</small>}
    </div>
    {draft && <div className="friend-update-result">
      {!draft.text && <p>{source === 'conversation'
        ? '공유할 내용을 찾지 못했어요. 다른 부분을 붙여넣거나 아래에 직접 적어 주세요.'
        : '이 기간에 저장된 주제가 없어요. 아래에 직접 적을 수 있어요.'}</p>}
      {draft.topics.length > 0 && <small>사용한 주제 · {draft.topics.join(', ')}</small>}
      <label className="friend-update-field">보낼 메시지
        <textarea ref={editor} rows={4} maxLength={2000} value={text} disabled={busy || confirmClear}
          onChange={e => { setText(e.target.value); setNotice(''); }} />
      </label>
      <details open>
        <summary>기본 제외 항목</summary>
        <ul>{draft.exclusions.map(item => <li key={item}>{item}</li>)}</ul>
      </details>
      <div className="friend-update-actions">
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" disabled={!message || busy || confirmClear} onClick={copy}>복사</button>
        {typeof navigator.share === 'function' && <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm"
          disabled={!message || busy || confirmClear} onClick={share}>기기 공유</button>}
        {kakao && <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm"
          disabled={!message || message.length > 200 || busy || confirmClear} onClick={shareToKakao}>카카오톡 공유</button>}
      </div>
      <small>{kakao && message.length > 200
        ? '카카오톡 공유 버튼은 200자까지 지원해요. 긴 메시지는 복사해 붙여넣으세요.'
        : '기기 공유 목록에서 카카오톡을 선택하거나 복사해서 붙여넣을 수 있어요.'}</small>
    </div>}
    {source === 'history' && <div className="friend-update-actions">
      {confirmClear ? <>
        <span>저장된 주제를 모두 삭제할까요?</span>
        <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" disabled={busy} onClick={() => run('delete')}>모두 삭제</button>
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" disabled={busy} onClick={() => setConfirmClear(false)}>취소</button>
      </> : <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm"
        disabled={busy} onClick={() => setConfirmClear(true)}>저장된 주제 삭제</button>}
    </div>}
    <div className="friend-update-status" role="status">{notice}</div>
  </div>;
}

import { useEffect, useRef, useState } from 'react';
import CookieAnswer from './CookieAnswer';
import api from '../api';
import FriendUpdate from './FriendUpdate';
import '@fontsource/gowun-dodum/400.css';
import './CookieAssistant.css';

export default function CookieAssistant({ token }) {
  const [enabled,setEnabled] = useState(false);
  const [showUpdate, setShowUpdate] = useState(false);
  const [remember, setRemember] = useState(false);
  const [open,setOpen] = useState(false);
  const [message,setMessage] = useState('');
  const [turns,setTurns] = useState([]);
  const [busy,setBusy] = useState(false);
  const [remaining,setRemaining] = useState(null);
  const input = useRef(null);
  const toggle = useRef(null);
  const latestTurn = useRef(null);
  useEffect(() => {
    const request = new AbortController();
    api.get('/chatbot/status',{signal:request.signal}).then(r=>setEnabled(r.data.enabled)).catch(()=>{});
    return ()=>request.abort();
  },[]);
  useEffect(()=>{ if(open && !showUpdate) input.current?.focus(); },[open, showUpdate]);
  useEffect(()=>{
    const turn = latestTurn.current;
    if (open && turn) turn.parentElement.scrollTop = turn.offsetTop;
  },[open, turns]);
  function close(){ setOpen(false); setShowUpdate(false); toggle.current?.focus(); }
  async function send(text){
    const question=text.trim();
    if(!question || busy) return;
    setBusy(true); setMessage(''); setRemember(false);
    setTurns(old=>[...old,{question}]);
    const finish = reply => setTurns(old=>[...old.slice(0,-1),{question,...reply}]);
    try {
      const {data}=await api.post('/chatbot/ask',{message:question, rememberForUpdate: Boolean(token && remember)},{timeout:32000,headers:token?{Authorization:'Bearer '+token}:{}});
      finish(data);
      setRemaining(data.remainingToday);
    } catch(error) {
      const limited=error.response?.status===429;
      finish({answer:limited?'오늘 질문 한도를 다 썼어요.':'답변을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.'});
    } finally { setBusy(false); }
  }
  if(!enabled && !token) return null;
  const launcherLabel = enabled ? '쿠키 도우미 챗봇' : '친구에게 근황 전하기';
  return <aside className="cookie-help" onKeyDown={e=>{if(e.key==='Escape') close();}}>
    <button
      ref={toggle}
      type="button"
      className="cookie-help-launcher"
      aria-label={launcherLabel}
      title={launcherLabel}
      aria-expanded={open}
      onClick={() => {
        if (open) close();
        else {
          setShowUpdate(!enabled);
          setOpen(true);
        }
      }}
    >
      <svg className="cookie-help-robot" width="38" height="38" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
        <path d="M20 12V7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="20" cy="6" r="2.7" className="cookie-help-robot-accent" />
        <rect x="4" y="18" width="32" height="11" rx="5.5" className="cookie-help-robot-accent" />
        <rect x="7" y="11" width="26" height="23" rx="9.5" className="cookie-help-robot-face" />
        <circle cx="15.5" cy="21" r="1.9" fill="currentColor" />
        <circle cx="24.5" cy="21" r="1.9" fill="currentColor" />
        <ellipse cx="12.5" cy="26" rx="2.2" ry="1.25" className="cookie-help-robot-cheek" />
        <ellipse cx="27.5" cy="26" rx="2.2" ry="1.25" className="cookie-help-robot-cheek" />
        <path d="M17.5 25.5a2.5 2.5 0 0 0 5 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </button>
    {open && <section aria-label={showUpdate ? '친구에게 근황 전하기' : '쿠키 도우미'}>
      {showUpdate ? <FriendUpdate token={token} turns={turns} onBack={enabled ? () => setShowUpdate(false) : undefined} onClose={close} /> : <>
      <header><strong>쿠키 도우미</strong>{token && <button type="button" disabled={busy} onClick={() => setShowUpdate(true)}>근황 공유</button>}<button disabled={busy} onClick={()=>setTurns([])}>새 대화</button><button onClick={close}>닫기</button></header>
      <small>개인정보는 입력하지 마세요.</small>
      <div className="cookie-turns" aria-live="polite">
      {!turns.length && <div className="cookie-suggestions">{['트랜잭션 격리 수준이 뭐예요?','등급은 어떻게 올라가요?','대결은 어떻게 해요?','전공노트 사용법을 알려주세요.'].map(q=><button type="button" key={q} onClick={()=>send(q)}>{q}</button>)}</div>}
      {turns.map((t,i)=><article key={i} ref={i===turns.length-1?latestTurn:null}><p className="cookie-question">{t.question}</p>
        {!t.answer ? <p className="cookie-wait">자료를 찾아 답변을 작성하고 있어요…</p> : <CookieAnswer turn={t}/>}
        {t.updateActivitySaved !== undefined && <small>{t.updateActivitySaved ? "근황용 학습 주제를 저장했어요." : "이번 질문의 근황용 주제를 저장하지 못했어요."}</small>}</article>)}</div>
      <form onSubmit={event=>{event.preventDefault();send(message);}}><textarea ref={input} aria-label="질문" placeholder="궁금한 점을 물어보세요" rows={2} maxLength={500} value={message} onChange={e=>setMessage(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit();}}}/>
        <button disabled={busy || !message.trim()}>질문 보내기</button></form>
      {token && <label className="cookie-update-opt-in"><input type="checkbox" checked={remember} disabled={busy} onChange={e => setRemember(e.target.checked)} /> 이번 질문의 학습 주제만 근황 공유용으로 저장</label>}
      {remaining!==null && <small>오늘 남은 개인 질문 {remaining}회</small>}
      </>}
    </section>}
  </aside>;
}

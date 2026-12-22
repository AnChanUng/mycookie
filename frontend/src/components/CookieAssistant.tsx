import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ReactNode, Ref } from 'react';
import type { ChatTurn, CookieReply, StudyReference } from '../types/chat';
import CookieAnswer from './CookieAnswer';
import api from '../api';
import { useLocation } from 'react-router-dom';
import './CookieAssistant.css';

function RobotIcon({ size }: { size: number }) {
  return <svg className="cookie-help-robot" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <path d="M20 12V7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="20" cy="6" r="2.7" className="cookie-help-robot-accent" />
    <rect x="4" y="18" width="32" height="11" rx="5.5" className="cookie-help-robot-accent" />
    <rect x="7" y="11" width="26" height="23" rx="9.5" className="cookie-help-robot-face" />
    <circle cx="15.5" cy="21" r="1.9" fill="currentColor" />
    <circle cx="24.5" cy="21" r="1.9" fill="currentColor" />
    <ellipse cx="12.5" cy="26" rx="2.2" ry="1.25" className="cookie-help-robot-cheek" />
    <ellipse cx="27.5" cy="26" rx="2.2" ry="1.25" className="cookie-help-robot-cheek" />
    <path d="M17.5 25.5a2.5 2.5 0 0 0 5 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>;
}

// 말풍선 옆 시간: "오전 10:02"
const clock = (time: Date) => new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' }).format(time);
// 날짜 구분선: 오늘 물은 것은 "오늘", 창을 열어 둔 채 날이 바뀌었으면 그 날짜("12월 15일 월요일")
const dayLabel = (time: Date) => time.toDateString() === new Date().toDateString() ? '오늘'
  : new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(time);
const SUGGESTIONS = ['트랜잭션 격리 수준이 뭐예요?', '등급은 어떻게 올라가요?', '대결은 어떻게 해요?', '전공노트 사용법을 알려주세요.'];
const Chevron = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// 도우미 말풍선: 왼쪽 프로필, 위에 이름, 옆에 시간
function BotSays({ children, time }: { children: ReactNode; time?: Date }) {
  return <div className="cookie-bot">
    <span className="cookie-avatar" aria-hidden="true"><RobotIcon size={22} /></span>
    <div className="cookie-bot-body">
      <span className="cookie-bot-name">쿠키 도우미</span>
      <div className="cookie-row">{children}{time && <time className="cookie-time">{clock(time)}</time>}</div>
    </div>
  </div>;
}

// 다른 화면이 부르는 기능: 문제를 연결한 채로 도우미를 연다. 닫으면 opener로 초점을 돌려준다
export interface CookieAssistantHandle { openQuestion: (question: StudyReference, opener: HTMLElement) => void }

export default function CookieAssistant({ ref, token }: { ref?: Ref<CookieAssistantHandle>; token?: string }) {
  const { key: pageKey } = useLocation();
  const [selection, setSelection] = useState<{ question: StudyReference; pageKey: string } | null>(null);
  const study = selection?.pageKey === pageKey ? selection.question : null;
  const [open,setOpen] = useState(false);
  const [message,setMessage] = useState('');
  const [turns,setTurns] = useState<ChatTurn[]>([]);
  const [busy,setBusy] = useState(false);
  const [remaining,setRemaining] = useState<number | null>(null);
  const input = useRef(null);
  const toggle = useRef(null);
  const latestTurn = useRef(null);
  const opener = useRef(null);
  useImperativeHandle(ref, () => ({
    openQuestion(question, trigger) {
      opener.current = trigger;
      setSelection({ question, pageKey });
      setOpen(true);
      input.current?.focus();
    },
  }), [pageKey]);
  useEffect(()=>{ if(open) input.current?.focus(); },[open]);
  useEffect(()=>{
    const turn = latestTurn.current;
    if (open && turn) turn.parentElement.scrollTop = turn.offsetTop;
  },[open, turns]);
  function close(){
    setOpen(false);
    const trigger = opener.current;
    opener.current = null;
    (trigger?.isConnected ? trigger : toggle.current)?.focus();
  }
  async function send(text: string){
    const question=text.trim();
    if(!question || busy) return;
    setBusy(true); setMessage('');
    // 보낼 때 연결된 문제를 대화에 함께 남겨, 답을 기다리는 동안 다른 문제를 골라도 답이 어느 문제의 것인지 보이게 한다
    const studyTitle = study?.title;
    const askedAt = new Date();
    setTurns(old=>[...old,{question,studyTitle,askedAt}]);
    const finish = (reply: CookieReply) => setTurns(old=>[...old.slice(0,-1),{question,studyTitle,askedAt,answeredAt:new Date(),...reply}]);
    try {
      const studyReference = study ? { bank: study.bank, id: study.id } : undefined;
      const {data}=await api.post('/chatbot/ask',{message:question, studyReference},{timeout:32000,headers:token?{Authorization:'Bearer '+token}:{}});
      finish(data);
      setRemaining(data.remainingToday);
    } catch(error) {
      const status=error.response?.status;
      const known=status>=400 && status<500 && error.response?.data?.error;
      finish({answer:known || (status===429 ? '오늘 질문 한도를 다 썼어요.' : '답변을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.')});
    } finally { setBusy(false); }
  }
  return <aside className="cookie-help" onKeyDown={e=>{if(e.key==='Escape') close();}}>
    <button
      ref={toggle}
      type="button"
      className="cookie-help-launcher"
      aria-label="쿠키 도우미 챗봇"
      title="쿠키 도우미 챗봇"
      aria-expanded={open}
      onClick={() => open ? close() : setOpen(true)}
    >
      <RobotIcon size={38} />
    </button>
    {open && <section aria-label="쿠키 도우미">
      <header className="cookie-head">
        <span className="cookie-badge" aria-hidden="true"><RobotIcon size={26} /></span>
        <div className="cookie-head-text"><strong>쿠키 도우미</strong><small>마이쿠키 학습 도우미</small></div>
        <button type="button" className="cookie-new" disabled={busy} onClick={()=>{ setTurns([]); setSelection(null); }}>새 대화</button>
        <button type="button" className="cookie-close" aria-label="닫기" onClick={close}><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
      </header>
      {study && <div className="cookie-study-context">
        <small>연결된 문제: {study.title}</small>
        <button type="button" onClick={() => setSelection(null)}>연결 해제</button>
      </div>}
      <div className="cookie-turns" aria-live="polite">
      {!turns.length && <div className="cookie-day"><span>오늘</span></div>}
      {/* 처음 열면 인사 말풍선과 "무엇을 도와드릴까요?" 메뉴를 보여 준다. 문제를 연결했으면 그 문제 해설 질문만 */}
      {!turns.length && <>
        <BotSays><p className="cookie-bubble">안녕하세요, 쿠키 도우미예요.<br />공부하다 막힌 개념이나 사이트 사용법을 물어보세요.</p></BotSays>
        <div className="cookie-menu">
          <strong>무엇을 도와드릴까요?</strong>
          {(study ? ['이 문제 해설 보여 줘'] : SUGGESTIONS).map(q=><button type="button" key={q} disabled={busy} onClick={()=>{ send(q); input.current?.focus(); }}>
            <span>{q}</span><Chevron />
          </button>)}
        </div>
      </>}
      {turns.map((t,i)=><article key={i} ref={i===turns.length-1?latestTurn:null}>
        {(i===0 || t.askedAt.toDateString()!==turns[i-1].askedAt.toDateString()) && <div className="cookie-day"><span>{dayLabel(t.askedAt)}</span></div>}
        <div className="cookie-row cookie-row-me">
          <time className="cookie-time">{clock(t.askedAt)}</time>
          <p className="cookie-question">{t.studyTitle && <small className="cookie-turn-study">문제: {t.studyTitle}</small>}{t.question}</p>
        </div>
        <BotSays time={t.answeredAt}>{!t.answer ? <p className="cookie-wait">자료를 찾아 답변을 작성하고 있어요…</p> : <CookieAnswer turn={t}/>}</BotSays>
      </article>)}</div>
      {/* 대화 중에는 아직 묻지 않은 질문을 입력칸 위에 빠른 답장으로 둔다. 대화 중에 문제를 연결했으면 그 문제 해설 질문을 둔다 */}
      {turns.length > 0 && <div className="cookie-quick" aria-label="이어서 물어보기">
        {(study ? ['이 문제 해설 보여 줘'] : SUGGESTIONS.filter(q => !turns.some(t => t.question === q))).map(q=><button type="button" key={q} disabled={busy} onClick={()=>{ send(q); input.current?.focus(); }}>{q}</button>)}
      </div>}
      <div className="cookie-foot">
      <form onSubmit={event=>{event.preventDefault();send(message);}}><textarea ref={input} aria-label="질문" placeholder={study ? '예: ③번은 왜 틀렸어요?' : '궁금한 점을 물어보세요'} rows={1} maxLength={500} value={message} onChange={e=>setMessage(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit();}}}/>
        <button className="cookie-send" aria-label="질문 보내기" title="질문 보내기" disabled={busy || !message.trim()}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button></form>
      {remaining!==null && <small className="cookie-remaining">오늘 남은 개인 질문 {remaining}회</small>}
      </div>
    </section>}
  </aside>;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { confirmUnsubscribe, loadNewsletterEnabled, requestUnsubscribe, subscribeNewsletter, verifyNewsletter } from '../newsletterStatus';
import './HeaderSubscribe.css';

// 상단 오른쪽 [구독하기] 버튼. 누르면 화면 가운데 창이 뜨고, 위쪽 탭으로 구독과 구독 해지를 고른다.
// 두 흐름 모두 이메일 → 메일로 받은 6자리 번호 → 확인. 번호는 6자리를 넣어야만 확인되고, 60초가 지나야 다시 받을 수 있다.
// 해지도 번호를 받아야 해서 남의 구독을 끊을 수 없다. 저장하는 것은 이메일 주소와 신청, 확인 시각뿐이고 해지하면 바로 지운다
export const RESEND_SECONDS = 60;
// 다른 화면(푸터 등)에서 이 이름의 이벤트를 보내면 구독 창을 연다
export const OPEN_SUBSCRIBE_EVENT = 'mycookie:open-subscribe';

const inBody = node => (typeof document !== 'undefined' && document.body ? createPortal(node, document.body) : node);

// 받는 메일 미리보기(첫 화면 휴대폰 알림 카드와 같은 모양)
const PREVIEW = [
  { tag: '실무형 문제', text: '코드와 상황이 있는 4지선다 1개', tone: 'var(--tone-web)' },
  { tag: '읽을거리', text: '문제와 이어지는 기업 기술블로그와 공식 문서', tone: 'var(--tone-news)' },
  { tag: '정답과 해설', text: '보기를 누르면 바로 채점하고 내 학습에 기록', tone: 'var(--tone-exam)' },
];

const FLOWS = {
  subscribe: {
    eyebrow: '학습 메일',
    title: '평일 아침, 문제 한 통',
    sub: '월요일부터 금요일까지 아침 8시 30분에 보내 드려요.',
    send: subscribeNewsletter,
    verify: verifyNewsletter,
    sendLabel: '인증 번호 받기',
    confirmLabel: '확인',
    emailLabel: '구독할 이메일',
  },
  cancel: {
    eyebrow: '구독 해지',
    title: '언제든 해지할 수 있어요',
    sub: '구독한 이메일로 6자리 번호를 보내 드려요. 번호를 넣으면 바로 해지되고, 이메일 주소도 지워져요.',
    send: requestUnsubscribe,
    verify: confirmUnsubscribe,
    sendLabel: '해지 번호 받기',
    confirmLabel: '해지하기',
    emailLabel: '구독 중인 이메일',
  },
};

function MailIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" />
  </svg>;
}
function CloseIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
}
function CheckIcon() {
  return <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
}

// 한 흐름(구독 또는 해지): email → code → done
function Flow({ kind, onClose, onSwitch }: { kind?; onClose?; onSwitch? }) {
  const flow = FLOWS[kind];
  const input = useRef(null);
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [agree, setAgree] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [error, setError] = useState('');

  // 번호를 다시 받을 수 있을 때까지 남은 초를 센다
  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  useEffect(() => { input.current?.focus?.(); }, [step]);

  async function sendCode(event) {
    event?.preventDefault();
    if (busy || wait > 0) return;
    setBusy(true); setError('');
    try {
      await flow.send(email);
      setStep('code'); setCode(''); setWait(RESEND_SECONDS);
    } catch (e) {
      setError(e?.response?.data?.error || '인증 번호를 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally { setBusy(false); }
  }

  async function confirm(event) {
    event.preventDefault();
    if (busy || !/^\d{6}$/.test(code)) return;
    setBusy(true); setError('');
    try {
      await flow.verify(email, code);
      setStep('done');
    } catch (e) {
      setError(e?.response?.data?.error || '확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally { setBusy(false); }
  }

  const back = () => { setStep('email'); setCode(''); setError(''); setWait(0); };

  if (step === 'done') {
    return <div className="hs-done" role="status">
      <span className={`hs-done-icon${kind === 'cancel' ? ' quiet' : ''}`}><CheckIcon /></span>
      {kind === 'subscribe' ? <>
        <b id="hs-title">구독이 시작됐어요</b>
        <p><span className="hs-mail">{email}</span>로 다음 평일 아침 8시 30분부터 학습 메일이 도착해요(월~금).</p>
      </> : <>
        <b id="hs-title">구독을 해지했어요</b>
        <p><span className="hs-mail">{email}</span> 주소를 지웠어요. 이제 학습 메일이 가지 않아요.</p>
      </>}
      <button type="button" className="hs-submit wide" onClick={onClose}>닫기</button>
      {kind === 'cancel' && <button type="button" className="hs-link" onClick={onSwitch}>다시 구독하기</button>}
    </div>;
  }

  return <>
    <p className="hs-eyebrow">{flow.eyebrow}</p>
    <h2 id="hs-title" className="hs-title">{flow.title}</h2>
    <p className="hs-sub">{flow.sub}</p>

    {kind === 'subscribe' && step === 'email' && <div className="hs-preview" aria-label="받는 내용">
      <div className="hs-preview-head">
        <img src="/brand-cookie.svg" alt="" width="22" height="22" />
        <b>마이쿠키</b><em>오늘의 학습</em><small>08:30</small>
      </div>
      <ul>
        {PREVIEW.map(p => <li key={p.tag} style={{ '--tone': p.tone }}><i>{p.tag}</i><span>{p.text}</span></li>)}
      </ul>
    </div>}

    {step === 'email' && <form className="hs-form" onSubmit={sendCode}>
      <div className="hs-row">
        <input ref={input} className="hs-field" type="email" aria-label={flow.emailLabel} placeholder="이메일 주소" autoComplete="email" maxLength={254} required
          disabled={busy} value={email} onChange={e => setEmail(e.target.value)} />
        <button type="submit" className={`hs-submit${kind === 'cancel' ? ' quiet' : ''}`} disabled={busy || (kind === 'subscribe' && !agree) || !email.trim()}>{busy ? '보내는 중…' : flow.sendLabel}</button>
      </div>
      {kind === 'subscribe' && <label className="hs-agree">
        <input type="checkbox" checked={agree} disabled={busy} onChange={e => setAgree(e.target.checked)} />
        <span>학습 메일 수신과 이메일 수집, 이용에 동의해요. 해지하면 이메일은 바로 지워져요.</span>
      </label>}
      {error && <p className="hs-error" role="alert">{error}</p>}
    </form>}

    {step === 'code' && <form className="hs-form" onSubmit={confirm}>
      <p className="hs-desc"><span className="hs-mail">{email}</span>로 6자리 번호를 보냈어요. 10분 안에 입력해 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.</p>
      <input ref={input} className="hs-field hs-code" inputMode="numeric" autoComplete="one-time-code" aria-label="인증 번호 6자리" placeholder="000000" maxLength={6}
        disabled={busy} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
      <button type="submit" className={`hs-submit wide${kind === 'cancel' ? ' quiet' : ''}`} disabled={busy || !/^\d{6}$/.test(code)}>{busy ? '확인하는 중…' : flow.confirmLabel}</button>
      <div className="hs-links">
        <button type="button" className="hs-link" disabled={busy || wait > 0} onClick={sendCode}>{wait > 0 ? `${wait}초 뒤에 다시 받을 수 있어요` : '인증 번호 다시 받기'}</button>
        <button type="button" className="hs-link" disabled={busy} onClick={back}>이메일 바꾸기</button>
      </div>
      {error && <p className="hs-error" role="alert">{error}</p>}
    </form>}

    {kind === 'subscribe' && <p className="hs-trust">광고 없이 학습 메일만 보내요. 메일마다 수신 거부 링크가 있어요.</p>}
  </>;
}

export default function HeaderSubscribe() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('subscribe'); // subscribe, cancel
  const [round, setRound] = useState(0); // 창을 다시 열거나 탭을 바꾸면 처음부터
  const trigger = useRef(null);

  const start = useCallback(next => { setMode(next); setRound(r => r + 1); setOpen(true); }, []);
  const close = useCallback(() => { setOpen(false); trigger.current?.focus?.(); }, []);

  useEffect(() => {
    let alive = true;
    loadNewsletterEnabled().then(value => { if (alive) setEnabled(value); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const openPanel = () => start('subscribe');
    window.addEventListener(OPEN_SUBSCRIBE_EVENT, openPanel);
    return () => window.removeEventListener(OPEN_SUBSCRIBE_EVENT, openPanel);
  }, [start]);

  // 바로가기 모음(/links)의 "학습 메일 받기"는 /?subscribe=1로 온다. 메일이 켜져 있으면 구독 창을 열고 주소에서 표시를 지운다
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('subscribe') !== '1') return;
    url.searchParams.delete('subscribe');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    // 위에서 걸어 둔 열기 이벤트로 연다
    window.dispatchEvent(new Event(OPEN_SUBSCRIBE_EVENT));
  }, [enabled]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = event => {
      if (event.key === 'Escape') { close(); return; }
      if (event.key !== 'Tab') return;
      // 열린 창 안에서만 Tab 초점이 돌게 한다(aria-modal만으로는 배경으로 빠져나간다)
      const panel = document.getElementById('hs-panel');
      const items = panel ? [...panel.querySelectorAll<HTMLElement & { disabled?: boolean }>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter(el => !el.disabled && el.offsetParent !== null) : [];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!panel.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!enabled) return null;

  const pick = next => { if (next !== mode) start(next); };

  return <div className="hs">
    <button ref={trigger} type="button" className="hs-trigger" aria-haspopup="dialog" aria-expanded={open} aria-controls="hs-panel"
      onClick={() => (open ? close() : start('subscribe'))}>구독하기</button>
    {open && inBody(<div className="hs-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div id="hs-panel" className="hs-panel" role="dialog" aria-modal="true" aria-labelledby="hs-title">
        <div className="hs-top">
          <span className="hs-badge" aria-hidden="true"><MailIcon /></span>
          <div className="hs-tabs" role="tablist" aria-label="구독 메뉴">
            <button type="button" role="tab" aria-selected={mode === 'subscribe'} className={mode === 'subscribe' ? 'on' : ''} onClick={() => pick('subscribe')}>구독</button>
            <button type="button" role="tab" aria-selected={mode === 'cancel'} className={mode === 'cancel' ? 'on' : ''} onClick={() => pick('cancel')}>구독 해지</button>
          </div>
          <button type="button" className="hs-close" aria-label="닫기" onClick={close}><CloseIcon /></button>
        </div>
        <Flow key={`${mode}-${round}`} kind={mode} onClose={close} onSwitch={() => pick('subscribe')} />
      </div>
    </div>)}
  </div>;
}

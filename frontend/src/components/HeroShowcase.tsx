import { useEffect, useState } from 'react';
import type { FocusEvent as ReactFocusEvent } from 'react';
import HomeRank from './HomeRank';
import { buildNotes } from '../heroNotes';
import type { FeatureNote } from '../heroNotes';
import './HeroShowcase.css';

// 첫 화면 히어로 오른쪽: 실시간 순위와 "휴대폰 잠금화면 알림"을 10초마다 번갈아 보여 준다.
// 알림은 마이쿠키가 해 주는 일을 소개한다(heroNotes.js). 휴대폰 화면이 다시 나올 때마다 다음 세 가지로 넘어간다.
// 마우스를 올리거나 키보드로 들어오면 멈추고, 움직임 줄이기 설정이면 자동으로 넘기지 않는다
const SWITCH_MS = 10000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export default function HeroShowcase() {
  const [view, setView] = useState('rank');
  // 휴대폰 화면이 나온 횟수. 나올 때마다 소개할 기능 세 가지를 바꾼다
  const [round, setRound] = useState(0);
  const show = (next: string) => { setView(next); if (next === 'phone') setRound(r => r + 1); };
  const notes = buildNotes(round);
  const [hold, setHold] = useState(false);
  const [calm] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (hold || calm) return undefined;
    const timer = setTimeout(() => show(view === 'rank' ? 'phone' : 'rank'), SWITCH_MS);
    return () => clearTimeout(timer);
  }, [view, hold, calm]);

  const stop = () => setHold(true);
  const go = () => setHold(false);
  // 키보드로 들어온 초점일 때만 멈춘다(마우스로 버튼을 누른 뒤에는 다시 자동으로 넘어간다)
  const focusIn = (e: ReactFocusEvent<HTMLElement>) => { if (e.target.matches?.(':focus-visible')) stop(); };

  return <div className={`hsc${hold ? ' hold' : ''}`} onMouseEnter={stop} onMouseLeave={go} onFocus={focusIn} onBlur={go}>
    <div className="hsc-tabs" role="group" aria-label="오른쪽 화면 고르기">
      {[['rank', '실시간 순위'], ['phone', '마이쿠키 알림']].map(([key, label]) => (
        <button key={key} type="button" className={view === key ? 'on' : ''} aria-pressed={view === key}
          onClick={() => { if (key !== view) show(key); }}>
          {label}
          {view === key && !calm && <i key={`${view}${hold}`} className="hsc-bar" aria-hidden="true" />}
        </button>
      ))}
    </div>
    <div className="hsc-stage">
      <div className={`hsc-pane${view === 'rank' ? ' on' : ''}`} inert={view !== 'rank'}><HomeRank /></div>
      <div className={`hsc-pane hsc-pane--phone${view === 'phone' ? ' on' : ''}`} inert={view !== 'phone'}>
        {view === 'phone' ? <Phone notes={notes} /> : <Phone notes={[]} />}
      </div>
    </div>
  </div>;
}

// 휴대폰 잠금화면. 알림은 하나씩 아래에서 올라온다(화면이 보일 때마다 다시)
// 시계는 지금 시각(이 기기 기준)을 보여 주고, 분이 바뀌면 따라 바뀐다
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function Phone({ notes }: { notes: FeatureNote[] }) {
  const now = useNow();
  const time = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
  return <div className="hph" aria-label={`마이쿠키 기능 소개: ${notes.map(n => `${n.app}, ${n.text}`).join(' ')}`} role="img">
    <div className="hph-screen">
      <div className="hph-status"><b>{time}</b><span className="hph-island" /><span className="hph-sys"><i /><i /><i /><i /><em /></span></div>
      <p className="hph-date">{now.getMonth() + 1}월 {now.getDate()}일 {WEEKDAYS[now.getDay()]}요일</p>
      <p className="hph-clock">{time}</p>
      <ul className="hph-notes">
        {notes.map((n, i) => <li key={n.app} className="hph-note" style={{ '--i': i, '--tone': n.tone }}>
          <img src="/brand-cookie.svg" alt="" width="30" height="30" />
          <span className="hph-note-body">
            <span className="hph-note-head"><b>마이쿠키</b><em>{n.app}</em><small>{n.when}</small></span>
            <span className="hph-note-text">{n.text}</span>
          </span>
        </li>)}
      </ul>
    </div>
  </div>;
}

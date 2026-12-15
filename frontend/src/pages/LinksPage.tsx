import { useEffect, useLayoutEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applySeo } from '../seo';
import { loadNewsletterEnabled } from '../newsletterStatus';
import HeaderSubscribe, { OPEN_SUBSCRIBE_EVENT } from '../components/HeaderSubscribe';
import './LinksPage.css';

// 인스타그램 프로필에 거는 바로가기 모음(/links). 사이트 머리글 없이 한 장짜리로 보여 준다
const LINKS = [
  { to: '/', icon: '🍪', label: '마이쿠키 바로가기' },
  { to: '/cs', icon: '💬', label: 'CS 면접 문제 풀기' },
  { to: '/tech-blogs', icon: '📰', label: '기업 기술 블로그 보기' },
];

function ShareIcon() {
  return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 15V3" /><path d="m7 8 5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>;
}

export default function LinksPage() {
  const [mailOn, setMailOn] = useState(false);
  const [copied, setCopied] = useState(false);
  useLayoutEffect(() => { applySeo('/links'); }, []);
  useEffect(() => {
    let alive = true;
    loadNewsletterEnabled().then(value => { if (alive) setMailOn(value); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  const share = async () => {
    const url = `${window.location.origin}/links`;
    try {
      if (navigator.share) { await navigator.share({ title: '마이쿠키', url }); return; }
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch { /* 공유 창을 닫은 경우 */ }
  };

  return <div className="lk-page">
    <div className="lk-bar">
      <button type="button" className="lk-round" onClick={share} aria-label="이 페이지 공유하기"><ShareIcon /></button>
      {copied && <span className="lk-toast" role="status">주소를 복사했어요</span>}
      <div className="lk-sub">{mailOn && <HeaderSubscribe />}</div>
    </div>
    <header className="lk-head">
      <span className="lk-logo"><img src="/brand-cookie.svg" alt="" width="64" height="64" /></span>
      <h1>마이쿠키</h1>
    </header>
    <main className="lk-list" aria-label="마이쿠키 바로가기">
      <Link to="/cs" className="lk-feature">
        <span className="lk-feature-img" aria-hidden="true"><img src="/brand-cookie.svg" alt="" width="72" height="72" /></span>
        <span className="lk-feature-text">[무료] 백엔드 개발자 면접 질문<br />모범답안까지 한 번에 🍪</span>
      </Link>
      <Link to="/" className="lk-row"><span aria-hidden="true">{LINKS[0].icon}</span> {LINKS[0].label}</Link>
      {mailOn && <button type="button" className="lk-row" onClick={() => window.dispatchEvent(new Event(OPEN_SUBSCRIBE_EVENT))}>
        <span aria-hidden="true">📮</span> 평일 아침 학습 메일 받기
      </button>}
      {LINKS.slice(1).map(l => <Link key={l.to} to={l.to} className="lk-row"><span aria-hidden="true">{l.icon}</span> {l.label}</Link>)}
    </main>
  </div>;
}


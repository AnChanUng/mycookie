import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadNewsletterEnabled } from '../newsletterStatus';
import { OPEN_SUBSCRIBE_EVENT } from '../components/HeaderSubscribe';
import './LinksPage.css';

// 인스타그램 프로필에 거는 바로가기 모음(/links). 큰 버튼 몇 개만 둔다
const LINKS = [
  { to: '/', icon: '🍪', label: '마이쿠키 바로가기', sub: '개발자 올인원 학습 플랫폼' },
  { to: '/cs', icon: '💬', label: 'CS 면접 문제 풀기', sub: '면접 질문과 모범답안' },
  { to: '/tech-blogs', icon: '📰', label: '기업 기술 블로그 보기', sub: '국내 IT 기업 기술 블로그 새 글 모음' },
];

export default function LinksPage() {
  const [mailOn, setMailOn] = useState(false);
  useEffect(() => {
    let alive = true;
    loadNewsletterEnabled().then(value => { if (alive) setMailOn(value); });
    return () => { alive = false; };
  }, []);

  return <div className="lk-page">
    <header className="lk-head">
      <img className="lk-logo" src="/brand-cookie.svg" alt="" width="88" height="88" />
      <h1>마이쿠키</h1>
      <p>개발자 취업 준비를 한곳에서</p>
    </header>
    <nav className="lk-list" aria-label="마이쿠키 바로가기">
      {LINKS.slice(0, 1).map(l => <LinkRow key={l.to} {...l} />)}
      {mailOn && <button type="button" className="lk-row" onClick={() => window.dispatchEvent(new Event(OPEN_SUBSCRIBE_EVENT))}>
        <span className="lk-icon" aria-hidden="true">📮</span>
        <span className="lk-text"><b>학습 메일 구독하기</b><small>평일 아침마다 CS 문제 한 통</small></span>
      </button>}
      {LINKS.slice(1).map(l => <LinkRow key={l.to} {...l} />)}
    </nav>
  </div>;
}

function LinkRow({ to, icon, label, sub }: { to: string; icon: string; label: string; sub: string }) {
  return <Link to={to} className="lk-row">
    <span className="lk-icon" aria-hidden="true">{icon}</span>
    <span className="lk-text"><b>{label}</b><small>{sub}</small></span>
  </Link>;
}

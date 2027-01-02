import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { loadNewsletterEnabled } from '../newsletterStatus';
import { OPEN_SUBSCRIBE_EVENT } from './HeaderSubscribe';
import { OPERATOR, CONTACT_EMAIL } from '../siteOperator';
import './SiteFooter.css';

const GITHUB = 'https://github.com/AnChanUng/mycookie';
const INSTAGRAM = 'https://www.instagram.com/mycookie.dev/';


export default function SiteFooter() {
  const { pathname } = useLocation();
  const [mailOn, setMailOn] = useState(false);
  useEffect(() => {
    let alive = true;
    loadNewsletterEnabled().then(value => { if (alive) setMailOn(value); });
    return () => { alive = false; };
  }, []);

  return (
    <footer className="site-footer">
      <div className="sf-inner">
        <div className="sf-top">
          <div className="sf-brand">
            <Link className="sf-logo" to="/"><img src="/brand-cookie.svg" width="32" height="32" alt="" />마이쿠키</Link>
            <p className="sf-tagline">개발자 올인원 학습 플랫폼</p>
            <a className="sf-mail" href={`mailto:${CONTACT_EMAIL}`}>이메일 문의<span>{CONTACT_EMAIL}</span></a>
          </div>
          <nav className="sf-links" aria-label="사이트 안내">
            <div>
              <h2>서비스</h2>
              <ul>
                <li><Link to="/intro">서비스 소개</Link></li>
                <li><Link to="/changelog">패치노트</Link></li>
                <li><Link to="/feedback" state={pathname === '/feedback' ? undefined : { from: pathname }}>건의 및 오류 제보</Link></li>
              </ul>
            </div>
            <div>
              <h2>정책</h2>
              <ul>
                <li><Link to="/terms">서비스 이용약관</Link></li>
                <li><Link to="/privacy"><strong>개인정보 처리방침</strong></Link></li>
              </ul>
            </div>
            <div>
              <h2>구독 및 채널</h2>
              <ul>
                {mailOn && <li><button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_SUBSCRIBE_EVENT))}>학습 메일 구독</button></li>}
                <li><a href={INSTAGRAM} target="_blank" rel="noreferrer">인스타그램</a></li>
                <li><a href={GITHUB} target="_blank" rel="noreferrer">깃허브</a></li>
              </ul>
            </div>
          </nav>
        </div>
        <div className="sf-bottom">
          <p>© 2026 마이쿠키<span>대표 {OPERATOR}</span></p>
          <button className="sf-up" type="button" aria-label="맨 위로" onClick={() => window.scrollTo(0, 0)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 20V4m-7 7 7-7 7 7" />
            </svg>
          </button>
        </div>
      </div>
    </footer>
  );
}

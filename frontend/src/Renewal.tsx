import { Suspense } from 'react';
import SplashReady from './components/SplashReady';
import { Link, Outlet } from 'react-router-dom';
import SiteFooter from './components/SiteFooter';
import './styles/renewal.css';

// 안내 기간에도 열어 두는 화면(/private/chanung)의 바깥 틀. 다른 메뉴로 가는 링크를 두지 않는다
// footer를 주면 공개 안내 페이지(패치노트 · 약관)처럼 사이트 푸터를 함께 보여 준다
export function RenewalShell({ footer = false }) {
  return (
    <>
      <main className="container" style={{ paddingTop: 24, paddingBottom: 48 }}>
        <Suspense fallback={<div className="loading"><div className="loading-spinner" />불러오는 중...</div>}>
          <Outlet />
          <SplashReady />
        </Suspense>
      </main>
      {footer && <SiteFooter />}
    </>
  );
}

export function RenewalNotice() {
  return (
    <main className="renewal-notice">
      <div className="renewal-card">
        <h1>[공지] 사이트 리뉴얼 안내</h1>
        <p>안녕하세요.</p>
        <p>
          전산학 전공필기 준비 사이트입니다.<br />그동안 사이트를 이용해 주신 모든 분께 감사드립니다.
        </p>
        <p>
          전산학 전공필기 사이트는 개발자 올인원 학습 플랫폼 <strong>마이쿠키</strong>로 새롭게 리뉴얼할 예정입니다.<br />
          전공필기를 넘어 개발자 취업 준비 전반을 도울 수 있도록 준비하고 있습니다.
        </p>
        <p>
          리뉴얼 기간에는 사이트 이용이 잠시 중단됩니다.<br />
          예상 오픈 시기는 <strong>11월 말</strong>이며, 일정이 확정되는 대로 이 페이지를 통해 안내드리겠습니다.
        </p>
        <p>
          이용에 불편을 드려 죄송합니다.<br />더 나은 모습으로 찾아뵙겠습니다.
        </p>
        <p className="renewal-signature">
          2026년 11월 18일<br />마이쿠키 운영진
        </p>
        <nav aria-label="안내">
          <Link to="/changelog">패치노트</Link>
          <Link to="/terms">서비스 이용약관</Link>
          <Link to="/privacy">개인정보 처리방침</Link>
        </nav>
      </div>
    </main>
  );
}

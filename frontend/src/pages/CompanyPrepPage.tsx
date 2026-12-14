import { Link } from 'react-router-dom';
import './CompanyPrep.css';
const BASE='/p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9';
export default function CompanyPrepPage(){
 return <div className="company-prep"><header><p className="prep-eyebrow">INTERVIEW PREPARATION</p><h1>기업별 면접 준비</h1><p>지원한 기업을 선택하고, 경험과 직무 지식을 연결해 연습하세요.</p></header>
 <section className="company-cards" aria-label="준비 중인 기업">
 <Link className="company-card" to={BASE+'/woorifis'}><span className="prep-eyebrow">WOORI FIS</span><h2>우리에프아이에스</h2><p>2026 신입 수시채용, IT 개발/운영</p><p>경력 꼬리질문, 자소서 문항, 금융 IT CS, 자기소개 PT 5분</p><span className="prep-go">면접 준비 들어가기 →</span></Link>
 <Link className="company-card" to={BASE}><span className="prep-eyebrow">Deloitte.</span><h2>딜로이트 안진</h2><p>경영지원부문 · IT AI 엔지니어</p><p>자기소개·인성 · 프로젝트 꼬리질문 · AI 직무 집중</p><span className="prep-go">면접 준비 들어가기 →</span></Link>
 <Link className="company-card" to={BASE+'/technical?track=aws'}><span className="prep-eyebrow">CLOUD</span><h2>AWS</h2><p>Solutions Architect · 클라우드 설계</p><span className="prep-go">면접 준비 들어가기 →</span></Link>
 <Link className="company-card" to={BASE+'/technical?track=autoever'}><span className="prep-eyebrow">IT</span><h2>현대오토에버</h2><p>1차 면접 · 시스템 운영</p><span className="prep-go">면접 준비 들어가기 →</span></Link></section>
 <Link className="prep-secondary" to={BASE+'/experience'}>내 경험 정리 보기 →</Link>
 <h2>학습 바로가기</h2>
 <nav className="company-cards" aria-label="학습 바로가기">
 {[['/web','웹 전체 내용'],['/notes','전공노트'],['/web-essentials#web-topic-9','Spring 면접 문답']].map(([to,title]) => <Link key={to} className="company-card" to={to}>{title} →</Link>)}
 </nav>
 </div>;
}

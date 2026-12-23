import { Link } from 'react-router-dom';
import StudyGoal from '../components/StudyGoal';
import ContinueCard from '../components/ContinueCard';
import { HubLinks } from '../components/HubList';

// 모든 학습 메뉴. 하려는 일(읽기, 풀기, 복습, 면접과 취업)로 묶는다
const GROUPS = [
  { title: '개념 읽기', links: [
    { to: '/notes', title: '전공노트', sub: '운영체제, 네트워크, DB 질문과 답' },
    { to: '/web-essentials', title: '웹노트', sub: 'HTTP, 세션, Spring 단골 질문' },
    { to: '/tech-blogs', title: '기업 기술블로그', sub: '새 글을 매일 모아 읽기' },
  ] },
  { title: '문제 풀기', links: [
    { to: '/exam', title: '전공필기', sub: '금융공기업, 공기업 모의고사' },
    { to: '/web', title: '웹 개발', sub: 'Java, Spring, JPA와 실무형 문제' },
    { to: '/ai', title: 'AI', sub: '머신러닝, 딥러닝, 생성형 AI' },
    { to: '/topics', title: '주제별 통합', sub: '과목별로 모아 풀기' },
    { to: '/calc', title: '계산 무한 연습', sub: '스케줄링, 서브넷 등 숫자 문제' },
    { to: '/bug-hunt', title: '버그 찾기', sub: '코드를 읽고 원인 찾기' },
  ] },
  { title: '복습과 도전', links: [
    { to: '/weak', title: '오답노트', sub: '틀린 문제를 10개씩 다시 풀기' },
    { to: '/promotion-exam', title: '승급 시험', sub: '30문제로 등급 한 단계 올리기' },
    { to: '/duel', title: '친구와 CS 대결', sub: '같은 10문제로 1:1' },
    { to: '/quests', title: '오늘의 퀘스트', sub: '문제 풀고 포인트 받기' },
  ] },
  { title: '면접과 취업', links: [
    { to: '/backend-interview', title: '백엔드 면접 총정리', sub: 'Backend, Infra, AI, CS' },
    { to: '/interview', title: '면접 연습', sub: '공통질문에 말로 답해 보기' },
    { to: '/shorts', title: '면접 Shorts', sub: '1분 영상으로 보는 면접 질문' },
    { to: '/certifications', title: '추천 자격증', sub: '시험 달력과 준비 순서' },
  ] },
];

export default function Home() {
  return (
    <div className="fade-in all-menu">
      <header className="page-header">
        <Link to="/" className="back-link">← 홈으로</Link>
        <h1>모든 학습 메뉴</h1>
        <p>읽고, 풀고, 틀린 문제는 다시 봐요. 지금 필요한 것부터 고르세요.</p>
        <StudyGoal />
      </header>
      <ContinueCard />
      {GROUPS.map(g => <HubLinks key={g.title} title={g.title} links={g.links} />)}
    </div>
  );
}

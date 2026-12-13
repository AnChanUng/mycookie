// 첫 화면 휴대폰 알림(components/HeroShowcase)에 넣을 문장. 마이쿠키가 해 주는 일을 알림 모양으로 소개한다.
// 실제로 일어나지 않은 일을 꾸며 보여 주지 않고, 지금 있는 기능만 적는다. when은 알림 오른쪽 위의 짧은 꼬리표다
export const FEATURE_NOTES = [
  { app: '학습 메일', tone: 'var(--tone-cert)', when: '매일 08:30', text: '매일 아침 실무형 문제 하나를 메일로 보내 드려요.' },
  { app: '전공필기', tone: 'var(--tone-exam)', when: '기업별 기출', text: '기업별 기출을 풀면 틀린 문제가 오답노트에 모여요.' },
  { app: '면접 연습', tone: 'var(--tone-interview)', when: '녹음', text: '녹음하며 실전처럼 답하고 모범답안으로 확인해요.' },
  { app: '실시간 대결', tone: 'var(--tone-ai)', when: '친구와', text: '친구와 같은 10문제로 겨뤄요.' },
  { app: '쿠키 도우미', tone: 'var(--tone-web)', when: 'AI', text: '모르는 개념을 물으면 출처와 함께 답해 줘요.' },
  { app: '기업 소식', tone: 'var(--tone-news)', when: '매주', text: '읽어 볼 기업 기술블로그 글을 매주 골라 드려요.' },
];

/** 휴대폰 화면에 한 번에 보일 알림 세 개. round가 올라갈 때마다 다음 세 개로 넘어가 여섯 기능을 번갈아 소개한다 */
export function buildNotes(round = 0) {
  const start = (((round % 2) + 2) % 2) * 3;
  return FEATURE_NOTES.slice(start, start + 3);
}

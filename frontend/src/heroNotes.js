// 첫 화면 휴대폰 알림(components/HeroShowcase)에 넣을 문장. 남의 일을 꾸며 보여 주지 않는다:
// 내 기록이 있으면 그걸 먼저, 모자라면 나의쿠키로 할 수 있는 일로 채운다
const FEATURES = [
  { app: '학습 메일', tone: 'var(--tone-cert)', when: '08:30', text: '오늘의 실무형 문제가 도착했어요. 같은 주제의 기업 기술블로그도 함께 읽어 보세요.' },
  { app: '전공필기', tone: 'var(--tone-exam)', when: '어제', text: '50문제를 다 풀었어요. 틀린 7문제는 오답노트에 모아 뒀어요.' },
  { app: '실시간 순위', tone: 'var(--tone-interview)', when: '1시간 전', text: '3위까지 214문제 남았어요. 지금 풀면 순위가 올라가요.' },
  { app: '친구 대결', tone: 'var(--tone-ai)', when: '어제', text: '친구가 CS 대결을 신청했어요. 같은 10문제로 겨뤄 보세요.' },
];

/** 내 기록이 있으면 그걸 먼저, 모자라면 할 수 있는 일로 채운 알림 세 개 */
export function buildNotes({ learning, membership }) {
  const mine = [];
  if (learning?.solved > 0) {
    mine.push({ app: '내 학습', tone: 'var(--tone-web)', when: '지금', text: `지금까지 ${learning.solved.toLocaleString()}문제를 풀었어요.${learning.wrongOpen ? ` 다시 볼 오답이 ${learning.wrongOpen}개 있어요.` : ''}` });
  }
  if (learning?.streak > 0) mine.push({ app: '연속 학습', tone: 'var(--tone-interview)', when: '오늘', text: `${learning.streak}일째 이어서 공부하고 있어요. 오늘도 한 문제 어때요?` });
  if (membership?.nextTier) mine.push({ app: '등급', tone: 'var(--tone-aptitude)', when: '오늘', text: `승급까지 ${membership.remaining.toLocaleString()}문제 남았어요.` });
  return [...mine, ...FEATURES.filter(f => !mine.some(m => m.app === f.app))].slice(0, 3);
}

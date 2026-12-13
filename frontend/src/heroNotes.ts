// 첫 화면 휴대폰 알림(components/HeroShowcase)에 넣을 문장. 마이쿠키가 해 주는 일을 알림 모양으로 소개한다.
// 실제로 일어나지 않은 일을 꾸며 보여 주지 않고, 지금 있는 기능만 적는다. when은 알림 오른쪽 위의 짧은 꼬리표다
export interface FeatureNote { app: string; tone: string; when: string; text: string }

export const FEATURE_NOTES: FeatureNote[] = [
  { app: '학습 메일', tone: 'var(--tone-cert)', when: '구독', text: '구독하면 매일 아침 실무형 문제 하나를 메일로 보내 드려요.' },
  { app: '기업 소식', tone: 'var(--tone-news)', when: '새 글', text: '기업 기술블로그와 뉴스룸 새 글을 모아 보여 드려요.' },
  { app: '이번 주 읽을거리', tone: 'var(--tone-web)', when: '매주', text: '읽어 볼 기술블로그 글을 한 줄 이유와 함께 골라 드려요.' },
  { app: '전공필기', tone: 'var(--tone-exam)', when: '기업별 기출', text: '기업별 기출을 풀면 틀린 문제가 오답노트에 모여요.' },
  { app: '전공노트', tone: 'var(--tone-interview)', when: '개념', text: '운영체제, 네트워크, DB 개념을 짧은 노트로 읽어요.' },
  { app: '버그 찾기', tone: 'var(--tone-aptitude)', when: '실전', text: '코드를 읽고 버그의 원인을 찾아봐요.' },
  { app: '실시간 대결', tone: 'var(--tone-ai)', when: '친구와', text: '친구와 같은 10문제로 겨뤄요.' },
  { app: '쿠키 도우미', tone: 'var(--tone-web)', when: 'AI', text: '모르는 개념을 물으면 출처와 함께 답해 줘요.' },
  { app: '자격증', tone: 'var(--tone-cert)', when: '달력', text: '추천 자격증과 시험 일정을 달력으로 봐요.' },
];

/** 휴대폰 화면에 한 번에 보일 알림 세 개. round가 올라갈 때마다 다음 세 개로 넘어가 모든 기능을 번갈아 소개한다.
 *  처음 나올 때(round 1)는 앞의 세 개(학습 메일, 기업 소식, 이번 주 읽을거리)부터 보인다 */
export function buildNotes(round = 0): FeatureNote[] {
  const sets = Math.ceil(FEATURE_NOTES.length / 3);
  const start = ((((round - 1) % sets) + sets) % sets) * 3;
  return FEATURE_NOTES.slice(start, start + 3);
}

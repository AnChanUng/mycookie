// 아직 화면 코드에 남아 있는 소유자 자료를 서버로 옮길 때만 쓴다(자료 관리 화면의 "서버로 옮기기").
// 서버로 옮긴 것을 확인하면 이 파일과 아래 자료 파일을 함께 지운다.
// 문서 하나는 자료 파일이 내보내는 값들을 이름 그대로 담는다(함수는 뺀다)
const values = module => Object.fromEntries(Object.entries(module).filter(([name, value]) => name !== 'default' && typeof value !== 'function'));

export const BUNDLED = {
  experiences: () => import('./data/experiences').then(values),
  'interview-answers': () => import('./data/chanung').then(values),
  'interview-snapshots': () => import('./data/interview-versions/20261103_ver1.json', { with: { type: 'json' } }).then(m => ({ versions: [m.default] })),
  'answer-cores': () => import('./data/answerCores').then(values),
  'portfolio-followups': () => import('./data/portfolioFollowups').then(values),
  'portfolio-topics': () => import('./data/portfolioTechQuestions').then(values),
  'prep-focus': () => import('./data/deloitteAiFocus').then(values),
  'prep-company': () => import('./data/deloitteLoyalty').then(values),
  'prep-plan': () => import('./data/woorifisInterview').then(values),
  'prep-plan-depth': () => import('./data/woorifisCsDepth').then(values),
  'others-interviews': () => import('./data/technicalInterview').then(values),
  'private-banks': () => import('./data/privateBanks').then(m => m.PRIVATE_GROUPS),
};

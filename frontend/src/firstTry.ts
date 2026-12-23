import type { QuestionStat } from './types/account';

// 정답률은 문제마다 처음 푼 결과로 한 번만 센다. 푼 횟수로 세면 같은 문제를 다시 풀 때마다 정답률이 바뀐다.
// 처음 결과(first)를 적기 전의 기록은 한 번이라도 틀렸으면 틀린 문제로 본다
export const firstTryRight = (s: QuestionStat): boolean => (s.first ? s.first === 'r' : !(Number(s.w) > 0));

// 답을 하나 더할 때 적을 처음 결과. 이미 푼 문제면 바꾸지 않는다
export const firstTryOf = (prev: QuestionStat, correct: boolean): string =>
  ((Number(prev.c) || Number(prev.w) ? firstTryRight(prev) : correct) ? 'r' : 'w');

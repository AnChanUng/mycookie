import api from './api';
import { account } from './sync';
import { visitorId } from './track';

// 이 브라우저에 남은 풀이 기록에서 한 번이라도 푼 문제를 센다. 같은 문제를 여러 번 풀어도 한 문제다
export function solvedCount() {
  let count = 0;
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith('exam-progress:')) continue;
      try { count += Object.keys(JSON.parse(localStorage.getItem(key))?.stats || {}).length; } catch { /* 깨진 기록은 건너뛴다 */ }
    }
  } catch { /* 저장소를 못 쓰는 브라우저 */ }
  return count;
}

// 마지막으로 알린 값. 방문자, 계정, 문제 수가 모두 같으면 다시 보내지 않는다
const REPORTED = 'rank:reported:v1';

// 순위와 등급에 쓰는 문제 수를 서버에 알린다. 로그인하지 않은 방문자는 이 값이 유일한 기준이라 순위를 받기 전에 부른다.
// 로그인한 기기는 계정을 함께 알려, 같은 계정의 다른 기기와 순위에서 한 줄로 합쳐지게 한다.
// 서버가 느리면 WAIT까지만 기다리고 순위를 먼저 받게 한다(알리는 요청은 뒤에서 마저 끝난다)
const WAIT = 2000;
export function reportSolved() {
  return Promise.race([sendSolved(), new Promise<void>(done => { setTimeout(done, WAIT); })]);
}

// 실패해도 순위는 보여 줘야 하므로 오류를 던지지 않는다. 알린 값을 남기지 않아 다음에 다시 보낸다
async function sendSolved() {
  const id = visitorId();
  const count = solvedCount();
  if (!id || !count) return;
  const user = account();
  const value = `${id}|${user?.id ?? user?.nickname ?? ''}|${count}`;
  try {
    if (localStorage.getItem(REPORTED) === value) return;
    await api.put('/rank/solved', { visitorId: id, count }, {
      headers: user?.token ? { Authorization: `Bearer ${user.token}` } : {}, timeout: 10000,
    });
    localStorage.setItem(REPORTED, value);
  } catch { /* 다음에 순위를 열 때 다시 보낸다 */ }
}

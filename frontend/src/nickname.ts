const KEY = 'lounge:nickname';
// 오락실 순위판에 쓰던 이름이 있으면 그대로 이어 쓴다
const ARCADE_KEY = 'arcade:nickname';
export const NICKNAME_MAX = 20;

const ADJECTIVES = ['졸린', '배고픈', '열공하는', '합격할', '씩씩한', '차분한', '든든한', '느긋한'];
const ANIMALS = ['수달', '고양이', '판다', '펭귄', '다람쥐', '올빼미', '거북이', '여우'];
const pick = (list: string[]): string => list[Math.floor(Math.random() * list.length)];

export const cleanNickname = (value: string): string => value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NICKNAME_MAX);

export function savedNickname(): string {
  try {
    return localStorage.getItem(KEY) || cleanNickname(localStorage.getItem(ARCADE_KEY) || '');
  } catch {
    return '';
  }
}

export function saveNickname(name: string): void {
  try { localStorage.setItem(KEY, name); } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event('nickname:change'));
}

export function onNicknameChange(listener: () => void): () => void {
  window.addEventListener('nickname:change', listener);
  const changed = (event: StorageEvent) => { if (event.key === KEY || event.key === null) listener(); };
  window.addEventListener('storage', changed);
  return () => { window.removeEventListener('nickname:change', listener); window.removeEventListener('storage', changed); };
}

// 자동으로 지은 이름: "형용사 동물"에 네 자리 숫자를 붙인다. 형용사와 동물만으로는 64가지뿐이라
// 방문자가 늘면 거의 다 겹쳐 채팅 입장이 "이미 사용 중인 닉네임"으로 계속 막혔다
export function autoNickname(): string {
  return `${pick(ADJECTIVES)} ${pick(ANIMALS)} ${1000 + Math.floor(Math.random() * 9000)}`.slice(0, NICKNAME_MAX);
}

// 내가 정한 이름이 아니라 자동으로 지은 이름인지(예전 형식인 숫자 없는 "형용사 동물"도 포함)
const AUTO_PATTERN = new RegExp(`^(${ADJECTIVES.join('|')}) (${ANIMALS.join('|')})( \\d{4})?$`);
export const isAutoNickname = (name?: string | null): boolean => AUTO_PATTERN.test(String(name || ''));

// 자동으로 지은 이름이 다른 사람과 겹쳤을 때 새로 지어 기억한다
export function rerollNickname(): string {
  const name = autoNickname();
  saveNickname(name);
  return name;
}

// 채팅과 순위에 쓸 이름. 정한 적이 없으면 하나 지어서 기억해 둔다
export function myNickname(): string {
  let name = savedNickname();
  if (!name) {
    name = autoNickname();
    saveNickname(name);
  }
  return name;
}

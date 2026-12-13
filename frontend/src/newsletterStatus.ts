import api from './api';

// 학습 메일 구독을 받을 수 있는지(메일 서버 준비 여부). 상단 버튼과 아래 구독 칸이 같이 쓰므로 한 번만 묻는다
let pending: Promise<boolean> | null = null;

export function loadNewsletterEnabled(): Promise<boolean> {
  if (!pending) {
    pending = api.get('/newsletter/status')
      .then(({ data }) => !!data?.enabled)
      .catch(() => { pending = null; return false; });
  }
  return pending;
}

export async function subscribeNewsletter(email: string): Promise<void> {
  await api.post('/newsletter/subscribe', { email: email.trim() }, { timeout: 90000 });
}

// 메일로 받은 6자리 인증 번호를 확인하면 구독이 시작된다
export async function verifyNewsletter(email: string, code: string): Promise<void> {
  await api.post('/newsletter/verify', { email: email.trim(), code: code.trim() }, { timeout: 30000 });
}

// 구독 해지: 구독한 이메일로 6자리 번호를 받고(request), 번호가 맞으면 바로 해지되고 이메일도 지워진다
export async function requestUnsubscribe(email: string): Promise<void> {
  await api.post('/newsletter/unsubscribe/request', { email: email.trim() }, { timeout: 90000 });
}

export async function confirmUnsubscribe(email: string, code: string): Promise<void> {
  await api.post('/newsletter/unsubscribe/verify', { email: email.trim(), code: code.trim() }, { timeout: 30000 });
}

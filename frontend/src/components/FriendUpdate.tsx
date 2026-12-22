import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { loadKakaoShare } from './kakaoUpdateShare';

const kakaoKey = import.meta.env.VITE_KAKAO_JS_KEY;
const providers = [
  { name: 'Claude', url: 'https://claude.ai/' },
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Gemini', url: 'https://gemini.google.com/' },
];
const tones: Record<string, string> = {
  light: '가볍게, 근황과 요즘 한 일 위주로',
  candid: '조금 솔직하게, 요즘 한 일과 내 고민을 함께',
  deep: '깊고 진솔하게, 내가 직접 표현한 감정과 고민을 담아',
};

export default function FriendUpdate() {
  const [days, setDays] = useState(30);
  const [tone, setTone] = useState('light');
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [kakao, setKakao] = useState<KakaoSdk | null>(null);
  const promptField = useRef<HTMLTextAreaElement>(null);
  const draftField = useRef<HTMLTextAreaElement>(null);
  const message = draft.trim();
  const canShare = typeof navigator.share === 'function';
  const prompt = [
    `우리가 나눈 대화 중 네가 확인할 수 있는 최근 ${days}일의 내용을 바탕으로 친구 한 명에게 보낼 카톡 근황을 써 줘.`,
    `${tones[tone]} 자연스러운 1인칭 반말로 써 줘.`,
    '내가 실제로 말한 일과 생각만 써 줘. 확인할 수 없는 대화나 사실은 지어내지 말고, 기록이 부족하면 어떤 내용을 더 알려주면 되는지 물어봐 줘.',
    '이름, 연락처, 상세 주소, 회사 내부 정보, 민감한 사생활, 타인을 알아볼 수 있는 내용은 빼 줘.',
    '제목, 분석, 설명 없이 바로 복사할 수 있는 메시지 본문만 200자 이내로 써 줘.',
  ].join('\n');

  useEffect(() => {
    if (!kakaoKey) return;
    let active = true;
    loadKakaoShare(kakaoKey).then(sdk => {
      if (active) setKakao(sdk);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function copy(value: string, field: RefObject<HTMLTextAreaElement | null>, feedback: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(feedback);
    } catch {
      const input = field.current;
      const preview = input?.closest('details');
      if (preview) preview.open = true;
      input?.focus();
      input?.select();
      setNotice('선택된 문구를 직접 복사해 주세요.');
    }
  }

  async function share() {
    setNotice('');
    try {
      await navigator.share({ text: message });
    } catch (error) {
      if (error.name !== 'AbortError') setNotice('기기 공유를 열지 못했어요. 복사를 이용해 주세요.');
    }
  }

  function shareToKakao() {
    setNotice('');
    try {
      const home = new URL('/', window.location.origin).href;
      kakao.Share.sendDefault({
        objectType: 'text', text: message, link: { webUrl: home, mobileWebUrl: home },
      });
    } catch {
      setNotice('카카오톡 공유를 열지 못했어요. 복사를 이용해 주세요.');
    }
  }

  return <div className="friend-update-content">
    <section className="friend-update-step" aria-label="AI에 근황 요청하기">
      <h3>1. 평소 쓰던 AI에 물어보기</h3>
      <p>기간과 말투를 고른 뒤, 프롬프트를 기존 AI 대화에 붙여넣으세요.</p>
      <div className="friend-update-options">
        <label className="friend-update-field">기간
          <select value={days} onChange={e => { setDays(Number(e.target.value)); setNotice(''); }}>
            {[7, 30, 90].map(value => <option key={value} value={value}>최근 {value}일</option>)}
          </select>
        </label>
        <label className="friend-update-field">말투
          <select value={tone} onChange={e => { setTone(e.target.value); setNotice(''); }}>
            <option value="light">가벼운 근황</option>
            <option value="candid">조금 솔직한 근황</option>
            <option value="deep">깊고 진솔한 근황</option>
          </select>
        </label>
      </div>
      <div className="friend-update-actions">
        <button type="button" className="ds-btn ds-btn--primary ds-btn--sm"
          onClick={() => copy(prompt, promptField, '프롬프트를 복사했어요. AI 대화에 붙여넣으세요.')}>프롬프트 복사</button>
        <div className="friend-update-providers">
          {providers.map(provider => <a className="ds-btn ds-btn--ghost ds-btn--sm" key={provider.name}
            href={provider.url} target="_blank" rel="noopener noreferrer">{provider.name}</a>)}
        </div>
      </div>
      <details className="friend-update-preview">
        <summary>프롬프트 미리 보기</summary>
        <textarea ref={promptField} aria-label="근황 요청 프롬프트" value={prompt} readOnly rows={4} />
      </details>
    </section>

    <section className="friend-update-step" aria-label="AI 답변 붙여넣고 보내기">
      <h3>2. 답변을 다듬고 공유하기</h3>
      <label className="friend-update-field">보낼 메시지
        <textarea ref={draftField} rows={4} maxLength={2000} value={draft}
          placeholder="AI가 써 준 근황을 붙여넣고, 친구에게 보낼 문장을 다듬으세요."
          onChange={e => { setDraft(e.target.value); setNotice(''); }} />
      </label>
      <small>공유 전에 민감한 내용이나 다른 사람의 이름이 들어갔는지 확인해 주세요.</small>
      <div className="friend-update-actions">
        {kakao && <button type="button" className="ds-btn ds-btn--primary ds-btn--sm"
          disabled={!message || message.length > 200} onClick={shareToKakao}>카카오톡 공유</button>}
        {canShare && <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm"
          disabled={!message} onClick={share}>기기 공유</button>}
        <button type="button" className={`ds-btn ds-btn--sm ${kakao || canShare ? 'ds-btn--ghost' : 'ds-btn--primary'}`}
          disabled={!message} onClick={() => copy(message, draftField, '메시지를 복사했어요. 카카오톡 대화창에 붙여넣으세요.')}>메시지 복사</button>
      </div>
      {kakao && message.length > 200 && <small>카카오톡 공유 버튼은 200자까지 지원해요. 긴 메시지는 복사해 붙여넣으세요.</small>}
      {!kakao && <small>메시지를 복사해 카카오톡 대화창에 붙여넣을 수 있어요.</small>}
    </section>
    <div className="friend-update-status" role="status">{notice}</div>
  </div>;
}

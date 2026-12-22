import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api';
import { membershipHeaders, refreshMembership } from '../membership';
import './PromotionAnnouncements.css';
import { CookieIcon } from './TierBadge';
import { tierFromName } from '../membership';
import { TIER_COLORS } from '../profileLook';

// 서버가 보내는 승급 소식 하나(GET /promotions/stream). major가 false면 등급 안의 단계만 오른 것이다
interface PromotionNotice { id: string; nickname: string; tierName: string; major?: boolean }

const SHOW_MS = 12000;
const SPARKS = [0, 1, 2, 3, 4, 5];

// 승급 알림: 화면을 덮지 않는 작은 카드. 풀던 문제나 채점 결과를 가리지 않게 구석에 뜨고, 초점을 빼앗지 않는다
function Celebration({ notice, dismiss }: { notice: PromotionNotice; dismiss: () => void }) {
  const card = useRef<HTMLElement>(null);
  const outside = useRef<HTMLElement | null>(null);
  // 마우스와 초점을 따로 기억한다. 한쪽만 빠져나가도 다른 쪽이 남아 있으면 계속 멈춰 둔다
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const tier = tierFromName(notice.tierName) || 'GOLD';
  // 마우스를 올리거나 초점이 들어와 있는 동안에는 닫히지 않는다
  useEffect(() => {
    if (paused) return undefined;
    const timer = setTimeout(dismiss, SHOW_MS);
    return () => clearTimeout(timer);
  }, [paused, dismiss]);
  // 카드 안에 초점이 있을 때 닫으면, 카드 밖에서 마지막으로 초점이 있던 곳으로 돌려준다
  const close = useCallback(() => {
    if (card.current?.contains(document.activeElement) && outside.current?.isConnected) outside.current.focus?.();
    dismiss();
  }, [dismiss]);
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const keydown = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    const focusin = (event: FocusEvent) => { if (!card.current?.contains(event.target as Node)) outside.current = event.target as HTMLElement; };
    outside.current = document.activeElement as HTMLElement;
    document.addEventListener('keydown', keydown);
    document.addEventListener('focusin', focusin);
    return () => {
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('focusin', focusin);
    };
  }, [close]);
  return <aside ref={card} className={`promotion-card${paused ? ' is-paused' : ''}`} role="status" aria-live="polite" aria-atomic="true"
    style={{ '--tier-color': TIER_COLORS[tier] }}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <div className="promotion-medal" aria-hidden="true">
      <CookieIcon tier={tier} />
      {SPARKS.map(i => <i key={i} style={{ '--i': i }} />)}
    </div>
    <div className="promotion-text">
      <span className="promotion-label">티어 승급</span>
      <strong className="promotion-tier">{notice.tierName}</strong>
      <p>{notice.nickname}님이 새 등급에 올랐어요. 축하해요!</p>
    </div>
    <button type="button" className="promotion-close" onClick={close} aria-label="승급 알림 닫기"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    <span className="promotion-timer" aria-hidden="true" />
  </aside>;
}

export default function PromotionAnnouncements() {
  const [notices, setNotices] = useState<PromotionNotice[]>([]);
  const dismiss = useCallback(() => setNotices(previous => previous.slice(1)), []);
  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const source = new EventSource(`${api.defaults.baseURL}/promotions/stream`);
    const seen = new Set();
    let alive = true;
    const show = (data: PromotionNotice) => { if (alive) setNotices(previous => [...previous, data]); };
    const receive = (event: MessageEvent) => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      if (!data || typeof data.id !== 'string' || typeof data.nickname !== 'string' || typeof data.tierName !== 'string' || seen.has(data.id)) return;
      seen.add(data.id);
      if (seen.size > 300) seen.delete(seen.values().next().value);
      // 등급 자체가 오른 승급(금, 다이아, 루비 등)만 모두에게 띄운다. 단계만 오른 승급은 내 것일 때만 띄운다
      if (data.major === false) {
        api.get('/membership', { headers: membershipHeaders(), timeout: 15000 })
          .then(({ data: me }) => { if (me?.nickname && me.nickname === data.nickname) { show(data); refreshMembership(); } })
          .catch(() => {});
        return;
      }
      show(data);
      refreshMembership();
    };
    source.addEventListener('promotion', receive);
    return () => { alive = false; source.removeEventListener('promotion', receive); source.close(); };
  }, []);
  return notices.length ? <Celebration key={notices[0].id} notice={notices[0]} dismiss={dismiss} /> : null;
}

import { useEffect, useRef, useState } from 'react';
import api from '../api';
import { account } from '../sync';
import { membershipHeaders, useMembership } from '../membership';
import { setMyProfile, useMyProfile } from '../profileStore';
import { describeItem } from '../data/profileOptions';
import type { Profile } from '../types/account';
import ProfileCard from './ProfileCard';
import ProfileAvatar from './ProfileAvatar';
import './ShopTryOn.css';

const KIND_NAMES: Record<string, string> = { avatar: '아이콘', theme: '테마', frame: '테두리' };
const EMPTY: Omit<Profile, 'owned'> = { avatar: null, theme: null, frame: null, bio: '', goal: '', interests: [] };

type Note = { ok: boolean; text: string };
type ShopItem = { key: string; price: number };
type ShopTryOnProps = {
  tried: Record<string, string>;
  shop: ShopItem[];
  owned: string[];
  balance: number;
  /** 사는 중인 품목 키. 비어 있으면 쉬는 중 */
  busy: string;
  message: Note | null;
  buy: (item: ShopItem) => void;
  takeOff: (kind: string) => void;
  onClose: () => void;
};

// 상점 입어보기. 사기 전에 내 프로필에 씌운 모습을 보여 준다. 종류별로 하나씩 함께 입을 수 있다.
// tried: { avatar: 'avatar:🪐', theme: 'theme:eclipse' }처럼 종류마다 입어 본 품목 키
export default function ShopTryOn({ tried, shop, owned, balance, busy, message, buy, takeOff, onClose }: ShopTryOnProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const profile = useMyProfile();
  const tier = useMembership(0);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  // 먼저 닫아야 브라우저가 누른 버튼으로 초점을 돌려준다
  const dismiss = () => { ref.current?.close(); onClose(); };

  const items = Object.values(tried).map(key => ({ ...describeItem(key), key, price: shop.find(i => i.key === key)?.price ?? 0, has: owned.includes(key) }));
  const look = { ...EMPTY, ...profile, ...Object.fromEntries(items.map(i => [i.kind, i.value])) };
  const toBuy = items.filter(i => !i.has);
  const total = toBuy.reduce((sum, i) => sum + i.price, 0);
  const worn = !!profile && items.every(i => profile[i.kind] === i.value);

  // 산 것만 골랐을 때 지금 모습을 그대로 내 프로필에 저장한다
  const apply = async () => {
    setSaving(true); setNote(null);
    try {
      const { avatar, theme, frame, bio, goal, interests } = look;
      const { data } = await api.put('/me/profile', { avatar, theme, frame, bio, goal, interests }, { headers: membershipHeaders(), timeout: 15000 });
      setMyProfile(data);
      setNote({ ok: true, text: '프로필에 적용했어요.' });
    } catch (error) {
      setNote({ ok: false, text: error?.response?.data?.error || '적용하지 못했어요. 잠시 후 다시 시도해 주세요.' });
    } finally { setSaving(false); }
  };
  const shown = note || message;

  return <dialog ref={ref} className="try-on" aria-labelledby="try-on-title" onCancel={e => { e.preventDefault(); dismiss(); }} onClick={e => { if (e.target === ref.current) dismiss(); }}>
    <div className="try-on-body">
      <header><h2 id="try-on-title">입어보기</h2><button type="button" className="try-on-close" onClick={dismiss} aria-label="닫기">×</button></header>
      <ProfileCard user={{ nickname: account()?.nickname }} profile={look} tier={tier} compact label="입어본 프로필" />
      {look.avatar && <p className="try-on-small"><span>채팅과 순위에서는</span><ProfileAvatar look={look} size={28} /><b>{account()?.nickname}</b></p>}

      <ul className="try-on-items">
        {items.map(i => <li key={i.key}>
          <div><b>{i.label}</b><span>{i.has ? '보유 중' : `${i.price.toLocaleString()}P`}</span></div>
          {items.length > 1 && <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => { setNote(null); takeOff(i.kind); }} aria-label={`${i.label} 벗기`}>벗기</button>}
          {!i.has && <button type="button" className={`ds-btn ds-btn--sm ${balance < i.price ? 'ds-btn--ghost' : 'ds-btn--primary'}`} disabled={balance < i.price || !!busy} onClick={() => { setNote(null); buy(i); }}>
            {busy === i.key ? '사는 중…' : balance < i.price ? `${(i.price - balance).toLocaleString()}P 부족` : '사기'}
          </button>}
        </li>)}
      </ul>
      {toBuy.length > 1 && <p className="try-on-total">모두 사면 <b>{total.toLocaleString()}P</b>, 지금 <b>{balance.toLocaleString()}P</b> 있어요.</p>}
      {shown && <p className={`try-on-note${shown.ok ? '' : ' bad'}`} role={shown.ok ? 'status' : 'alert'}>{shown.text}</p>}

      <footer>
        {!toBuy.length && profile && <button type="button" className="ds-btn ds-btn--primary" disabled={worn || saving} onClick={apply}>{worn ? '지금 쓰고 있어요' : saving ? '적용하는 중…' : '이대로 적용'}</button>}
        <button type="button" className="ds-btn ds-btn--ghost" onClick={dismiss}>{Object.keys(KIND_NAMES).some(k => !tried[k]) ? `${Object.keys(KIND_NAMES).filter(k => !tried[k]).map(k => KIND_NAMES[k]).join(', ')}도 골라 보기` : '닫기'}</button>
      </footer>
    </div>
  </dialog>;
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TIER_NAMES } from '../membership';
import { PROFILE_AVATARS, PROFILE_FRAMES, PROFILE_INTERESTS, PROFILE_MAX_INTERESTS, PROFILE_MAX_TEXT, PROFILE_THEMES, SHOP_AVATARS, SHOP_AVATAR_RARITY, canUse, itemKey, rarityClass } from '../data/profileOptions';
import type { ProfileEdit } from '../myProfileData';
import { initialOf } from '../profileLook';
import type { Account, TierKey } from '../types/account';

// 테마와 테두리의 고르기 항목. 등급(minTier)이나 상점(shop)으로 열린다
interface LockedOption { key: string; minTier?: string; shop?: boolean }
type Theme = (typeof PROFILE_THEMES)[number];
type Frame = (typeof PROFILE_FRAMES)[number];

const length = (text?: string | null) => [...(text || '')].length;
const lockLabel = (option: LockedOption) => (option.shop ? '상점' : `${TIER_NAMES[option.minTier as TierKey]}부터`);

// 쓸 수 있는 것을 먼저 보여 주고, 잠긴 것은 "잠긴 n개 보기"를 눌러야 펼친다
function splitLocked<T extends LockedOption>(kind: string, options: T[], tier: string | undefined, owned: string[]) {
  const open = options.filter(o => canUse(kind, o, tier, owned));
  const locked = options.filter(o => !canUse(kind, o, tier, owned));
  return { open, locked };
}

function LockedToggle({ count, shown, onToggle, noun }: { count: number; shown: boolean; onToggle: () => void; noun: string }) {
  if (!count) return null;
  return <button type="button" className="profile-locked-toggle" aria-expanded={shown} onClick={onToggle}>
    {shown ? `잠긴 ${noun} 접기` : `잠긴 ${noun} ${count}개 보기`}
  </button>;
}

type ProfileEditorProps = {
  user: Account;
  tier?: string;
  owned: string[];
  draft: ProfileEdit;
  setDraft: (update: (draft: ProfileEdit) => ProfileEdit) => void;
  busy: boolean;
  dirty: boolean;
  onSave: () => void;
  onReset: () => void;
  message?: string;
};

// 내 계정 > 프로필 꾸미기의 고르는 칸. 고르는 대로 위 미리보기 카드에 바로 보인다
export default function ProfileEditor({ user, tier, owned, draft, setDraft, busy, dirty, onSave, onReset, message }: ProfileEditorProps) {
  const [lockedShown, setLockedShown] = useState({ theme: false, frame: false });
  const initial = initialOf(user);
  const ownedAvatars = SHOP_AVATARS.filter(a => owned.includes(itemKey('avatar', a)));
  const themes = splitLocked('theme', PROFILE_THEMES, tier, owned);
  const frames = splitLocked('frame', PROFILE_FRAMES, tier, owned);
  const tooLong = length(draft.bio) > PROFILE_MAX_TEXT || length(draft.goal) > PROFILE_MAX_TEXT;
  const toggleInterest = (key: string) => setDraft(d => {
    const has = d.interests.includes(key);
    if (!has && d.interests.length >= PROFILE_MAX_INTERESTS) return d;
    return { ...d, interests: has ? d.interests.filter(k => k !== key) : [...d.interests, key] };
  });
  const flip = (kind: 'theme' | 'frame') => setLockedShown(s => ({ ...s, [kind]: !s[kind] }));
  const themeButton = (t: Theme) => {
    const usable = canUse('theme', t, tier, owned);
    const on = (draft.theme || 'basic') === t.key;
    return <button type="button" key={t.key} className={on ? 'on' : ''} aria-pressed={on} disabled={!usable}
      style={{ '--swatch': t.color, ...(t.gradient && { '--swatch-bg': t.swatch || t.gradient }) }} onClick={() => setDraft(d => ({ ...d, theme: t.key === 'basic' ? null : t.key }))}
      aria-label={usable ? `${t.label} 테마` : `${t.label} 테마, ${lockLabel(t)}`}>
      <i aria-hidden="true" /><span>{t.label}{t.rarity && <em className={`profile-rarity ${rarityClass(t.rarity)}`}>{t.rarity}</em>}</span>{!usable && <small>{t.shop ? '🛒' : '🔒'} {lockLabel(t)}</small>}
    </button>;
  };
  const frameButton = (f: Frame) => {
    const usable = canUse('frame', f, tier, owned);
    const on = (draft.frame || 'none') === f.key;
    return <button type="button" key={f.key} className={on ? 'on' : ''} aria-pressed={on} disabled={!usable}
      onClick={() => setDraft(d => ({ ...d, frame: f.key === 'none' ? null : f.key }))}
      aria-label={usable ? f.label : `${f.label}, ${lockLabel(f)}`}>
      <span className={`profile-frame-sample pf-small${f.key !== 'none' ? ` frame-${f.key}` : ''}`} aria-hidden="true">{initial}</span>
      <span>{f.label}</span>{!usable && <small>{f.shop ? '🛒' : '🔒'} {lockLabel(f)}</small>}
    </button>;
  };

  return <div className="profile-editor">
    <fieldset className="mypage-card">
      <legend>대표 아이콘</legend>
      <div className="profile-avatar-grid">
        <button type="button" className={!draft.avatar ? 'on' : ''} aria-pressed={!draft.avatar} onClick={() => setDraft(d => ({ ...d, avatar: null }))}
          aria-label="닉네임 첫 글자 쓰기">{initial}</button>
        {[...PROFILE_AVATARS, ...ownedAvatars].map(a => (
          <button type="button" key={a} className={draft.avatar === a ? 'on' : ''} aria-pressed={draft.avatar === a}
            onClick={() => setDraft(d => ({ ...d, avatar: a }))} aria-label={`아이콘 ${a}${(SHOP_AVATAR_RARITY as Record<string, string>)[a] ? `, ${(SHOP_AVATAR_RARITY as Record<string, string>)[a]}` : ''}`} data-rarity={rarityClass((SHOP_AVATAR_RARITY as Record<string, string>)[a]) || undefined}>{a}</button>
        ))}
      </div>
    </fieldset>

    <fieldset className="mypage-card">
      <legend>카드 테마 <small>쓸 수 있는 테마 {themes.open.length}개</small></legend>
      <div className="profile-theme-pick">
        {themes.open.map(themeButton)}
        {lockedShown.theme && themes.locked.map(themeButton)}
      </div>
      <p className="profile-pick-foot">
        <LockedToggle count={themes.locked.length} shown={lockedShown.theme} onToggle={() => flip('theme')} noun="테마" />
        <span>등급이 오르면 더 열리고, <Link to="/shop">포인트 상점</Link>에서 살 수도 있어요</span>
      </p>
    </fieldset>

    <fieldset className="mypage-card">
      <legend>아이콘 테두리 <small>쓸 수 있는 테두리 {frames.open.filter(f => f.key !== 'none').length}개</small></legend>
      <div className="profile-frame-pick">
        {frames.open.map(frameButton)}
        {lockedShown.frame && frames.locked.map(frameButton)}
      </div>
      <p className="profile-pick-foot"><LockedToggle count={frames.locked.length} shown={lockedShown.frame} onToggle={() => flip('frame')} noun="테두리" /></p>
    </fieldset>

    <fieldset className="mypage-card">
      <legend>소개</legend>
      <label>
        <span>한 줄 소개 <small>{length(draft.bio)}/{PROFILE_MAX_TEXT}</small></span>
        <input value={draft.bio} maxLength={PROFILE_MAX_TEXT * 2} placeholder="예: 백엔드 개발자를 준비하고 있어요"
          onChange={e => setDraft(d => ({ ...d, bio: e.target.value }))} aria-label="한 줄 소개" />
      </label>
      <label>
        <span>목표 <small>{length(draft.goal)}/{PROFILE_MAX_TEXT}</small></span>
        <input value={draft.goal} maxLength={PROFILE_MAX_TEXT * 2} placeholder="예: 12월까지 금 쿠키 달성"
          onChange={e => setDraft(d => ({ ...d, goal: e.target.value }))} aria-label="목표" />
      </label>
      <div className="profile-interest-field">
        <span>관심 분야 <small>{draft.interests.length}/{PROFILE_MAX_INTERESTS}</small></span>
        <div className="profile-interest-pick" role="group" aria-label="관심 분야">
          {PROFILE_INTERESTS.map(i => {
            const on = draft.interests.includes(i.key);
            return <button type="button" key={i.key} className={on ? 'on' : ''} aria-pressed={on}
              disabled={!on && draft.interests.length >= PROFILE_MAX_INTERESTS} onClick={() => toggleInterest(i.key)}>{i.label}</button>;
          })}
        </div>
      </div>
    </fieldset>

    <div className="profile-editor-actions">
      {message && <p className="profile-message" role="status">{message}</p>}
      <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" disabled={busy || !dirty} onClick={onReset}>되돌리기</button>
      <button type="button" className="ds-btn ds-btn--primary ds-btn--sm" disabled={busy || !dirty || tooLong} onClick={onSave}>{busy ? '저장하는 중…' : '저장'}</button>
    </div>
  </div>;
}

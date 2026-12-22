import { TIER_NAMES } from '../membership';
import { PROFILE_INTERESTS, SHOP_AVATAR_RARITY, TIER_ORDER, isUnlocked, rarityClass } from '../data/profileOptions';
import { TIER_COLORS, TIER_FRAMES, TIER_THEMES, frameOf, initialOf, progressOf, themeOf } from '../profileLook';

import type { Membership, Profile, TierKey } from '../types/account';
import TierBadge from './TierBadge';
import LineIcon from './LineIcon';
import './ProfileCard.css';
import '../styles/profile-frames.css';

type CardUser = { nickname?: string | null };

const labelOf = (key: string) => PROFILE_INTERESTS.find(i => i.key === key)?.label || key;

// 대표 아이콘(고른 이모지 또는 닉네임 첫 글자)과 테두리. 카드, 내 계정 왼쪽 영역이 같이 쓴다
export function ProfileAvatar({ user, profile, className = '' }: { user?: CardUser | null; profile?: Partial<Profile> | null; className?: string }) {
  const frame = frameOf(profile);
  const rarity = rarityClass((SHOP_AVATAR_RARITY as Record<string, string>)[profile?.avatar]);
  return <span className={`profile-avatar${profile?.avatar ? ' emoji' : ''}${frame ? ` frame-${frame}` : ''}${rarity ? ` avatar-${rarity}` : ''}${className ? ` ${className}` : ''}`} aria-hidden="true">
    {profile?.avatar || initialOf(user)}
  </span>;
}

// 지금 등급 바로 다음 등급과, 그 등급이 되면 열리는 테마, 테두리
function nextRewards(tier: string) {
  const next = TIER_ORDER[TIER_ORDER.indexOf(tier || 'BRONZE') + 1];
  if (!next) return null;
  const items = [...TIER_THEMES.filter(t => t.minTier === next).map(t => `${t.label} 테마`),
    ...TIER_FRAMES.filter(f => f.minTier === next).map(f => f.label)];
  return items.length ? { tier: next, items } : null;
}

// 프로필 카드. 테마 색 배너 위에 큰 아이콘을 걸친다.
// compact: 꾸미기 화면의 미리보기(이름, 소개, 관심 분야까지만). 아니면 숫자 칸, 경험치 막대, 등급 보상 모음까지 보여 준다
type ProfileCardProps = {
  user: CardUser;
  profile: Partial<Profile>;
  tier?: { membership: Membership | null; loading?: boolean };
  compact?: boolean;
  label?: string;
};
export default function ProfileCard({ user, profile, tier, compact = false, label = '내 프로필' }: ProfileCardProps) {
  const m = tier?.membership;
  const percent = Math.round(progressOf(m) * 100);
  const initial = initialOf(user);
  const theme = themeOf(profile);
  const frame = frameOf(profile);
  const rewards = m ? nextRewards(m.tier) : null;
  const lockText = (minTier: string) => `${TIER_NAMES[minTier as TierKey]}부터`;
  const unlockedThemes = TIER_THEMES.filter(t => isUnlocked(t.minTier, m?.tier)).length;
  const unlockedFrames = TIER_FRAMES.filter(f => isUnlocked(f.minTier, m?.tier)).length;

  return (
    <section className={`profile-card${compact ? ' is-compact' : ''}${theme.rarity ? ` theme-${rarityClass(theme.rarity)}` : ''}`} aria-label={label} style={{ '--profile-accent': theme.color, '--tier-color': TIER_COLORS[m?.tier] || TIER_COLORS.BRONZE, ...(theme.gradient && { '--profile-gradient': theme.gradient }) }}>
      <div className="profile-banner">
        {m && <div className="profile-emblem" aria-hidden="true"><TierBadge tier={m.tier} division={m.division} /></div>}
      </div>

      <div className="profile-body">
        <div className="profile-head">
          <ProfileAvatar user={user} profile={profile} />
          <div className="profile-who">
            <div className="profile-name">
              <strong>{user.nickname}</strong>
              {m && <span className="profile-tier-name">{m.tierName || TIER_NAMES[m.tier]}</span>}
            </div>
            <p className={`profile-bio${profile.bio ? '' : ' is-empty'}`}>{profile.bio || '한 줄 소개를 적어 보세요.'}</p>
            {profile.interests.length > 0 && (
              <ul className="profile-interests" aria-label="관심 분야">
                {profile.interests.map(k => <li key={k}>#{labelOf(k)}</li>)}
              </ul>
            )}
          </div>
        </div>

        {!compact && <>
          <div className="profile-stats">
            <div><span>누적 문제</span><b>{m ? m.solvedCount.toLocaleString() : '–'}</b></div>
            <div><span>지금 등급</span><b>{m ? (m.tierName || TIER_NAMES[m.tier]) : '–'}</b></div>
            <div><span>{m && m.nextThreshold == null ? '등급' : '다음 단계까지'}</span><b>{!m ? '–' : m.nextThreshold == null ? '최고 등급' : `${m.remaining.toLocaleString()}문제`}</b></div>
          </div>

          <div className="profile-xp">
            <div className="profile-xp-text">
              {profile.goal ? <span className="profile-goal">🎯 {profile.goal}</span> : <span className="profile-goal is-empty">목표를 정해 보세요</span>}
              {tier?.loading ? <span>등급을 불러오는 중…</span>
                : !m ? <span>등급을 불러오지 못했어요.</span>
                : m.nextThreshold == null ? <span><b>MAX</b></span>
                : <span>{m.tierName || TIER_NAMES[m.tier]} → <b>{m.nextTierName || TIER_NAMES[m.nextTier]}</b>, {percent}%</span>}
            </div>
            {m && <span className="profile-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="다음 등급까지 진행">
              <i style={{ width: `${percent}%` }} />
            </span>}
          </div>

          <details className="profile-collection">
            <summary className="profile-collection-head">
              <strong>등급 보상</strong>
              <span>테마 {unlockedThemes}/{TIER_THEMES.length}, 테두리 {unlockedFrames}/{TIER_FRAMES.length}</span>
              <LineIcon name="chevron" size={16} />
            </summary>
            <ul className="profile-slots" aria-label="등급 보상 모음">
              {TIER_THEMES.map(t => {
                const open = isUnlocked(t.minTier, m?.tier);
                return <li key={`t-${t.key}`} className={`profile-slot${open ? '' : ' locked'}${profile.theme === t.key || (!profile.theme && t.key === 'basic') ? ' on' : ''}`}
                  title={open ? `${t.label} 테마` : `${t.label} 테마, ${lockText(t.minTier)}`} style={{ '--swatch': t.color, '--lock': TIER_COLORS[t.minTier] }}>
                  <i className="profile-slot-swatch" aria-hidden="true" />{!open && <em aria-hidden="true">🔒</em>}
                  <span className="sr-only">{open ? `${t.label} 테마` : `${t.label} 테마, ${lockText(t.minTier)}`}</span>
                </li>;
              })}
              {TIER_FRAMES.filter(f => f.key !== 'none').map(f => {
                const open = isUnlocked(f.minTier, m?.tier);
                return <li key={`f-${f.key}`} className={`profile-slot frame-slot${open ? '' : ' locked'}${frame === f.key ? ' on' : ''}`}
                  title={open ? f.label : `${f.label}, ${lockText(f.minTier)}`} style={{ '--lock': TIER_COLORS[f.minTier] }}>
                  <span className={`profile-slot-ring pf-small frame-${f.key}`} aria-hidden="true">{initial}</span>{!open && <em aria-hidden="true">🔒</em>}
                  <span className="sr-only">{open ? f.label : `${f.label}, ${lockText(f.minTier)}`}</span>
                </li>;
              })}
            </ul>
            {rewards && <p className="profile-rewards"><span aria-hidden="true">🎁</span> <b style={{ color: TIER_COLORS[rewards.tier] }}>{TIER_NAMES[rewards.tier as TierKey]}</b>가 되면 열려요: {rewards.items.join(', ')}</p>}
          </details>
        </>}
      </div>
    </section>
  );
}

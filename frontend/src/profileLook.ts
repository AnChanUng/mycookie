import { PROFILE_FRAMES, PROFILE_THEMES } from './data/profileOptions';

// 프로필 카드, 내 계정 화면이 같이 쓰는 모양 계산
// 등급 보상(상점 아이템 제외)
export const TIER_THEMES = PROFILE_THEMES.filter(t => !t.shop);
export const TIER_FRAMES = PROFILE_FRAMES.filter(f => !f.shop);
// 등급마다 이름표 색(배너의 등급 문장, 보상 칸의 잠금 표시에 쓴다)
export const TIER_COLORS: Record<string, string> = { BRONZE: '#b8743f', SILVER: '#7d8c9c', GOLD: '#c18a25', DIAMOND: '#1e8fd2', RUBY: '#d6335f' };

// 프로필과 등급에서 이 계산이 읽는 칸
interface LookProfile { theme?: string | null; frame?: string | null }
interface TierProgress { nextThreshold?: number | null; currentThreshold?: number | null; solvedCount: number }

export const themeOf = (profile?: LookProfile | null) => PROFILE_THEMES.find(t => t.key === profile?.theme) || PROFILE_THEMES[0];
export const frameOf = (profile?: LookProfile | null): string | null => (profile?.frame && profile.frame !== 'none' ? profile.frame : null);
export const initialOf = (user?: { nickname?: string | null } | null): string => [...(user?.nickname || '?')][0];

// 다음 등급(또는 다음 단계)까지 얼마나 왔는지 0~1
export function progressOf(m?: TierProgress | null): number {
  if (!m || m.nextThreshold == null) return 1;
  const span = m.nextThreshold - (m.currentThreshold || 0);
  return span > 0 ? Math.min(1, Math.max(0, (m.solvedCount - (m.currentThreshold || 0)) / span)) : 1;
}

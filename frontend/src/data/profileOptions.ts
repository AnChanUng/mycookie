// 프로필 꾸미기에서 고를 수 있는 것. 서버(MyProfileController)와 같은 목록이어야 한다
// 기본 아이콘. 예전에 있던 🧑‍💻 🔥 🌱 ⭐ 🎯 📚은 목록에서 뺐고, 이미 고른 사람은 바꾸기 전까지 그대로 쓴다
export const PROFILE_AVATARS = ['🍪', '🐱', '🐶', '🦊', '🐼', '🐧', '🦉', '🐻', '🐰', '🚀'];
// 포인트 상점에서 사야 쓸 수 있는 아이콘(가격은 서버 PointService.SHOP이 정한다)
// 상점 아이콘 이름(상점 카드에 "아이콘 🦄" 대신 보여 준다)
export const SHOP_AVATAR_NAMES = { '🦄': '유니콘', '🐲': '용', '👑': '왕관', '🍩': '도넛', '🧠': '두뇌', '💎': '다이아몬드', '🎀': '리본', '🌸': '벚꽃', '🦋': '나비', '🍓': '딸기', '🧸': '곰인형', '🐹': '햄스터', '🌷': '튤립', '🔮': '수정구슬', '🐉': '황룡', '🌌': '은하', '👽': '외계인', '🪐': '토성', '🍒': '체리', '🧁': '컵케이크', '🐚': '소라', '🌈': '무지개', '🦢': '백조', '🦚': '공작' };
// 🧠 🐲 💎 🐉은 상점에서 내렸다(서버 PointService.RETIRED). 이미 산 사람은 꾸미기 화면에서 계속 고를 수 있다
// 로그인 전 미리 보기와 꾸미기 화면이 이 순서를 쓴다. 테마와 테두리의 상점 품목도 싼 것부터 적는다
export const SHOP_AVATARS = ['🌷', '🍩', '🍓', '🍒', '🧁', '🧸', '🐹', '🌸', '🎀', '🐚', '🦋', '🌈', '🦄', '🦢', '👑', '🔮', '🦚', '👽', '🌌', '🪐', '🧠', '🐲', '💎', '🐉'];
// 레어, 전설, 신화 아이콘. 프로필 카드에서 아이콘 뒤에 빛이 돈다
export const SHOP_AVATAR_RARITY = { '🔮': '레어', '🦚': '레어', '👽': '레어', '🌌': '전설', '🐉': '전설', '🪐': '신화' };
// 등급 이름을 화면 클래스(rare, legend, mythic)로 바꾼다
export const rarityClass = rarity => (rarity === '신화' ? 'mythic' : rarity === '전설' ? 'legend' : rarity ? 'rare' : '');

export const PROFILE_INTERESTS = [
  { key: 'backend', label: '백엔드' },
  { key: 'frontend', label: '프론트엔드' },
  { key: 'ai', label: 'AI' },
  { key: 'data', label: '데이터' },
  { key: 'cloud', label: '클라우드' },
  { key: 'security', label: '보안' },
  { key: 'cs', label: 'CS 기초' },
  { key: 'algo', label: '코딩테스트' },
  { key: 'public', label: '공기업' },
  { key: 'finance', label: '금융권' },
];

export const PROFILE_MAX_INTERESTS = 5;
export const PROFILE_MAX_TEXT = 60;

// 등급 순서(낮은 것부터). 테마, 테두리는 이 등급 이상이면 열린다
export const TIER_ORDER = ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND', 'RUBY'];
export const isUnlocked = (minTier, tier) => TIER_ORDER.indexOf(tier || 'BRONZE') >= TIER_ORDER.indexOf(minTier);

// 카드 테마: 강조 색 하나만 바꾼다(사이트의 "파란 강조 하나" 원칙을 테마 색으로)
export const PROFILE_THEMES = [
  { key: 'basic', label: '기본', color: '#3182f6', minTier: 'BRONZE' },
  { key: 'cookie', label: '쿠키', color: '#c9813f', minTier: 'BRONZE' },
  { key: 'mint', label: '민트', color: '#00a878', minTier: 'SILVER' },
  { key: 'silver', label: '은빛', color: '#6f8196', minTier: 'SILVER' },
  { key: 'gold', label: '금빛', color: '#c18a25', minTier: 'GOLD' },
  { key: 'sunset', label: '노을', color: '#f0723c', minTier: 'GOLD' },
  { key: 'diamond', label: '다이아', color: '#1a9ad0', minTier: 'DIAMOND' },
  { key: 'night', label: '밤하늘', color: '#5b5cf6', minTier: 'DIAMOND' },
  { key: 'ruby', label: '루비', color: '#ce355e', minTier: 'RUBY' },
  // 아래는 포인트 상점 테마(shop: true). 등급과 상관없이 사면 열린다
  { key: 'sakura', label: '벚꽃', color: '#e0679a', shop: true },
  { key: 'ocean', label: '바다', color: '#0f9fb5', shop: true },
  { key: 'forest', label: '숲', color: '#2f9e44', shop: true },
  { key: 'peach', label: '복숭아', color: '#f0806a', shop: true },
  { key: 'lavender', label: '라벤더', color: '#9b7be8', shop: true },
  { key: 'grape', label: '포도', color: '#8b5cf6', shop: true },
  { key: 'ink', label: '먹물', color: '#3b4252', shop: true },
  { key: 'rose', label: '로즈골드', color: '#c47a7f', shop: true },
  // 레어, 전설 테마는 배너가 여러 색으로 흐른다(gradient). color는 글자, 버튼 강조 색
  { key: 'opal', label: '오팔', color: '#7c6cf0', shop: true, rarity: '레어', gradient: 'linear-gradient(120deg, #7bf1d6, #8fb8ff 35%, #c3a1ff 65%, #ffb3de)' },
  { key: 'dawn', label: '새벽빛', color: '#d9628b', shop: true, rarity: '레어', gradient: 'linear-gradient(120deg, #6b7fd7, #b79ced 32%, #f7a8b8 62%, #ffd9a0 92%)' },
  { key: 'nebula', label: '성운', color: '#6d4aff', shop: true, rarity: '전설', gradient: 'linear-gradient(120deg, #0b1033, #3b1f7a 30%, #b0308f 60%, #f6a33b 90%)' },
  { key: 'moonlight', label: '달밤', color: '#5b74d6', shop: true, rarity: '전설',
    gradient: 'radial-gradient(circle at 66% 42%, #fffbe6 0 17px, rgba(255, 244, 200, .55) 19px, rgba(190, 205, 255, .28) 40px, transparent 84px), radial-gradient(circle at 22% 30%, #fff 0 1px, transparent 2px), radial-gradient(circle at 40% 66%, #dfe6ff 0 1.2px, transparent 2.2px), radial-gradient(circle at 84% 72%, #fff 0 1px, transparent 2px), linear-gradient(120deg, #0f1b46, #33499a 55%, #8fa3e6)',
    swatch: 'radial-gradient(circle at 62% 38%, #fffbe6 0 20%, rgba(255, 244, 200, .5) 26%, transparent 52%), linear-gradient(140deg, #0f1b46, #33499a 60%, #8fa3e6)' },
  { key: 'hologram', label: '홀로그램', color: '#c026d3', shop: true, rarity: '전설', gradient: 'linear-gradient(115deg, #ff9de2, #a5b4fc 18%, #67e8f9 34%, #bbf7d0 50%, #fde68a 64%, #fda4af 80%, #c4b5fd)' },
  // 신화 테마: 검은 해 둘레로 빛이 번진다. 작은 견본은 가운데에 해가 오는 swatch를 쓴다
  { key: 'eclipse', label: '개기일식', color: '#d97706', shop: true, rarity: '신화',
    gradient: 'radial-gradient(circle at 64% 46%, #05030a 0 25px, #fff6d8 26px 28px, rgba(255, 190, 80, .85) 31px, rgba(255, 110, 40, .35) 52px, transparent 110px), linear-gradient(120deg, #05030a, #1a0b2e 55%, #3a1420)',
    swatch: 'radial-gradient(circle closest-side, #05030a 0 48%, #fff6d8 53% 59%, rgba(255, 180, 70, .9) 66%, rgba(255, 100, 40, .4) 84%, transparent), #14081f' },
];

// 아이콘 테두리
export const PROFILE_FRAMES = [
  { key: 'none', label: '없음', minTier: 'BRONZE' },
  { key: 'silver', label: '은 테두리', minTier: 'SILVER' },
  { key: 'gold', label: '금 테두리', minTier: 'GOLD' },
  { key: 'diamond', label: '다이아 반짝', minTier: 'DIAMOND' },
  { key: 'ruby', label: '루비 빛', minTier: 'RUBY' },
  { key: 'flame', label: '불꽃 고리', shop: true },
  { key: 'pastel', label: '파스텔 고리', shop: true },
  { key: 'ribbon', label: '리본 고리', shop: true },
  { key: 'rainbow', label: '무지개 고리', shop: true },
  { key: 'heart', label: '하트 반짝', shop: true },
  { key: 'aurora', label: '오로라', shop: true, rarity: '레어' },
  { key: 'petal', label: '꽃잎', shop: true, rarity: '레어' },
  { key: 'snow', label: '눈꽃', shop: true, rarity: '레어' },
  { key: 'galaxy', label: '은하수', shop: true, rarity: '전설' },
  { key: 'moon', label: '달빛', shop: true, rarity: '전설' },
  { key: 'thunder', label: '번개', shop: true, rarity: '전설' },
  { key: 'blackhole', label: '블랙홀', shop: true, rarity: '신화' },
  { key: 'phoenix', label: '불사조', shop: true, rarity: '신화' },
];

// 상점 아이템 키("theme:sakura")와 보유 여부. 등급 보상은 등급으로, 상점 아이템은 산 것만 열린다
export const itemKey = (kind, key) => `${kind}:${key}`;
export const canUse = (kind, option, tier, owned) => option.shop ? (owned || []).includes(itemKey(kind, option.key)) : isUnlocked(option.minTier, tier);

// 상점 아이템 키를 이름과 생김새로 바꾼다(상점, 포인트 내역)
export function describeItem(key: string): { kind: string; value: string; label: string; rarity?: string; color?: string; gradient?: string; swatch?: string } {
  const [kind, value] = key.split(':');
  if (kind === 'avatar') return { kind, value, label: SHOP_AVATAR_NAMES[value] ? `${SHOP_AVATAR_NAMES[value]} 아이콘` : `아이콘 ${value}`, rarity: SHOP_AVATAR_RARITY[value] };
  if (kind === 'theme') { const t = PROFILE_THEMES.find(o => o.key === value); return { kind, value, label: `${t?.label || value} 테마`, color: t?.color, gradient: t?.gradient, swatch: t?.swatch || t?.gradient, rarity: t?.rarity }; }
  const f = PROFILE_FRAMES.find(o => o.key === value);
  return { kind, value, label: f?.label || value, rarity: f?.rarity };
}

import { Link } from 'react-router-dom';
import { describeItem, rarityClass } from '../data/profileOptions';
import '../styles/profile-frames.css';
import './ShopGoal.css';

type Goal = { key: string; price: number; daysLeft: number | null };

// 목표로 정한 상점 아이템과 남은 포인트. 상점에서는 바로 사거나 그만둘 수 있고, 다른 화면(onBuy 없음)에서는 상점으로 보낸다
export default function ShopGoal({ goal, balance, busy = false, onBuy, onClear }: { goal: Goal; balance: number; busy?: boolean; onBuy?: () => void; onClear?: () => void }) {
  const d = describeItem(goal.key);
  const left = Math.max(0, goal.price - balance);
  const percent = Math.min(100, Math.floor(balance / goal.price * 100));
  return <section className="shop-goal" aria-label="목표 아이템">
    <span className="shop-goal-art" aria-hidden="true">
      {d.kind === 'theme' ? <i style={{ background: d.swatch || d.color }} />
        : <span className={`pf-avatar ${d.kind === 'frame' ? `frame-${d.value}` : d.rarity ? `avatar-${rarityClass(d.rarity)}` : ''}`} style={{ '--pf-size': '36px' }}>{d.kind === 'frame' ? '🍪' : d.value}</span>}
    </span>
    <div className="shop-goal-main">
      <p><small>목표</small><b>{d.label}</b><span>{percent}%</span></p>
      <span className="shop-goal-bar" role="progressbar" aria-label={`${d.label}까지 모은 포인트`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={{ width: `${percent}%` }} /></span>
      <small>{left > 0
        ? <><b>{left.toLocaleString()}P</b> 남음{goal.daysLeft ? `, 최근 7일 속도로 약 ${goal.daysLeft.toLocaleString()}일` : ''}</>
        : '포인트를 다 모았어요. 지금 살 수 있어요'}</small>
    </div>
    <div className="shop-goal-actions">
      {onClear && <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" disabled={busy} onClick={onClear} aria-label="목표 그만두기">그만두기</button>}
      {left === 0 && onBuy && <button type="button" className="ds-btn ds-btn--primary ds-btn--sm" disabled={busy} onClick={onBuy} aria-label={`목표 ${d.label} 사기`}>사기</button>}
      {!onBuy && <Link to="/shop" className="ds-btn ds-btn--ghost ds-btn--sm">상점 가기</Link>}
    </div>
  </section>;
}

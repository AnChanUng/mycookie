export type NotificationKind = 'MESSAGE' | 'FRIEND_REQUEST' | 'FRIEND_ACCEPTED' | 'TIER_UP' | 'QUEST' | 'GOAL_READY';

export interface NotificationItem {
  id: number;
  kind: NotificationKind;
  category: 'SOCIAL' | 'REWARD';
  title: string;
  body: string;
  nickname: string | null;
  threadId: number | null;
  link: string | null;
  count: number;
  at: string;
  read: boolean;
}

export interface NotificationPage { items: NotificationItem[]; next: number | null; unread: number }
export interface NotificationSettings { social: boolean; reward: boolean; popup: boolean }
// 실시간 연결로 오는 내용. 새 알림이면 item이 있고, 읽거나 지웠을 때는 안 읽은 수만 온다
export interface NotificationUpdate { unread: number; item?: NotificationItem; popup?: boolean }

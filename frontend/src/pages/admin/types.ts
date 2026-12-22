// 관리자 API 응답 모양. 서버 코드(AdminController, UsageController, ReportController 등)의 응답과 맞춘다
export type Totals = { visitors: number; views: number; exams: number };
export type PathRow = { path: string; count: number; visitors: number };

/** 이용 기록 한 건(열람, 풀이 완료, 버튼) */
export type UsageEventRow = {
  at: string; visitor: string; type: string; path: string; detail: string | null;
  score: number | null; total: number | null; seconds: number | null; device: string | null;
};
export type ScoreRow = {
  path: string; detail: string | null; count: number; visitors: number;
  avgPercent: number | null; avgSeconds: number | null;
};
export type VisitorRow = {
  visitor: string; views: number; exams: number; avgPercent: number | null; firstAt: string; lastAt: string;
};
export type ClickRow = {
  path: string; detail: string | null; today: number; range: number; all: number; visitors: number;
};

/** GET /admin/usage */
export type UsageData = {
  days: number; today: Totals; week: Totals; range: Totals; all: Totals;
  users: number; active: number; studying?: number; newToday: number;
  daily: (Totals & { day: string })[]; hours: number[];
  devices: { device: string; count: number }[]; referrers: { referrer: string; count: number }[];
  pages: PathRow[]; exams: PathRow[]; scores: ScoreRow[]; solves: UsageEventRow[];
  visitors: VisitorRow[]; clicks: ClickRow[]; recent: UsageEventRow[];
  server: { uptimeSeconds: number; events: number; memoryUsedMb: number; memoryMaxMb: number };
};

export type AccountRow = {
  id: number; nickname: string; joinedAt: string | null; tier: string; sessions: number; lastLoginAt: string | null;
  answers: number; avgScore: number | null; examBanks: number; lastExamSaveAt: string | null;
  studied: number; bookmarks: number;
};

/** GET /admin/system */
export type SystemData = {
  accounts: { total: number; joined24h: number; joined7d: number; sessions: number; users: AccountRow[] };
  grading: {
    total: number; anonymous: number; last24h: number; last7d: number; avgScore: number | null;
    grades: Record<string, number>;
    recent: { at: string; nickname: string | null; question: string; score: number | null }[];
    topQuestions: { question: string; count: number; avgScore: number | null }[];
  };
  examSync: { company: string; count: number }[];
  openReports: number;
  chat: {
    geminiConfigured: boolean; aiReplies: number; savedReplies: number; redirected: number; noEvidence: number;
    failures: number; failuresByReason: Record<string, number>;
    lastChatAt: string; lastErrorAt: string; lastError: string; escalations: number; escalationsUsed: number;
  };
  slackEnabled: boolean;
  database: { up: boolean; pingMs: number | null; sizeMb: number | null; tables: Record<string, number> };
  server: {
    startedAt: string; uptimeSeconds: number; memoryUsedMb: number; memoryMaxMb: number;
    processors: number; loadAverage: number | null; threads: number; java: string;
  };
  links: { grafana?: string; repo?: string };
};

export type ReportRow = {
  id: number; at: string; visitor: string; path: string; questionId: string; questionText: string | null;
  kind: string; message: string | null; handled: boolean;
};

/** GET /admin/reports */
export type ReportsData = {
  open: number; total: number; last7d: number; items: ReportRow[];
  top: { questionId: string; path: string; count: number }[];
};

/** GET /admin/lounge/messages 한 줄 */
export type ChatRow = { id: number; at: string; visitor: string; nickname: string; text: string; deleted?: boolean };

/** GET /admin/audit 한 줄 */
export type AuditRow = { at: string; actor: string; action: string; target: string | null };

/** GET /admin/daily-practice */
export type DailyPracticeData = {
  subscribers: number; received: number; opens: number; starts: number; finishes: number;
  openRate: number | null; rate: number | null;
  sets: {
    day: number; theme: string; received: number; opens: number; starts: number | null; finishes: number; rate: number | null;
  }[];
};

/** GET /admin/mail-failures */
export type MailFailuresData = {
  last24h: number; last7d: number; last30d: number; byKind?: Record<string, number>;
  recent: { at: string; to: string; kind: string; subject: string; reason: string }[];
};

/** GET /admin/security 한 줄 */
export type SecurityEventRow = {
  id: number; ip: string; userAgent: string; method: string; path: string; reason: string;
  status: number; requestsInWindow: number; occurredAt: string;
};

/** GET /admin/private-bank 한 줄 */
export type PrivateBankGrant = { nickname: string; grantedAt: string };

/** GET, POST /admin/tier */
export type TierInfo = {
  nickname: string; tierName: string; solvedCount: number; floor: string | null; before?: { tierName: string };
};

/** GET /public/metrics */
export type PublicMetrics = {
  asOf: string; from: string; through: string; registeredAccounts: number;
  todayVisitors: number; yesterdayVisitors: number; visitors30d: number; peakDailyVisitors30d: number;
  pageViews30d?: number; totalPageViews?: number; totalExamCompletions: number;
};

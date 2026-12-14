// 극한 규모(문제 2,000만 개, 사용자 100만 명, seed-extreme.sql)에서 API가 어떻게 버티는지 본다.
//   PROFILE=probe : 엔드포인트마다 1번씩 불러 데이터가 커졌을 때 한 요청의 시간과 응답 크기를 잰다
//   PROFILE=ramp  : 방문자 조회와 로그인 사용자 동기화를 섞어 동시 사용자를 STAGES대로 늘리며 어디서 무너지는지 본다
// 로컬 loadtest 프로필 서버에만 보낸다.
//   k6 run -e PROFILE=probe load-tests/extreme.js
//   k6 run -e PROFILE=ramp -e STAGES=100,300,500,1000 load-tests/extreme.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const base = (__ENV.BASE_URL || 'http://127.0.0.1:18080').replace(/\/$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw new Error('BASE_URL must be a local HTTP server with an explicit port.');
const metricsBase = (__ENV.METRICS_URL || 'http://127.0.0.1:18081').replace(/\/$/, '');
const PROFILE = __ENV.PROFILE || 'probe';
const QUESTION_MAX = Number(__ENV.QUESTION_MAX || 20000000); // 문제 id 범위(시드가 1부터 차례로 넣는다)
const STAGES = (__ENV.STAGES || '100,300,500,1000').split(',').map(Number);
const STAGE_SECONDS = Number(__ENV.STAGE_SECONDS || 60);
const SYNC_SHARE = Number(__ENV.SYNC_SHARE || 0.2);            // 동시 사용자 가운데 로그인 동기화 비율
const BANKS = Number(__ENV.BANKS || 10);
// 응답이 데이터 크기에 비례해 커지는 엔드포인트(과목 전체 목록, 전체 목록, 검색)는 ramp에 넣지 않는다. probe에서 따로 잰다
const UNBOUNDED = __ENV.UNBOUNDED === '1';
// 빼고 돌릴 엔드포인트(쉼표로). 예: SKIP=rank 는 순위표가 실패하는 규모에서 나머지 API만 본다
const SKIP = new Set((__ENV.SKIP || '').split(',').filter(Boolean));

const ms = {};
for (const tag of ['categories', 'question-detail', 'rank', 'lounge', 'metrics', 'track', 'progress-sync', 'category-list', 'search', 'all-questions'])
  ms[tag] = new Trend(`ms_${tag.replace(/-/g, '_')}`, true);
const failed = new Rate('request_failed');
const serverErrors = new Counter('server_errors');
const poolActive = new Trend('hikari_active');
const poolPending = new Trend('hikari_pending');
const poolAcquireMax = new Trend('hikari_acquire_max_ms');

function rampStages(share) {
  const out = [];
  for (const target of STAGES) {
    const vus = Math.max(1, Math.round(target * share));
    out.push({ duration: '15s', target: vus }, { duration: `${STAGE_SECONDS}s`, target: vus });
  }
  out.push({ duration: '10s', target: 0 });
  return out;
}

export const options = PROFILE === 'probe'
  ? { scenarios: { probe: { executor: 'shared-iterations', vus: 1, iterations: 1, exec: 'probe', maxDuration: '20m' } },
      summaryTrendStats: ['avg', 'med', 'max'], userAgent: 'cs-study-k6-local-load-test' }
  : {
      setupTimeout: '600s',
      scenarios: {
        browse: { executor: 'ramping-vus', startVUs: 0, stages: rampStages(1 - SYNC_SHARE), exec: 'browse', gracefulRampDown: '5s' },
        sync: { executor: 'ramping-vus', startVUs: 0, stages: rampStages(SYNC_SHARE), exec: 'sync', gracefulRampDown: '5s' },
        pool: { executor: 'constant-vus', vus: 1, duration: `${STAGES.length * (STAGE_SECONDS + 15) + 10}s`, exec: 'pool' },
      },
      summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
      userAgent: 'cs-study-k6-local-load-test',
    };

function call(method, path, body, tag, token, visitor) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (visitor) headers['X-Visitor-Id'] = visitor;
  const r = http.request(method, `${base}/api/v1${path}`, body == null ? null : JSON.stringify(body), { headers, tags: { endpoint: tag }, timeout: '120s' });
  ms[tag].add(r.timings.duration);
  const ok = r.status >= 200 && r.status < 300;
  failed.add(!ok, { endpoint: tag });
  if (r.status >= 500 || r.status === 0) serverErrors.add(1, { endpoint: tag });
  return r;
}

const randomId = () => 1 + Math.floor(Math.random() * QUESTION_MAX);

// 한 요청씩: 데이터가 커졌을 때 응답 시간과 크기
export function probe() {
  const rows = [];
  const steps = [
    ['GET', '/categories', 'categories'],
    ['GET', `/questions/${randomId()}`, 'question-detail'],
    ['GET', '/rank/solved', 'rank'],
    ['GET', '/rank/solved', 'rank'],               // 두 번째는 캐시된 순위표
    ['GET', '/lounge/messages', 'lounge'],
    ['GET', '/public/metrics', 'metrics'],
    ['GET', '/questions/search?q=' + encodeURIComponent('k6 문제 1234567'), 'search'],
    ['GET', '/questions/category/kubernetes', 'category-list'],
  ];
  if (UNBOUNDED) steps.push(['GET', '/questions', 'all-questions']);
  for (const [method, path, tag] of steps) {
    const r = call(method, path, null, tag);
    rows.push({ endpoint: tag, path, status: r.status, ms: Math.round(r.timings.duration), bytes: r.body ? r.body.length : 0, error: r.error || undefined });
  }
  console.log(JSON.stringify(rows, null, 1));
}

function progress(bank, seed) {
  const now = Date.now();
  const stats = {};
  for (let i = 0; i < 60; i++) {
    const right = (i + seed) % 3 !== 0;
    stats[`${bank}-q${i}`] = { c: right ? 1 : 0, w: right ? 0 : 1, last: right ? 'r' : 'w', at: now - i * 1000 + seed };
  }
  return JSON.stringify({ stats, history: [], updatedAt: now + seed });
}

export function setup() {
  if (PROFILE === 'probe') return {};
  // 비밀번호 가입은 닫혀 있어, seed-extreme.sql이 발급한 테스트 토큰(k6tok-1 ~ k6tok-1000)을 쓴다
  const count = Math.max(...STAGES.map(s => Math.round(s * SYNC_SHARE)));
  if (count > 1000) throw new Error('seed-extreme.sql issues 1,000 test tokens; lower STAGES or SYNC_SHARE.');
  const tokens = Array.from({ length: count }, (_, u) => `k6tok-${u + 1}`);
  const me = call('GET', '/auth/me', null, 'track', tokens[0]);
  if (me.status !== 200) throw new Error(`test token rejected ${me.status} ${me.body}`);
  return { tokens, run: `x${Date.now().toString(36)}` };
}

// 방문자: 문제 상세(2,000만 개 가운데 아무거나), 순위, 채팅, 과목, 이용 통계를 보고 방문 기록을 남긴다
export function browse(data) {
  const visitor = `${data.run}-v${__VU}`;
  if (!SKIP.has('categories')) call('GET', '/categories', null, 'categories');
  if (!SKIP.has('question-detail')) for (let i = 0; i < 3; i++) call('GET', `/questions/${randomId()}`, null, 'question-detail');
  if (!SKIP.has('rank')) call('GET', '/rank/solved', null, 'rank', null, visitor);
  if (!SKIP.has('lounge')) call('GET', '/lounge/messages', null, 'lounge');
  if (!SKIP.has('metrics')) call('GET', '/public/metrics', null, 'metrics');
  if (!SKIP.has('track')) call('POST', '/track', { visitorId: visitor, type: 'view', path: '/load-test', device: 'desktop' }, 'track');
  sleep(1);
}

// 로그인 사용자: 다른 기기에서 로그인한 직후처럼 문제집 BANKS개를 한꺼번에 올리고, 푼 문제 수를 순위에 알린다
export function sync(data) {
  const token = data.tokens[(__VU - 1) % data.tokens.length];
  const responses = http.batch(Array.from({ length: BANKS }, (_, b) => ['PUT', `${base}/api/v1/exam/progress/xbank${b}`,
    JSON.stringify({ data: progress(`xbank${b}`, __ITER + __VU) }),
    { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, tags: { endpoint: 'progress-sync' }, timeout: '120s' }]));
  for (const r of responses) {
    ms['progress-sync'].add(r.timings.duration);
    failed.add(r.status !== 200, { endpoint: 'progress-sync' });
    if (r.status >= 500 || r.status === 0) serverErrors.add(1, { endpoint: 'progress-sync' });
  }
  check(responses, { 'all banks saved': rs => rs.every(r => r.status === 200) });
  sleep(2);
}

function metric(name) {
  const r = http.get(`${metricsBase}/actuator/metrics/${name}`, { tags: { endpoint: 'metrics-port' }, timeout: '10s' });
  return r.status === 200 ? r.json().measurements || [] : null;
}

export function pool() {
  const active = metric('hikaricp.connections.active');
  const pending = metric('hikaricp.connections.pending');
  const acquire = metric('hikaricp.connections.acquire');
  if (active) poolActive.add(active[0].value);
  if (pending) poolPending.add(pending[0].value);
  if (acquire) { const max = acquire.find(x => x.statistic === 'MAX'); if (max) poolAcquireMax.add(max.value * 1000); }
  sleep(1);
}

export function handleSummary(data) {
  const report = __ENV.REPORT_PATH || `load-tests/results/extreme-${PROFILE}.json`;
  const pick = name => data.metrics[name]?.values;
  const endpoints = {};
  for (const tag of Object.keys(ms)) { const v = pick(`ms_${tag.replace(/-/g, '_')}`); if (v && v.max > 0) endpoints[tag] = v; }
  const summary = {
    profile: PROFILE, skip: [...SKIP], stages: STAGES, stageSeconds: STAGE_SECONDS, syncShare: SYNC_SHARE, banks: BANKS,
    requests: pick('http_reqs'), failed: pick('request_failed'), serverErrors: pick('server_errors'), endpoints,
    hikariActive: pick('hikari_active'), hikariPending: pick('hikari_pending'), hikariAcquireMaxMs: pick('hikari_acquire_max_ms'),
  };
  return {
    [report]: JSON.stringify({ baseUrl: base, generatedAt: new Date().toISOString(), summary, metrics: data.metrics }, null, 2),
    stdout: `${JSON.stringify(summary, null, 2)}\n`,
  };
}

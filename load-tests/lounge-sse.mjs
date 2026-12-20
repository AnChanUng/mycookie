// 라운지 채팅 몰림 시나리오: 접속자 CLIENTS명이 실시간 연결(SSE)을 열고 입장한 뒤,
// SENDERS명이 RATE에 맞춰 메시지를 보내는 동안 "누가 무엇을 언제 받았는지"를 잰다.
//   연결 거부  : /lounge/stream이 200이 아닌 수(상한 초과 503 등)
//   유실률     : 연결돼 있던 접속자가 실시간으로 받아야 했던 (접속자, 메시지) 쌍 중 받지 못한 비율
//                (화면은 30초마다 목록을 다시 물어 가므로 결국 보이지만, 그만큼 늦게 보인다)
//                연결이 끊긴 접속자는 끊기기 1초 전부터 보낸 메시지를 대상에서 뺀다. 그래서 끊김이 많으면
//                이 값이 실제보다 낮게 나온다. 끊김과 상관없이 접속 이후 보낸 모든 메시지를 센 값은 lossRateStrict
//   전달 시간  : 보낸 시각부터 접속자가 받은 시각까지(같은 머신 시계)
//   전송량     : 메시지 1개가 접속자 1명에게 보내질 때의 평균 바이트
// 로컬 loadtest 프로필 서버에만 보낸다(trust-forwarded-for=true로 띄워 접속자마다 다른 IP로 나눈다).
//   node load-tests/lounge-sse.mjs   (CLIENTS=300 SENDERS=25 SEND_EVERY_MS=2500 DURATION_S=60 SLOW=15)
// 선택 항목
//   SLOW_MODE=read(기본, 받은 조각마다 300ms 쉬고 읽음) | stall(연결만 하고 전혀 읽지 않음)
//   RECONNECT=1   끊긴 접속자가 1초 뒤 다시 연결하고, 끊긴 동안의 메시지를 처음 목록으로 되찾는지 센다
//   DROP_AFTER_S=초  RECONNECT=1과 함께: 접속자가 이 시간마다 스스로 끊고 다시 붙는다(흔들리는 네트워크 흉내)
//                 다시 붙을 때 브라우저처럼 마지막 이벤트 번호(Last-Event-ID)를 보내고, 되찾는 데 받은 바이트를 잰다
//   SERVER_PID=번호  서버 CPU, 힙, RSS, 전송 스레드 상태를 1~3초마다 모은다(관리 포트 18081, jcmd, tasklist)
//   OUT=경로      결과 JSON을 파일로도 남긴다
import { execFile } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:18080').replace(/\/$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(BASE)) throw new Error('BASE_URL은 로컬 서버만 됩니다.');
const MGMT = (process.env.MGMT_URL || 'http://127.0.0.1:18081').replace(/\/$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(MGMT)) throw new Error('MGMT_URL은 로컬 서버만 됩니다.');
const CLIENTS = Number(process.env.CLIENTS || 300);
const SLOW = Number(process.env.SLOW || 15);              // 읽기가 느린 접속자(휴대폰 데이터 흉내)
const SLOW_MODE = process.env.SLOW_MODE || 'read';
const SENDERS = Number(process.env.SENDERS || 25);
const SEND_EVERY_MS = Number(process.env.SEND_EVERY_MS || 2500); // 25명 × 2.5초 = 초당 10개
const DURATION_S = Number(process.env.DURATION_S || 60);
const RAMP_S = Number(process.env.RAMP_S || 10);
const RECONNECT = process.env.RECONNECT === '1';
const DROP_AFTER_S = Number(process.env.DROP_AFTER_S || 0);
const SERVER_PID = process.env.SERVER_PID ? Number(process.env.SERVER_PID) : null;
const JCMD = process.env.JCMD || 'jcmd';
const LABEL = process.env.LABEL || 'run';
const API = `${BASE}/api/v1`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ip = n => `198.18.${Math.floor(n / 250)}.${(n % 250) + 1}`;
const run = Date.now().toString(36);
const ownText = new RegExp(`^lt-${run}-(\\d+)$`);

const sent = new Map();   // seq → 보낸 시각
const sendFail = {};
let sendAttempts = 0;
const clients = [];       // 연결 하나마다 하나(다시 연결하면 새로 생긴다)
let refused = 0, refusedReasons = {};
let stopping = false, sendStart = 0, sendEnd = 0;
const reconnects = { attempted: 0, connected: 0, resumed: 0, fullList: 0 };
const catchUpBytes = [];  // 다시 붙은 연결이 따라잡을 때까지(목록 전체, 또는 놓친 글과 참여자 목록) 받은 바이트

function parseEvents(buffer, onEvent) {
  let idx;
  while ((idx = buffer.indexOf('\n\n')) >= 0) {
    const raw = buffer.slice(0, idx); buffer = buffer.slice(idx + 2);
    let event = 'message', id, data = [];
    for (const line of raw.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('id:')) id = line.slice(3).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    }
    onEvent(event, data.join('\n'), id, Buffer.byteLength(raw) + 2);
  }
  return buffer;
}

async function openClient(n, slow, previous = null) {
  const c = { n, slow, seen: new Map(), live: 0, bytes: 0, connectedAt: 0, closedAt: 0, events: 0, previous, next: null, lastEventId: previous?.lastEventId, catchUp: previous ? 0 : null };
  const ac = new AbortController(); c.abort = () => ac.abort();
  try {
    const res = await fetch(`${API}/lounge/stream`, { headers: { 'X-Forwarded-For': ip(n), Accept: 'text/event-stream', ...(c.lastEventId && { 'Last-Event-ID': c.lastEventId }) }, signal: ac.signal });
    if (res.status !== 200) { refused++; refusedReasons[res.status] = (refusedReasons[res.status] || 0) + 1; await res.body?.cancel(); return null; }
    c.connectedAt = Date.now();
    clients.push(c);
    if (previous) { previous.next = c; reconnects.connected++; }
    // 입장(참여자 목록에 이름 올리기)도 함께 몰린다
    fetch(`${API}/lounge/presence`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip(n) },
      body: JSON.stringify({ visitorId: `lt-${run}-v${n}`, nickname: `p${n}${run.slice(-4)}` }) }).catch(() => {});
    if (RECONNECT && DROP_AFTER_S) setTimeout(() => { if (!stopping) ac.abort(); }, DROP_AFTER_S * 1000);
    if (slow && SLOW_MODE === 'stall') return c;   // 멈춘 접속자: 연결만 하고 전혀 읽지 않는다
    (async () => {
      const decoder = new TextDecoder(); let buf = '';
      try {
        for await (const chunk of res.body) {
          c.bytes += chunk.length;
          buf = parseEvents(buf + decoder.decode(chunk, { stream: true }), (event, data, id, size) => {
            c.events++;
            if (id) c.lastEventId = id;
            if (c.catchUp !== null) {
              c.catchUp += size;
              if (event === 'messages' || event === 'presence') {
                catchUpBytes.push(c.catchUp); c.catchUp = null;
                reconnects[event === 'messages' ? 'fullList' : 'resumed']++;
              }
            }
            if (!data || event === 'heartbeat') return;
            let body; try { body = JSON.parse(data); } catch { return; }
            const rows = Array.isArray(body.messages) ? body.messages : body.message ? [body.message] : [];
            const now = Date.now();
            for (const m of rows) {
              const k = ownText.exec(m.text || '');   // 이번 실행이 보낸 글만 센다(처음 목록에는 이전 실행의 글도 들어 있다)
              if (k && !c.seen.has(+k[1])) { c.seen.set(+k[1], now); if (event === 'message') c.live++; }
            }
          });
          if (slow) await sleep(300);   // 느린 접속자: 받은 뒤 늦게 읽는다
        }
      } catch { /* 끊김 */ }
      c.closedAt = Date.now();
      if (RECONNECT && !stopping) {
        reconnects.attempted++;
        await sleep(1000);
        if (!stopping) openClient(n, slow, c);
      }
    })();
    return c;
  } catch { refused++; refusedReasons.error = (refusedReasons.error || 0) + 1; return null; }
}

async function sender(s, until) {
  let i = 0;
  while (Date.now() < until) {
    const seq = s * 100000 + (i++);
    const at = Date.now();
    sendAttempts++;
    try {
      const res = await fetch(`${API}/lounge/messages`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip(10000 + s) },
        body: JSON.stringify({ visitorId: `lt-${run}-s${s}`, nickname: `s${s}${run.slice(-4)}`, text: `lt-${run}-${seq}`, clientId: `${run}-${seq}` }) });
      if (res.ok) sent.set(seq, at); else { sendFail[res.status] = (sendFail[res.status] || 0) + 1; await res.body?.cancel(); }
    } catch (e) { const k = String(e.cause?.code || e.message).slice(0, 40); sendFail[k] = (sendFail[k] || 0) + 1; }
    await sleep(Math.max(0, SEND_EVERY_MS - (Date.now() - at)));
  }
}

// 서버 자원: 관리 포트 지표(1초), RSS(2초), 전송 스레드 상태(3초). 보내는 구간의 값만 요약한다
const samples = { cpu: [], heapMB: [], liveThreads: [], rssMB: [], threads: [] };
const execText = (cmd, args) => new Promise(resolve =>
  execFile(cmd, args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, out) => resolve(err ? null : out)));
const metric = async (name, tag = '') => {
  try {
    const res = await fetch(`${MGMT}/actuator/metrics/${name}${tag ? `?tag=${tag}` : ''}`);
    if (!res.ok) return null;
    const body = await res.json();
    return body.measurements?.find(m => m.statistic === 'VALUE')?.value ?? null;
  } catch { return null; }
};
const inSend = () => sendStart && Date.now() >= sendStart && Date.now() <= sendEnd;
// jcmd Thread.print에서 lounge-stream 스레드만 골라 상태와 하는 일을 나눈다
function parseDeliveryThreads(dump) {
  const out = { total: 0, idle: 0, writing: 0, runnable: 0, blocked: 0, other: 0, cpuMs: 0 };
  for (const block of dump.split(/\r?\n\r?\n/)) {
    if (!block.startsWith('"lounge-stream"')) continue;
    out.total++;
    const cpu = /cpu=([\d.]+)ms/.exec(block); if (cpu) out.cpuMs += Number(cpu[1]);
    const state = /java\.lang\.Thread\.State: (\w+)/.exec(block)?.[1];
    if (/LinkedBlockingQueue\.take/.test(block)) out.idle++;                       // 할 일을 기다림
    else if (/awaitWrite|doWrite|SocketChannelImpl\.write|NioBlockingSelector|BlockPoller|writeBlocking|Http11OutputBuffer/.test(block)) out.writing++; // 소켓 쓰기 중이거나 쓰기 가능을 기다림
    else if (state === 'RUNNABLE') out.runnable++;
    else if (state === 'BLOCKED') out.blocked++;
    else out.other++;
  }
  return out;
}
function startSampler() {
  if (!SERVER_PID) return () => {};
  const timers = [];
  timers.push(setInterval(async () => {
    if (!inSend()) return;
    const [cpu, heap, live] = await Promise.all([metric('process.cpu.usage'), metric('jvm.memory.used', 'area:heap'), metric('jvm.threads.live')]);
    if (cpu != null) samples.cpu.push(cpu * 100);
    if (heap != null) samples.heapMB.push(heap / 1048576);
    if (live != null) samples.liveThreads.push(live);
  }, 1000));
  timers.push(setInterval(async () => {
    if (!inSend()) return;
    const out = await execText('tasklist', ['/FI', `PID eq ${SERVER_PID}`, '/FO', 'CSV', '/NH']);
    const kb = out && /"([\d,]+) K"/.exec(out);
    if (kb) samples.rssMB.push(Number(kb[1].replace(/,/g, '')) / 1024);
  }, 2000));
  timers.push(setInterval(async () => {
    if (!inSend()) return;
    const out = await execText(JCMD, [String(SERVER_PID), 'Thread.print']);
    if (out) samples.threads.push(parseDeliveryThreads(out));
  }, 3000));
  return () => timers.forEach(clearInterval);
}

const pct = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))]; };
const avg = arr => arr.length ? +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1) : null;
const max = arr => arr.length ? +Math.max(...arr).toFixed(1) : null;

(async () => {
  const t0 = Date.now();
  const cpu0 = process.cpuUsage();
  const opens = [];
  for (let n = 0; n < CLIENTS; n++) {
    opens.push(openClient(n, n < SLOW));
    await sleep((RAMP_S * 1000) / CLIENTS);
  }
  await Promise.all(opens);
  await sleep(2000);
  const stopSampler = startSampler();
  sendStart = Date.now();
  const until = sendStart + DURATION_S * 1000;
  sendEnd = until;
  await Promise.all(Array.from({ length: SENDERS }, (_, s) => sleep(s * SEND_EVERY_MS / SENDERS).then(() => sender(s, until))));
  sendEnd = Date.now();
  await sleep(5000);   // 늦게 도착하는 것 기다리기
  stopping = true;
  stopSampler();
  const endAt = Date.now();
  const toolCpu = process.cpuUsage(cpu0);

  const measured = clients.filter(c => !(c.slow && SLOW_MODE === 'stall'));
  // 받아야 했던 것: 연결돼 있던 동안 보낸 메시지(기존 방식, 끊기기 1초 전부터는 빼고 센다)
  let expected = 0, got = 0, excludedByClose = 0; const lat = [], latFast = [], latSlow = [];
  for (const c of measured) {
    const closed = c.closedAt || endAt;
    for (const [seq, at] of sent) {
      if (at < c.connectedAt) continue;
      if (at > closed - 1000) { if (!c.next || at < c.next.connectedAt) excludedByClose++; continue; }
      expected++;
      const seen = c.seen.get(seq);
      if (seen) { got++; lat.push(seen - at); (c.slow ? latSlow : latFast).push(seen - at); }
    }
  }
  // 엄격한 유실률: 처음 연결 이후 보낸 모든 메시지를, 끊김과 다시 연결(처음 목록 포함)까지 합쳐 받았는지 센다.
  // 지연도 같은 기준으로 한 번 더 센다: 메시지마다 사람(연결 묶음)이 처음 받은 시각까지. 다시 연결해 되찾은 메시지가 여기 들어간다
  let strictExpected = 0, strictGot = 0; const latFirst = [];
  const firsts = measured.filter(c => !c.previous);
  for (const c of firsts) {
    const chain = []; for (let x = c; x; x = x.next) chain.push(x);
    for (const [seq, at] of sent) {
      if (at < c.connectedAt) continue;
      strictExpected++;
      let first = null;
      for (const x of chain) { const t = x.seen.get(seq); if (t != null && (first == null || t < first)) first = t; }
      if (first != null) { strictGot++; latFirst.push(first - at); }
    }
  }
  // 다시 연결한 사람이 끊긴 동안의 메시지를 처음 목록으로 되찾았는지
  // 되찾은 메시지의 지연(보낸 시각부터 다시 연결한 쪽에서 받은 시각까지)은 위 latencyMs에 들어가지 않아 따로 낸다
  let gapMessages = 0, gapRecovered = 0; const latRecovered = [];
  for (const c of measured) {
    if (!c.next) continue;
    for (const [seq, at] of sent) {
      if (at < c.closedAt - 1000 || at > c.next.connectedAt) continue;
      if (c.seen.has(seq)) continue;
      gapMessages++;
      if (c.next.seen.has(seq)) { gapRecovered++; latRecovered.push(c.next.seen.get(seq) - at); }
    }
  }
  const msgs = sent.size;
  const dropped = clients.filter(c => c.closedAt && c.closedAt < sendEnd + 5000 && !(c.slow && SLOW_MODE === 'stall')).length;
  const totalBytes = measured.reduce((a, c) => a + c.bytes, 0);
  const liveDeliveries = measured.reduce((a, c) => a + c.live, 0);
  const threads = samples.threads;
  const elapsedSend = (endAt - sendStart) / 1000;
  const result = {
    label: LABEL, clients: CLIENTS, slow: SLOW, slowMode: SLOW_MODE, senders: SENDERS, sendEveryMs: SEND_EVERY_MS, durationS: DURATION_S,
    connected: clients.filter(c => !c.previous).length, refused, refusedReasons,
    disconnectedDuringRun: dropped, reconnects,
    sendAttempts, messagesSent: msgs, sendFail, sendSuccessRate: sendAttempts ? +(msgs / sendAttempts).toFixed(4) : null,
    sendRatePerSec: +(msgs / DURATION_S).toFixed(2),
    lossRate: expected ? +(1 - got / expected).toFixed(4) : null, expected, received: got, excludedByClose,
    lossRateStrict: strictExpected ? +(1 - strictGot / strictExpected).toFixed(4) : null, strictExpected, strictReceived: strictGot,
    reconnectRecovery: { gapMessages, recovered: gapRecovered,
      bytesToCatchUp: { count: catchUpBytes.length, avg: avg(catchUpBytes), p50: pct(catchUpBytes, 50), p95: pct(catchUpBytes, 95) },
      latencyMs: { p50: pct(latRecovered, 50), p95: pct(latRecovered, 95), p99: pct(latRecovered, 99), max: pct(latRecovered, 100) } },
    latencyMs: { p50: pct(lat, 50), p95: pct(lat, 95), p99: pct(lat, 99), max: pct(lat, 100) },
    // 사람마다 처음 받은 시각 기준(다시 연결해 되찾은 메시지 포함). lossRateStrict와 같은 대상이다
    latencyMsFirstReceive: { p50: pct(latFirst, 50), p95: pct(latFirst, 95), p99: pct(latFirst, 99), max: pct(latFirst, 100) },
    latencyMsNormalClients: { p50: pct(latFast, 50), p95: pct(latFast, 95), p99: pct(latFast, 99) },
    latencyMsSlowClients: { p50: pct(latSlow, 50), p95: pct(latSlow, 95), p99: pct(latSlow, 99) },
    liveDeliveriesPerSec: +(liveDeliveries / elapsedSend).toFixed(1),
    // 다시 연결한 연결은 같은 사람이라 처음 연결한 사람 수로 나눈다(다시 연결 때 받은 처음 목록 바이트도 그 사람 몫에 들어간다)
    bytesPerClientPerMessage: msgs && firsts.length ? Math.round(totalBytes / firsts.length / msgs) : null,
    totalMB: +(totalBytes / 1048576).toFixed(1),
    server: SERVER_PID ? {
      cpuPercentOfMachine: { avg: avg(samples.cpu), max: max(samples.cpu) },
      heapUsedMB: { avg: avg(samples.heapMB), max: max(samples.heapMB) },
      rssMB: { avg: avg(samples.rssMB), max: max(samples.rssMB) },
      liveThreads: { avg: avg(samples.liveThreads), max: max(samples.liveThreads) },
      deliveryThreads: threads.length ? {
        samples: threads.length, total: threads[threads.length - 1].total,
        avgIdle: avg(threads.map(t => t.idle)), avgWriting: avg(threads.map(t => t.writing)),
        avgRunnable: avg(threads.map(t => t.runnable)), avgBlocked: avg(threads.map(t => t.blocked)), avgOther: avg(threads.map(t => t.other)),
        maxWriting: max(threads.map(t => t.writing)),
        cpuMsDuringSend: +(threads[threads.length - 1].cpuMs - threads[0].cpuMs).toFixed(0),
      } : null,
    } : null,
    loadToolCpuSeconds: +((toolCpu.user + toolCpu.system) / 1e6).toFixed(1),
    elapsedS: Math.round((endAt - t0) / 1000),
  };
  const text = JSON.stringify(result, null, 2);
  console.log(text);
  if (process.env.OUT) { mkdirSync(dirname(process.env.OUT), { recursive: true }); writeFileSync(process.env.OUT, text); }
  clients.forEach(c => c.abort());
  process.exit(0);
})();

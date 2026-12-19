// 면접 단골 질문 구성의 공통 틀: 질문 → 탈락 답변 → 합격 답변 3단계 → 꼬리 질문 → 정리
const st = s => (s == null ? '' : ` data-step="${s}"`);
exports.box = (cls, b, p, s) => `<div class="box ${cls}"${st(s)}><b>${b}</b><p>${p}</p></div>`;
exports.srv = (...b) => `<div class="srv">${b.join('')}</div>`;
exports.opt = (n, h, p, s, pick) => `<div class="opt${pick ? ' pick' : ''}"${st(s)}><b>${n}</b><div><h3>${h}</h3><p>${p}</p></div></div>`;
exports.note = (t, s) => `<div class="note"${st(s)}>${t}</div>`;
exports.mk = e => ({ chip: '신입 백엔드 면접 단골 질문', voice: 'ko-KR-SunHiNeural', rate: '+15%', id: e.id, no: e.no, scenes: [
  { tag: '면접 단골 질문', head: e.title, body: `<div class="who" data-step="1">면접관</div><div class="q" data-step="1">${e.q}</div>`,
    lines: ['신입 백엔드 면접 단골 질문입니다.', e.qSay ? `${e.qSay}||${e.q}` : e.q] },
  { tag: '탈락 답변', tagClass: 'bad', head: '이렇게 답하면<br><span class="r">떨어집니다</span>',
    body: `<div class="who right">지원자</div><div class="a">${e.fail}</div><div class="stamp">탈락</div><div data-step="1"><div class="who" style="margin-top:30px">면접관</div><div class="q">${e.follow}</div></div>`,
    lines: [e.failSay ? `이렇게 답하면 떨어집니다. ${e.failSay}||이렇게 답하면 떨어집니다. ${e.fail}` : `이렇게 답하면 떨어집니다. ${e.fail}`, e.why] },
  ...e.pass.map((p, i) => ({ tag: `합격 답변 ${i + 1}`, tagClass: 'good', head: `<span class="g">${p.key}</span>${p.rest}`, body: p.body, lines: p.lines })),
  { tag: '꼬리 질문', head: `<em>${e.tail.head}</em>`,
    body: `<div class="who">면접관</div><div class="q">${e.tail.q}</div><div data-step="1"><div class="who right" style="margin-top:26px">지원자</div><div class="a">${e.tail.a}</div></div>`,
    lines: [e.tail.qSay ? `꼬리 질문도 준비하세요. ${e.tail.qSay}||꼬리 질문도 준비하세요. ${e.tail.q}` : `꼬리 질문도 준비하세요. ${e.tail.q}`, e.tail.say] },
  { tag: '한 줄 정리', head: `답변 순서는<br><em style="font-size:64px;white-space:nowrap">${e.sum.order}</em>`, body: e.sum.items.map((t, i) => `<div class="ans"><b>${i + 1}</b><p>${t}</p></div>`).join(''), lines: [e.sum.say] },
] });

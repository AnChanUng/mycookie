import type { ComponentType, ReactNode } from 'react';
import './HomeFieldArt.css';
// 첫 화면 "분야별로 골라 풀기" 카드 그림. 보자마자 어떤 분야인지 알 수 있게 분야마다 장면 하나를 그린다
// (웹 개발은 브라우저 창, 전공필기는 OMR 답안지, 면접은 화상 면접 화면처럼).
// 색은 카드의 --tone 값과 테마 변수만 쓰므로 어두운 테마에서도 그대로 어울린다(Main.css의 .fa-*)
const W = 160, H = 112;

function Web() {
  return <>
    <rect className="fa-paper fa-edge" x="6" y="8" width="148" height="96" rx="10" />
    <path className="fa-soft" d="M6 18a10 10 0 0 1 10-10h128a10 10 0 0 1 10 10v8H6z" />
    <circle className="fa-tone" cx="17" cy="17" r="3" /><circle className="fa-mid" cx="27" cy="17" r="3" /><circle className="fa-mid" cx="37" cy="17" r="3" />
    <rect className="fa-paper" x="48" y="12" width="96" height="10" rx="5" />
    <text className="fa-mono fa-dim" x="54" y="20" fontSize="7">https://mycookie.dev</text>
    <text className="fa-mono fa-ink" x="16" y="42" fontSize="9"><tspan className="fa-tone-text">GET</tspan> /api/users</text>
    <rect className="fa-ok" x="104" y="34" width="38" height="12" rx="6" />
    <text className="fa-mono fa-ok-text" x="110" y="43" fontSize="8">200 OK</text>
    <rect className="fa-line-fill" x="16" y="54" width="92" height="5" rx="2.5" />
    <rect className="fa-line-fill" x="16" y="64" width="70" height="5" rx="2.5" />
    <rect className="fa-soft" x="16" y="76" width="56" height="18" rx="5" />
    <text className="fa-mono fa-tone-text" x="22" y="88" fontSize="8">{'<form>'}</text>
    <rect className="fa-tone" x="80" y="76" width="40" height="18" rx="5" />
    <text className="fa-mono fa-on-tone" x="88" y="88" fontSize="8">submit</text>
  </>;
}

function Exam() {
  const rows = [1, 3, 0, 2, 1];
  return <>
    <rect className="fa-paper fa-edge" x="24" y="6" width="112" height="100" rx="8" />
    <rect className="fa-soft" x="24" y="6" width="112" height="18" rx="8" />
    <rect className="fa-soft" x="24" y="16" width="112" height="8" />
    <text className="fa-mono fa-tone-text" x="34" y="19" fontSize="8">OS  NW  DB</text>
    <text className="fa-dim" x="104" y="19" fontSize="7">답안지</text>
    {rows.map((pick, r) => <g key={r}>
      <text className="fa-mono fa-dim" x="34" y={39 + r * 15} fontSize="8">{r + 1}</text>
      {[0, 1, 2, 3].map(c => <ellipse key={c} className={c === pick ? 'fa-tone' : 'fa-ring'} cx={56 + c * 18} cy={36 + r * 15} rx="6" ry="4.5" />)}
    </g>)}
  </>;
}

function Interview() {
  return <>
    <rect className="fa-ink-fill" x="8" y="10" width="112" height="84" rx="10" />
    <circle className="fa-skin" cx="64" cy="46" r="13" />
    <path className="fa-tone" d="M38 94c2-16 12-24 26-24s24 8 26 24z" />
    <circle className="fa-rec" cx="22" cy="23" r="3.5" />
    <text className="fa-mono fa-on-ink" x="29" y="26" fontSize="8">REC 01:24</text>
    <rect className="fa-paper fa-edge" x="92" y="60" width="62" height="34" rx="10" />
    <path className="fa-paper" d="M100 92l-6 10 14-8z" />
    <text className="fa-tone-text" x="100" y="75" fontSize="8" fontWeight="700">Q. 자기소개</text>
    <rect className="fa-line-fill" x="100" y="81" width="44" height="4" rx="2" />
  </>;
}

function Ai() {
  const layers: [number, number[]][] = [[30, [28, 56, 84]], [80, [18, 42, 66, 90]], [130, [40, 72]]];
  const lines: ReactNode[] = [];
  for (let l = 0; l < layers.length - 1; l++) {
    const [x1, ys1] = layers[l], [x2, ys2] = layers[l + 1];
    ys1.forEach(y1 => ys2.forEach(y2 => lines.push(<line key={`${l}-${y1}-${y2}`} className="fa-wire" x1={x1} y1={y1} x2={x2} y2={y2} />)));
  }
  return <>
    {lines}
    <line className="fa-wire-on" x1="30" y1="56" x2="80" y2="42" /><line className="fa-wire-on" x1="80" y1="42" x2="130" y2="40" />
    {layers.map(([x, ys]) => ys.map(y => <circle key={`${x}-${y}`} className={(x === 30 && y === 56) || (x === 80 && y === 42) || (x === 130 && y === 40) ? 'fa-tone' : 'fa-paper fa-edge'} cx={x} cy={y} r="7" />))}
    <text className="fa-mono fa-tone-text" x="112" y="104" fontSize="8">0.97</text>
  </>;
}

function Aptitude() {
  return <>
    {['2', '4', '8', '?'].map((n, i) => <g key={i}>
      <rect className={i === 3 ? 'fa-tone' : 'fa-paper fa-edge'} x={14 + i * 34} y="16" width="28" height="34" rx="7" />
      <text className={i === 3 ? 'fa-on-tone' : 'fa-ink'} x={28 + i * 34} y="39" fontSize="15" fontWeight="800" textAnchor="middle">{n}</text>
    </g>)}
    <circle className="fa-soft fa-edge-tone" cx="30" cy="80" r="11" />
    <rect className="fa-soft fa-edge-tone" x="54" y="69" width="22" height="22" rx="3" />
    <path className="fa-soft fa-edge-tone" d="M100 69l12 22H88z" />
    <rect className="fa-ring-dash" x="122" y="69" width="24" height="22" rx="5" />
    <text className="fa-tone-text" x="134" y="85" fontSize="12" fontWeight="800" textAnchor="middle">?</text>
  </>;
}

function Cert() {
  return <>
    <rect className="fa-paper fa-edge" x="14" y="12" width="118" height="84" rx="6" />
    <rect className="fa-ring" x="20" y="18" width="106" height="72" rx="4" />
    <text className="fa-ink" x="73" y="36" fontSize="9" fontWeight="800" textAnchor="middle">자격증</text>
    <rect className="fa-line-fill" x="38" y="44" width="70" height="4" rx="2" />
    <rect className="fa-line-fill" x="46" y="53" width="54" height="4" rx="2" />
    <rect className="fa-line-fill" x="30" y="76" width="34" height="3" rx="1.5" />
    <path className="fa-tone" d="M118 78l-6 26 10-6 8 6-2-26z" />
    <circle className="fa-tone" cx="122" cy="74" r="15" />
    <circle className="fa-ring-on" cx="122" cy="74" r="10" />
    <path className="fa-check" d="M116 74l4 4 7-8" />
  </>;
}

function News() {
  return <>
    <rect className="fa-paper fa-edge" x="10" y="10" width="140" height="92" rx="10" />
    <rect className="fa-tone" x="20" y="20" width="30" height="12" rx="6" />
    <text className="fa-on-tone" x="27" y="29" fontSize="7" fontWeight="800">NEW</text>
    <text className="fa-dim" x="56" y="29" fontSize="7">기술블로그</text>
    <rect className="fa-ink-fill-soft" x="20" y="40" width="80" height="7" rx="3.5" />
    <rect className="fa-ink-fill-soft" x="20" y="52" width="62" height="7" rx="3.5" />
    <rect className="fa-line-fill" x="20" y="68" width="76" height="4" rx="2" />
    <rect className="fa-line-fill" x="20" y="77" width="68" height="4" rx="2" />
    <rect className="fa-line-fill" x="20" y="86" width="50" height="4" rx="2" />
    <rect className="fa-soft" x="106" y="40" width="34" height="50" rx="6" />
    <path className="fa-mid" d="M110 84l9-14 7 9 4-5 6 10z" />
    <circle className="fa-mid" cx="130" cy="52" r="4" />
  </>;
}

const ART: Record<string, ComponentType> = { web: Web, exam: Exam, interview: Interview, ai: Ai, aptitude: Aptitude, cert: Cert, news: News };

export default function HomeFieldArt({ name }: { name: string }) {
  const Art = ART[name];
  if (!Art) return null;
  return <svg className="fa" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false"><Art /></svg>;
}

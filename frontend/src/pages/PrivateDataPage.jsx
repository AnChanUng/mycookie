import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { account } from '../sync';
import { PRIVATE_DOCS, PRIVATE_BANKS, readPrivate, writePrivate, privateProblem } from '../privateDocs';
import { BUNDLED } from '../privateDocsBundled';
import './PrivateDataPage.css';

// 자료 관리(소유자 전용). 면접 준비 자료와 비공개 문제집을 서버에 두고 관리한다.
// 1) 아직 화면 코드에 남은 자료를 서버로 옮긴다  2) 서버 자료를 파일로 내려받는다  3) 파일을 서버에 올린다
// 권한 확인은 감싸는 RoleGate와 서버가 맡는다(쓰기는 서버가 OWNER 권한을 다시 확인한다)
const ROWS = [...PRIVATE_DOCS, PRIVATE_BANKS];
const FORMAT = 'owner-private-data';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const when = iso => (iso ? new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function PrivateDataPage({ back }) {
  const token = account()?.token || '';
  // key → { state: 'loading' | 'saved' | 'empty' | 'error', updatedAt, note }
  const [rows, setRows] = useState(() => Object.fromEntries(ROWS.map(r => [r.key, { state: 'loading' }])));
  const [busy, setBusy] = useState('');
  const [overwrite, setOverwrite] = useState(false);
  const [message, setMessage] = useState(null);
  const fileInput = useRef(null);
  const setRow = (key, row) => setRows(prev => ({ ...prev, [key]: { ...prev[key], ...row } }));

  const check = useCallback(async key => {
    try {
      const { data, updatedAt } = await readPrivate(key, token);
      setRow(key, { state: data === null ? 'empty' : 'saved', updatedAt, note: '' });
      return data;
    } catch {
      setRow(key, { state: 'error', note: '서버 상태를 확인하지 못했어요.' });
      return undefined;
    }
  }, [token]);

  useEffect(() => { ROWS.forEach(r => { check(r.key); }); }, [check]);

  // 한 건을 올리고, 다시 읽어 올린 내용과 같은지 확인한다
  async function upload(key, value) {
    const problem = privateProblem(key, value);
    if (problem) { setRow(key, { note: problem }); return false; }
    try {
      await writePrivate(key, value, token);
      const { data, updatedAt } = await readPrivate(key, token);
      const ok = same(data, value);
      setRow(key, { state: 'saved', updatedAt, note: ok ? '올린 내용과 서버 내용이 같아요.' : '저장은 됐지만 다시 읽은 내용이 달라요. 한 번 더 올려 주세요.' });
      return ok;
    } catch (error) {
      const status = error?.response?.status;
      setRow(key, { note: status === 403 || status === 401 ? '소유자 계정으로 로그인해야 올릴 수 있어요.' : status === 413 ? '자료가 너무 커서 서버가 받지 않았어요.' : '올리지 못했어요. 잠시 후 다시 해 주세요.' });
      return false;
    }
  }

  async function moveBundled() {
    setBusy('move'); setMessage(null);
    let moved = 0, skipped = 0, failed = 0;
    for (const { key, serverOnly } of ROWS) {
      if (serverOnly) continue;
      const current = await check(key);
      if (current === undefined) { failed++; continue; }
      if (current !== null && !overwrite) { skipped++; setRow(key, { note: '서버에 이미 있어 건너뛰었어요.' }); continue; }
      let value;
      try { value = await BUNDLED[key](); } catch { failed++; setRow(key, { note: '화면 코드의 자료를 읽지 못했어요.' }); continue; }
      (await upload(key, value)) ? moved++ : failed++;
    }
    setBusy('');
    setMessage({ ok: !failed, text: `옮김 ${moved}건, 건너뜀 ${skipped}건, 실패 ${failed}건` });
  }

  async function downloadAll() {
    setBusy('download'); setMessage(null);
    const bundle = { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), docs: {} };
    let missing = 0;
    for (const { key } of ROWS) {
      const data = await check(key);
      if (data === undefined) { setBusy(''); setMessage({ ok: false, text: '서버에서 읽지 못한 자료가 있어 내려받기를 멈췄어요.' }); return; }
      if (data === null) { missing++; continue; }
      bundle.docs[key] = data;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(bundle)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `private-data-${bundle.exportedAt.slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setBusy('');
    setMessage({ ok: true, text: `자료 ${Object.keys(bundle.docs).length}건을 파일로 내려받았어요.${missing ? ` 서버에 없는 ${missing}건은 빠졌어요.` : ''}` });
  }

  async function uploadFile(file) {
    setBusy('upload'); setMessage(null);
    let bundle;
    try { bundle = JSON.parse(await file.text()); } catch { bundle = null; }
    const known = ROWS.filter(r => bundle?.docs && Object.hasOwn(bundle.docs, r.key));
    if (bundle?.format !== FORMAT || !known.length) {
      setBusy(''); setMessage({ ok: false, text: '이 화면에서 내려받은 자료 파일이 아니에요.' }); return;
    }
    if (!window.confirm(`파일의 자료 ${known.length}건으로 서버 자료를 덮어써요. 계속할까요?`)) { setBusy(''); return; }
    let done = 0, failed = 0;
    for (const { key } of known) (await upload(key, bundle.docs[key])) ? done++ : failed++;
    setBusy('');
    setMessage({ ok: !failed, text: `올림 ${done}건, 실패 ${failed}건` });
  }

  const savedCount = ROWS.filter(r => rows[r.key].state === 'saved').length;
  return <div className="fade-in private-data">
    <div className="page-header">
      <Link to={back.to} className="back-link">{back.label}</Link>
      <h1>자료 관리</h1>
      <p>면접 준비 자료와 비공개 문제집은 서버에 두고, 권한이 있는 계정에만 내려 줘요. 서버에 {savedCount}건, 전체 {ROWS.length}건.</p>
    </div>

    <section className="private-data-actions" aria-label="자료 옮기기와 백업">
      <div>
        <h2>화면 코드의 자료를 서버로 옮기기</h2>
        <p>아직 화면 코드에 들어 있는 자료를 서버에 저장해요. 올린 뒤 다시 읽어 같은지 확인해요.</p>
        <label><input type="checkbox" checked={overwrite} disabled={!!busy} onChange={e => setOverwrite(e.target.checked)} /> 서버에 이미 있는 자료도 덮어쓰기</label>
        <button type="button" className="exam-btn primary" disabled={!!busy} onClick={moveBundled}>{busy === 'move' ? '옮기는 중…' : '서버로 옮기기'}</button>
      </div>
      <div>
        <h2>백업과 복원</h2>
        <p>서버 자료를 파일 하나로 내려받거나, 내려받은 파일을 다시 올려요. 스테이징에서 받은 파일을 운영에 올릴 수도 있어요.</p>
        <button type="button" className="exam-btn" disabled={!!busy} onClick={downloadAll}>{busy === 'download' ? '내려받는 중…' : '전체 내려받기'}</button>
        <button type="button" className="exam-btn" disabled={!!busy} onClick={() => fileInput.current?.click()}>{busy === 'upload' ? '올리는 중…' : '파일 올리기'}</button>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden aria-label="자료 파일 고르기"
          onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) uploadFile(file); }} />
      </div>
    </section>
    {message && <p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'private-data-ok' : 'private-data-fail'}>{message.text}</p>}

    <table className="private-data-table">
      <thead><tr><th scope="col">자료</th><th scope="col">서버</th><th scope="col">결과</th></tr></thead>
      <tbody>{ROWS.map(({ key, label }) => {
        const row = rows[key];
        return <tr key={key}>
          <th scope="row">{label}</th>
          <td>{row.state === 'loading' ? '확인 중…' : row.state === 'saved' ? `저장됨, ${when(row.updatedAt)}` : row.state === 'empty' ? '아직 없음' : '확인 실패'}</td>
          <td>{row.note || ''}</td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

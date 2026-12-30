import { useState, type FormEvent } from 'react';
import api from '../../api';
import { LOGIN, adminHeaders } from './adminKey';

export default function SolutionImport() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const rows: unknown = JSON.parse(await file.text());
      if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) {
        setFailed(true);
        setMessage('풀이 1~500건이 담긴 JSON 배열 파일을 선택해 주세요.');
        return;
      }
      const { data } = await api.post<{ added: number }>('/algorithm/import', rows, { headers: adminHeaders(LOGIN) });
      setMessage(`${data.added}건을 추가했어요. ${rows.length - data.added}건은 건너뛰었어요.`);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof SyntaxError ? 'JSON 파일을 읽을 수 없어요.' : '가져오지 못했어요. 관리자 로그인과 파일 내용을 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return <details className="admin-public-metrics admin-solution-import">
    <summary>풀이 가져오기</summary>
    <form className="page-header" onSubmit={submit}>
      <p>기존 풀이가 없는 칸만 채우고 웹에 저장합니다.</p>
      <label htmlFor="solution-import-file">풀이 JSON 파일</label>
      <input id="solution-import-file" type="file" accept=".json,application/json" disabled={busy}
        onChange={event => { setFile(event.target.files?.[0] ?? null); setMessage(''); }} />
      <button className="exam-btn sm primary" type="submit" disabled={!file || busy}>{busy ? '가져오는 중' : '가져오기'}</button>
      {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
    </form>
  </details>;
}

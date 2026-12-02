import { useEffect, useRef, useState } from 'react';
import api from '../api';
import useRoles from '../useRoles';

const validRow = row => row && typeof row.id === 'string' && (row.deleted === true ||
  (typeof row.question === 'string' && typeof row.answer === 'string' &&
    (!row.added || (Number.isInteger(row.stage) && typeof row.category === 'string'))));

const DOCUMENT = '/private/docs/official-interview-edits';

export default function useOfficialInterviewEdits(token) {
  const { roles } = useRoles();
  const owner = !!token && roles.includes('OWNER');
  const [loaded, setLoaded] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const ready = owner && loaded?.token === token;

  useEffect(() => {
    if (!owner) return undefined;
    const controller = new AbortController();
    api.get(DOCUMENT, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, timeout: 15000 })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (data?.data !== null && (!Array.isArray(data?.data) || !data.data.every(validRow))) throw new Error('Invalid interview document');
        setLoaded({ token, rows: data.data || [] });
      })
      .catch(() => { if (!controller.signal.aborted) setError('편집 내용을 불러오지 못했습니다. 새로고침해 주세요.'); });
    return () => controller.abort();
  }, [owner, token]);

  async function save(row) {
    if (!ready || pending.current) return false;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const rows = [...loaded.rows.filter(item => item.id !== row.id), row];
      await api.put(DOCUMENT, { data: rows }, { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 });
      setLoaded({ token, rows });
      return true;
    } catch {
      setError('저장하지 못했습니다. 다시 시도해 주세요.');
      return false;
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return { rows: ready ? loaded.rows : [], owner, ready, saving, error, save };
}

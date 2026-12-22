import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePrivateDocs } from '../hooks/usePrivateDoc';
import { PRIVATE_DOCS, PRIVATE_BANKS } from '../privateDocs';
import { privatePath } from '../privatePath';

const LABELS = Object.fromEntries([...PRIVATE_DOCS, PRIVATE_BANKS].map(d => [d.key, d.label]));

type DocsState = ReturnType<typeof usePrivateDocs>;

/** 불러오는 중, 권한 없음, 자료 없음, 오류를 알려 주는 문구. emptyHint로 자료가 없을 때의 안내를 바꿀 수 있다 */
export function PrivateDocStatus({ state, what = '자료', emptyHint }: { state: Pick<DocsState, 'status' | 'error' | 'missing' | 'retry'>; what?: string; emptyHint?: ReactNode }) {
  if (state.status === 'loading') return <p role="status">{what} 불러오는 중…</p>;
  if (state.status === 'denied') return <p role="alert">{state.error || '이 계정에는 볼 권한이 없어요. 권한이 있는 계정으로 로그인해 주세요.'}</p>;
  if (state.status === 'empty') return <p role="status">
    서버에 아직 자료가 없어요({state.missing.map(key => LABELS[key] || key).join(', ')}). {emptyHint === undefined
      ? <><Link to={privatePath('data')}>자료 관리</Link>에서 파일을 올려 주세요.</>
      : emptyHint}
  </p>;
  if (state.status === 'error') return <p role="alert">
    {state.error || `${what} 불러오지 못했어요. 잠시 후 다시 해 주세요.`} <button type="button" className="exam-btn sm" onClick={state.retry}>다시 불러오기</button>
  </p>;
  return null;
}

/**
 * 서버 자료를 받은 뒤에만 children(docs)을 그린다. 그 전에는 상태 문구를 보여 준다.
 * keys와 optional은 바뀌지 않는 배열(파일 맨 위 상수)로 준다
 */
type PrivateDocsProps = { keys: string[]; optional?: string[]; what?: string; emptyHint?: ReactNode; children: (docs: DocsState['docs']) => ReactNode };
export default function PrivateDocs({ keys, optional, what, emptyHint, children }: PrivateDocsProps) {
  const state = usePrivateDocs(keys, optional);
  if (state.status !== 'ready') return <PrivateDocStatus state={state} what={what} emptyHint={emptyHint} />;
  return children(state.docs);
}

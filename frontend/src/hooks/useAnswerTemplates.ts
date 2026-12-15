import { useEffect, useSyncExternalStore } from 'react';
import { ANSWER_TEMPLATES, mergeAnswerTemplates } from '../data/interviewHub';
import { readPrivate, writePrivate } from '../privateDocs';
import useRoles from '../useRoles';

// 답변 템플릿의 고친 내용. 소유자가 고친 템플릿만 서버 문서(answer-templates)에 { [id]: [[라벨, 문장], ...] }로 둔다.
// 템플릿 안내 상자와 질문 쓰기 칸(템플릿 넣기)이 같은 값을 쓰도록 화면 전체가 한 저장소를 나눠 본다
const KEY = 'answer-templates';
let state = { saved: null, templates: ANSWER_TEMPLATES };
// 읽기와 저장마다 하나씩 올린다. 늦게 도착한 예전 읽기가 더 새 저장이나 읽기 결과를 덮지 못하게 한다
let generation = 0;
const listeners = new Set<() => void>();
const set = next => { state = { ...state, ...next }; listeners.forEach(l => l()); };
const subscribe = l => { listeners.add(l); return () => { listeners.delete(l); }; };

/** 고친 템플릿 목록. token을 주면 소유자일 때 서버에서 읽고, 고치기(save)와 기본값 되돌리기(reset)를 쓸 수 있다 */
export default function useAnswerTemplates(token = '') {
  const { roles } = useRoles();
  const owner = !!token && roles.includes('OWNER');
  const snap = useSyncExternalStore(subscribe, () => state);

  // 템플릿 상자를 열 때마다 다시 읽는다(자료 관리에서 복원한 내용도 바로 보이게). 서버에서 읽는 곳은 상자 하나뿐이다
  useEffect(() => {
    if (!owner) return;
    const mine = ++generation;
    readPrivate(KEY, token)
      .then(({ data }) => { if (mine === generation) set({ saved: data, templates: mergeAnswerTemplates(data) }); })
      .catch(() => {});
    return () => { if (mine === generation) generation += 1; };
  }, [owner, token]);

  async function write(id, lines) {
    const mine = ++generation;
    // 서버는 문서 전체를 덮어쓰므로, 저장 직전에 최신 문서를 다시 읽어 다른 탭에서 고친 템플릿을 지우지 않는다
    const { data } = await readPrivate(KEY, token);
    const latest = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    const next = { ...latest };
    if (lines) next[id] = lines; else delete next[id];
    // 빈 객체는 서버가 받지 않으므로, 모두 되돌린 경우에는 표시만 남긴다
    await writePrivate(KEY, Object.keys(next).length ? next : { reset: true }, token);
    if (mine === generation) set({ saved: next, templates: mergeAnswerTemplates(next) });
  }

  return {
    templates: snap.templates,
    owner,
    save: (id, lines) => write(id, lines),
    reset: id => write(id, null),
  };
}

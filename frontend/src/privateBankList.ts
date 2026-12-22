// 비공개 문제집 목록(서버에서 받은 묶음 배열)에서 문제집을 찾는 도우미. 자료 내용은 두지 않는다
// 주소의 문제집 번호는 같은 키를 쓰는 문제집이 있을 수 있어 묶음 키와 함께 쓴다
import type { QuestionBank, Sections } from './types/question';

// 비공개 문제집 하나와 그 묶음(GET /private/bank-data)
export type PrivateBank = QuestionBank & { sections: Sections };
export interface PrivateBankGroup { key: string; name?: string; banks?: PrivateBank[] }

export const privateBankId = (group: { key: string }, bank: { key: string }): string => `${group.key}-${bank.key}`;

export function findPrivateBank(groups: PrivateBankGroup[] | null | undefined, id: string) {
  for (const group of Array.isArray(groups) ? groups : []) {
    for (const bank of group.banks || []) if (privateBankId(group, bank) === id) return { group, bank };
  }
  return null;
}

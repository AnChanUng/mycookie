// 주소의 문제집 번호는 같은 키를 쓰는 문제집이 있을 수 있어 묶음 키와 함께 쓴다
export const privateBankId = (group, bank) => `${group.key}-${bank.key}`;

export function findPrivateBank(groups, id) {
  for (const group of Array.isArray(groups) ? groups : []) {
    for (const bank of group.banks || []) if (privateBankId(group, bank) === id) return { group, bank };
  }
  return null;
}

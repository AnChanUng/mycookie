import { createContext } from 'react';

// 답변 글에서 핵심어를 굵게 표시하는 도우미. 핵심어 자료(문항 번호 → 핵심어 목록)는 서버 문서에서 받아 인자로 넘긴다.
// 화면 깊은 곳까지 넘기기 쉽게 컨텍스트로도 내려 준다(자료가 없으면 빈 객체라 굵은 표시만 빠진다)
// 문항 번호 → 핵심어 목록
export type CoreMap = Record<string, string[]>;
export interface CorePart { text: string; bold: boolean }

export const AnswerCores = createContext<CoreMap>({});

/** 글을 핵심어와 나머지로 나눈다. cores는 { 문항 번호: [핵심어] } */
export function coreParts(text: string, id: string, cores?: CoreMap | null): CorePart[] {
  const phrases = [...(cores?.[id] || [])].sort((a, b) => b.length - a.length);
  const parts: CorePart[] = [];
  let at = 0;
  while (at < text.length) {
    let start = text.length, match = '';
    for (const phrase of phrases) {
      const index = text.indexOf(phrase, at);
      if (index >= 0 && index < start) { start = index; match = phrase; }
    }
    if (start > at) parts.push({ text: text.slice(at, start), bold: false });
    if (!match) break;
    parts.push({ text: match, bold: true });
    at = start + match.length;
  }
  return parts;
}

/** 핵심어를 마크다운 굵은 글씨로 바꾼다 */
export function coreMarkdown(text: string, id: string, cores?: CoreMap | null): string {
  return coreParts(text, id, cores).map(part => part.bold ? '**' + part.text + '**' : part.text).join('');
}

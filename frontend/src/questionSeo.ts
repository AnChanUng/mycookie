// 질문 하나하나의 주소와 검색 설명. 전공노트(/notes/:id)와 웹 필수지식(/web-essentials/:id) 화면, 검색용 HTML, 사이트맵이 같이 쓴다.
// 데이터는 들여오지 않아 화면 묶음 크기를 늘리지 않는다
export const notePath = (id: string) => `/notes/${id}`;
export const webEssentialPath = (id: string) => `/web-essentials/${id}`;

// 마크다운 답변을 한 줄 평문으로
export function plainAnswer(md: string): string {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*([-*]|\d+\.)\s+/gm, '')
    .replace(/[`*#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// 검색 결과에 보일 설명: 답변 첫머리를 150자 안으로 자른다
export function questionDescription(answer: string): string {
  const text = plainAnswer(answer);
  return text.length > 150 ? `${text.slice(0, 148).trimEnd()}…` : text;
}

// 검색 결과 제목: 질문 뒤에 과목을 붙여 무엇을 다루는지 알 수 있게 한다
export const questionTitle = (title: string, subject: string) => `${title} (${subject} 면접 질문)`;

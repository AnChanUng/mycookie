// 채팅(전체 채팅, 쿠키 도우미)이 쓰는 모양

/** 서버는 반응을 이모지 → 누른 사람(방문자 번호 앞 8자) 목록으로 보낸다 */
export type Reactions = Record<string, string[]>;
/** 화면에 그리는 반응 하나 */
export interface ReactionItem { emoji: string; count: number; mine: boolean }

/** 전체 채팅의 글 하나(GET /lounge/messages) */
export interface ChatMessage {
  id: number;
  clientId?: string;
  visitor: string;
  nickname: string;
  text: string;
  at: string;
  deleted?: boolean;
  reactions?: Reactions;
}
/** 보내는 중이거나 보내지 못한 글. 아직 서버 번호가 없다 */
export interface PendingMessage {
  clientId: string;
  visitorId: string;
  visitor: string;
  nickname: string;
  text: string;
  at: string;
  status: string;
}
/** 지금 사이트에 있는 사람 */
export interface Participant { id: string; nickname: string }

/** 쿠키 도우미에 연결한 문제 */
export interface StudyReference { bank: string; id: string; title: string }
/** 답변 근거로 쓴 사이트 자료. 답변 글의 [n]이 이 번호를 가리킨다 */
export interface CookieSource { n: number; title: string; url: string; excerpt?: string }
/** 쿠키 도우미의 답변(POST /chatbot/ask) */
export interface CookieReply { answer?: string; status?: string; grounded?: boolean; sources?: CookieSource[]; remainingToday?: number }
/** 질문 하나와 그 답변. 답을 기다리는 동안에는 answer가 없다 */
export interface ChatTurn extends CookieReply { question: string; studyTitle?: string; askedAt: Date; answeredAt?: Date }

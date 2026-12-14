import { useOutletContext } from 'react-router-dom';

// 공통 틀(Layout)이 Outlet context로 넘기는 쿠키 도우미
type CookieAssistantContext = {
  banks?: string[];
  openQuestion: (question: { bank: string; id: string; title: string }, opener: HTMLElement) => void;
};

export default function AskCookieAboutQuestion({ bank, question }: { bank?; question? }) {
  const assistant = useOutletContext<{ cookieAssistant?: CookieAssistantContext } | undefined>()?.cookieAssistant;
  if (!assistant?.banks?.includes(bank)) return null;
  return <button type="button" className="exam-btn sm"
    onClick={event => assistant.openQuestion({ bank, id: String(question.id), title: question.topic || question.q }, event.currentTarget)}>
    이 문제 물어보기
  </button>;
}

import { useOutletContext } from 'react-router-dom';

export default function AskCookieAboutQuestion({ bank, question }) {
  const assistant = useOutletContext()?.cookieAssistant;
  if (!assistant?.banks?.includes(bank)) return null;
  return <button type="button" className="exam-btn sm"
    onClick={event => assistant.openQuestion({ bank, id: String(question.id), title: question.topic || question.q }, event.currentTarget)}>
    이 문제 물어보기
  </button>;
}

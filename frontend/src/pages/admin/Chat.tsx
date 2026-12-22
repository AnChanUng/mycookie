import { useState } from 'react';
import api from '../../api';
import { Panel } from '../../components/AdminDashboard';
import { adminHeaders } from './adminKey';
import { fmtAt } from './format';
import type { ChatRow } from './types';

// 채팅방에 올라온 글. 부적절한 글은 여기서 지운다
export default function Chat({ chat, adminKey, onChange }: { chat: ChatRow[]; adminKey: string; onChange: (next: ChatRow[]) => void }) {
  const [busy, setBusy] = useState(0);

  const remove = (item: ChatRow) => {
    setBusy(item.id);
    api.delete(`/admin/lounge/messages/${item.id}`, { headers: adminHeaders(adminKey), timeout: 60000 })
      .then(() => onChange(chat.filter(m => m.id !== item.id)))
      .catch(() => {})
      .finally(() => setBusy(0));
  };

  if (!chat.length) return <p className="exam-note">아직 올라온 채팅이 없습니다.</p>;

  return (
    <>
      <Panel title={`최근 채팅 ${chat.length}건`}>
        <div className="exam-table-wrap">
          <table className="exam-table admin-table">
            <thead><tr><th>시각</th><th>방문자</th><th>닉네임</th><th>내용</th><th>삭제</th></tr></thead>
            <tbody>
              {chat.map(m => (
                <tr key={m.id}>
                  <td>{fmtAt(m.at)}</td>
                  <td className="num">{m.visitor}</td>
                  <td>{m.nickname}</td>
                  <td className="admin-msg">{m.deleted ? '(채팅 화면에서 가린 글이에요. 내용은 남아 있지 않아요)' : m.text}</td>
                  <td><button type="button" className="exam-btn sm" disabled={busy === m.id} onClick={() => remove(m)}>삭제</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="exam-note">지운 글은 열려 있는 채팅 창에서도 몇 초 안에 사라집니다. 30일이 지난 글은 자동으로 정리됩니다.</p>
      </Panel>
    </>
  );
}

import { useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { CompanyExam } from './exam/CompanyExam';
import RoleGate from '../components/RoleGate';
import { canOpenPrivateBanks } from '../useRoles';
import { decodePrivateId, freshKey, privateBanksPath } from '../privatePath';
import usePrivateDoc from '../hooks/usePrivateDoc';
import { PrivateDocStatus } from '../components/PrivateDocs';
import { PRIVATE_BANKS } from '../privateDocs';
import { findPrivateBank, privateBankId } from '../privateBankList';
import './CsNotesPage.css';

// 비공개 문제집(/private/banks). 계정으로 막는다: 찬웅(OWNER), 관리자 페이지에서 열어 준 계정, 서버 환경변수(PRIVATE_BANK_NICKNAMES)에 적은 계정만 열린다
// 문제 데이터는 화면 코드에 두지 않고, 서버가 권한을 확인한 뒤에만 내려 준다(/private/bank-data)
// 주소 만들기는 privatePath.js에 둔다(계정 메뉴가 이 화면 코드를 같이 불러오지 않게). 주소창 쿼리(?k=)는 들어올 때마다 바뀐다

export default function PrivateBanksPage() {
  return <RoleGate allow={canOpenPrivateBanks} title="전공필기 문제집">
    <PrivateBanks />
  </RoleGate>;
}

function PrivateBanks() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const banks = usePrivateDoc(PRIVATE_BANKS.key);

  // 들어올 때마다(새로고침 포함) 주소창 쿼리를 새 무작위 값으로 바꾼다. 화면 이동은 하지 않는다
  useEffect(() => {
    navigate({ pathname: location.pathname, search: `?k=${freshKey()}` }, { replace: true });
  }, [location.pathname, navigate]);

  if (banks.status !== 'ready') return <div className="fade-in">
    <PrivateDocStatus state={{ ...banks, missing: [PRIVATE_BANKS.key] }} what="문제집을" emptyHint="문제집이 올라오면 여기에 보여요." />
  </div>;
  const groups = Array.isArray(banks.data) ? banks.data : [];

  if (id) {
    // 주소의 ID는 base64url. 예전 주소(ID 그대로)로 와도 열리게 둘 다 찾는다
    const decoded = decodePrivateId(id);
    const found = (decoded && findPrivateBank(groups, decoded)) || findPrivateBank(groups, id);
    if (!found) return <div className="fade-in"><p role="alert">찾을 수 없는 문제집입니다. <Link to={privateBanksPath()}>문제집 목록</Link></p></div>;
    return <CompanyExam company={found.bank} back={{ to: privateBanksPath(), label: '← 전공필기 문제집' }} />;
  }

  return (
    <div className="fade-in">
      <div className="page-header">
        <Link to="/" className="back-link">← 홈으로</Link>
        <h1>전공필기 문제집</h1>
        <p>복기 문제집과 컴퓨터일반 문제집을 모았습니다.</p>
      </div>
      {groups.map(group => (
        <section key={group.key} style={{ marginTop: 24 }}>
          <div className="section-title">{group.name}</div>
          {group.desc && <p className="exam-lede">{group.desc}</p>}
          <div className="exam-company-grid">
            {group.banks.map(bank => {
              const bankId = privateBankId(group, bank);
              return <Link key={bankId} to={privateBanksPath(bankId)} className="exam-company-card">
                <span className="exam-company-abbr">{bank.abbr}</span>
                <span className="exam-company-name">{bank.name}</span>
                {bank.source?.label && <span className="exam-company-source">{bank.source.label}</span>}
                <span className="exam-company-meta">{bank.meta}</span>
              </Link>;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

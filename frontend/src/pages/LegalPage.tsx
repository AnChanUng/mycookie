import { Link } from 'react-router-dom';
import { OPERATOR, CONTACT_EMAIL } from '../siteOperator';
import './InfoPages.css';

const EFFECTIVE = '2026년 11월 18일';
const CONTACT = 'https://github.com/AnChanUng/mycookie/issues';

// 약관 문서: 조항마다 [제목, 본문 또는 { intro, items: [항목, 설명] }]
type LegalDoc = { title: string; effective?: string; sections: [string, string | { intro?: string; items: [string, string][] }][] };

const TERMS: LegalDoc = {
  title: '서비스 이용약관',
  sections: [
    ['제1조 (목적)', '이 약관은 마이쿠키(이하 "서비스")를 이용하는 데 필요한 조건과 절차, 운영자와 이용자의 권리 · 의무를 정합니다.'],
    ['제2조 (서비스 내용)', '서비스는 개발자 올인원 학습 플랫폼으로 학습 자료, 문제 풀이, 기술면접 연습, 대결, 채팅, 학습 기록 기능을 무료로 제공합니다. 서비스 내용은 운영 상황에 따라 바뀌거나 중단될 수 있으며, 바뀐 내용은 패치노트로 알립니다.'],
    ['제3조 (계정)', '새 계정은 간편 로그인(구글 · 네이버 · 카카오 · 깃허브 등)으로 만들 수 있습니다. 이전에 닉네임과 비밀번호로 만든 계정은 닉네임 또는 인증한 이메일과 비밀번호로 계속 로그인할 수 있습니다. 계정 관리 책임은 이용자에게 있으며, 다른 사람의 계정을 쓰거나 계정을 넘겨서는 안 됩니다.'],
    ['제4조 (이용자의 의무)', '이용자는 다음 행위를 해서는 안 됩니다. ① 다른 이용자를 괴롭히거나 불쾌감을 주는 글 · 대화 ② 법령에 어긋나거나 타인의 권리를 침해하는 내용 게시 ③ 자동화 프로그램으로 서비스를 과도하게 호출하거나 자료를 대량 수집하는 행위 ④ 대결 결과나 학습 기록을 조작하는 행위 ⑤ 서비스 운영을 방해하는 행위.'],
    ['제5조 (게시물)', '채팅 · 대화 등 이용자가 작성한 글의 권리는 작성자에게 있습니다. 운영자는 서비스 제공에 필요한 범위에서만 이를 표시하며, 제4조를 위반한 글은 알리지 않고 가리거나 지울 수 있습니다.'],
    ['제6조 (학습 자료)', '서비스의 문제 · 해설 · 학습 자료는 학습용으로 작성한 것으로, 실제 시험이나 기업의 공식 자료가 아니며 오류가 있을 수 있습니다. 오류는 사이트의 건의 및 오류 제보 메뉴로 알려 주세요. 학습 자료를 허락 없이 복제 · 배포하거나 영리 목적으로 쓸 수 없습니다.'],
    ['제7조 (이용 제한)', '운영자는 이용자가 이 약관을 위반하면 사전 안내 후(긴급한 경우 사후 안내) 서비스 이용을 제한할 수 있습니다.'],
    ['제8조 (책임의 한계)', '서비스는 무료로 제공되며, 운영자는 천재지변 · 외부 서비스 장애 등 운영자가 통제할 수 없는 사유로 생긴 손해와, 학습 자료를 이용한 결과(시험 · 채용 결과 등)에 대해 책임지지 않습니다.'],
    ['제9조 (약관의 변경)', '운영자는 필요한 경우 약관을 바꿀 수 있으며, 바꾼 약관은 시행 7일 전부터 서비스에 알립니다.'],
  ],
};

const PRIVACY: LegalDoc = {
  title: '개인정보 처리방침',
  effective: '2026년 12월 22일',
  sections: [
    ['1. 처리하는 개인정보', {
      items: [
        ['계정', '닉네임, 비밀번호(복호화할 수 없는 BCrypt 해시로만 저장), 로그인 상태 유지용 토큰, 간편 로그인(구글 · 네이버 · 카카오 · 깃허브)을 쓰면 각 회사가 주는 고유 번호와 동의한 항목(별명 · 이메일, 네이버는 연령대)'],
        ['학습 기록', '문제 풀이 · 오답 · 북마크 · 대결 기록, 티어'],
        ['이용 기록', '브라우저마다 만든 익명 방문자 ID, 방문한 화면 경로, 기기 종류, 이용 시각'],
        ['커뮤니티', '채팅 · 1:1 대화 내용, 도배 방지를 위한 IP 주소의 해시값'],
        ['알림', '받은 알림의 종류, 받은 시각, 읽은 시각과 알림 설정. 1:1 대화 내용은 알림에 저장하지 않으며, 알림은 90일이 지나면 지웁니다.'],
        ['보안 기록', '비정상 요청을 막기 위한 IP 주소와 브라우저 정보(User-Agent)'],
        ['이메일(선택)', '계정에 등록한 이메일은 비밀번호 재설정에 씁니다. 학습 메일 구독은 계정과 따로 이메일 주소와 신청 · 확인 시각만 저장하며, 수신 거부하면 바로 지우고 메일로 받은 인증 번호를 입력하지 않은 신청은 하루 안에 지웁니다. 메일 발송에 실패하면 원인을 확인하려고 받는 주소와 오류 요약(본문 제외)을 30일 동안만 보관합니다.'],
        ['건의 · 제보(선택)', '이용자가 적은 제목과 내용, 제보한 화면 주소, 브라우저 정보(User-Agent). 제목과 내용 · 화면 주소 · 브라우저 정보는 운영자의 GitHub 저장소에 이슈로 등록되며, 닉네임과 방문자 ID는 등록하지 않습니다.'],
      ],
    }],
    ['2. 처리 목적', '계정 확인과 학습 기록 저장 · 동기화, 순위 · 티어 · 대결 기능 제공, 서비스 개선을 위한 이용 통계, 도배 · 비정상 접근 차단에 씁니다. 광고나 마케팅에는 쓰지 않습니다.'],
    ['3. 보유 기간', '계정과 학습 기록은 계정을 삭제할 때까지 보관합니다. 설계 문제와 Spring 서술형에서 이력 저장을 선택한 답안 원문과 채점 결과는 제출 이력에서 직접 삭제할 수도 있습니다. 학습 메일 구독 이메일은 구독하는 동안만 보관합니다. 삭제를 요청하면 지체 없이 지웁니다. 이용 통계와 보안 기록은 서비스 운영과 보안에 필요한 기간만 보관합니다.'],
    ['4. 처리 위탁 · 국외 이전', {
      intro: '서비스와 데이터베이스는 운영자가 직접 관리하는 국내 서버에서 운영합니다. 다음 외부 서비스를 함께 이용하며, 이때 데이터가 국외에서 처리되거나 저장될 수 있습니다.',
      items: [
        ['Cloudflare', '접속 중계(HTTPS)와 비정상 접근 차단. 접속할 때 IP 주소와 요청 내용이 거쳐 갑니다.'],
        ['Google Drive', '암호화한 데이터베이스 백업 보관'],
        ['Google Gemini API', '면접 연습에서 이용자가 녹음하거나 입력한 답변의 받아쓰기 · 피드백, 설계 문제에서 제출한 답안의 채점, Spring 서술형에서 동의 후 AI 재검토를 요청할 때 문제·보류 기준·답안 전체 전송, 쿠키 도우미에 입력한 질문의 답변 생성'],
        ['GitHub · Mattermost', '건의 · 제보 내용을 저장소 이슈로 등록하고 운영자에게 알림(제보를 보낼 때만)'],
        ['Instagram(Meta)', '첫 화면 맨 아래 Shorts 줄이 화면에 가까워지면 인스타그램 재생기를 불러오며, 이때 인스타그램이 접속 정보와 자사 쿠키를 처리합니다(그 줄까지 내려 보지 않으면 불러오지 않습니다).'],
      ],
    }],
    ['5. 제3자 제공', '법령에 따른 요청이 있는 경우를 빼고 개인정보를 제3자에게 제공하지 않습니다.'],
    ['6. 이용자의 권리', '이용자는 언제든지 자신의 개인정보 열람, 정정, 삭제와 처리 정지를 요청할 수 있습니다. 개인정보 보호책임자에게 이메일로 요청해 주세요.'],
    ['7. 안전성 확보 조치', '비밀번호는 해시로만 저장하고, 통신은 HTTPS로 암호화합니다. 관리 기능은 별도의 관리자 키로 보호하며, 비정상 요청은 횟수 제한과 차단으로 막습니다.'],
    ['8. 브라우저 저장소', '학습 기록 · 화면 설정 · 익명 방문자 ID를 브라우저 저장소(localStorage)에 저장합니다. 브라우저 설정에서 언제든지 지울 수 있으며, 지우면 로그인하지 않은 상태의 기록은 사라집니다.'],
    ['9. 개인정보 보호책임자', `개인정보 처리와 보호에 관한 업무는 개인정보 보호책임자가 맡습니다. 개인정보 보호책임자는 ${OPERATOR}(대표)입니다. 개인정보 관련 문의, 불만, 피해 구제 요청은 아래 이메일로 보내 주세요. 지체 없이 답변하고 처리합니다.`],
  ],
};

// 서비스 이용약관 · 개인정보 처리방침
export default function LegalPage({ kind }: { kind? }) {
  const isPrivacy = kind === 'privacy';
  const doc = isPrivacy ? PRIVACY : TERMS;
  return (
    <article className="info-page legal-page" key={kind}>
      <nav className="legal-tabs" aria-label="정책 문서">
        <Link to="/terms" aria-current={isPrivacy ? undefined : 'page'}>서비스 이용약관</Link>
        <Link to="/privacy" aria-current={isPrivacy ? 'page' : undefined}>개인정보 처리방침</Link>
      </nav>
      <header className="info-hero">
        <h1>{doc.title}</h1>
        <p>{isPrivacy
          ? '마이쿠키가 어떤 개인정보를 처리하고, 이용자가 자신의 정보를 어떻게 관리할 수 있는지 안내합니다.'
          : '마이쿠키의 이용 조건과 계정, 게시물, 학습 자료에 관한 기준을 안내합니다.'}</p>
        <p className="legal-effective">시행일 {doc.effective || EFFECTIVE}</p>
      </header>
      <nav className="legal-toc" aria-labelledby="legal-toc-heading">
        <h2 id="legal-toc-heading">목차</h2>
        <ul>
          {doc.sections.map(([heading], index) => (
            <li key={heading}><a href={`#section-${index + 1}`}>{heading}</a></li>
          ))}
          {!isPrivacy && <li><a href="#terms-contact">문의</a></li>}
        </ul>
      </nav>
      <div className="legal-body">
        {doc.sections.map(([h, body], index) => (
          <section key={h} id={`section-${index + 1}`}>
            <h2>{h}</h2>
            {typeof body === 'string' ? <p>{body}</p> : (
              <>
                {body.intro && <p>{body.intro}</p>}
                <dl className="legal-details">
                  {body.items.map(([label, detail]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{detail}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {isPrivacy && h.startsWith('9.') && (
              <p><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
            )}
          </section>
        ))}
        {!isPrivacy && <section id="terms-contact">
          <h2>문의</h2>
          <p>메일(<a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>)이나 <a href={CONTACT} target="_blank" rel="noreferrer">GitHub 이슈</a>로 문의해 주세요.</p>
        </section>}
      </div>
    </article>
  );
}

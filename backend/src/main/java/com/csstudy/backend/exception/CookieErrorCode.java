package com.csstudy.backend.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

/**
 * 마이쿠키에서 쓰는 모든 오류를 한곳에 모은 목록.
 *
 * <p>새 오류가 생기면 여기에 한 줄 추가하고 {@code throw new CookieException(CookieErrorCode.이름)}으로 던진다.
 * 응답은 {@link CookieExceptionHandler}가 {@code {"code": "이름", "error": "사용자에게 보여 줄 문구"}}로 만든다.
 * 화면은 {@code error}를 그대로 보여 주고, 분기가 필요하면 {@code code}를 본다.
 *
 * <p>규칙
 * <ul>
 *   <li>이름은 {@code 도메인_상황}(예: {@code NICKNAME_DUPLICATED}), 문구는 사용자에게 바로 보여 줄 수 있는 존댓말</li>
 *   <li>문구에 내부 정보(SQL, 클래스 이름, 개인정보)를 넣지 않는다</li>
 *   <li>한 번 쓴 이름은 화면이 기대고 있을 수 있으니 바꾸지 않는다</li>
 * </ul>
 */
public enum CookieErrorCode {

    // 공통
    INVALID_REQUEST(HttpStatus.BAD_REQUEST, "요청 내용이 올바르지 않아요. 입력한 값을 확인해 주세요."),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "로그인이 필요해요."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "이 작업을 할 권한이 없어요."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "찾는 정보가 없어요."),
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED, "지원하지 않는 요청 방식이에요."),
    CONFLICT(HttpStatus.CONFLICT, "이미 있는 정보와 겹쳐요. 새로고침한 뒤 다시 시도해 주세요."),
    PAYLOAD_TOO_LARGE(HttpStatus.PAYLOAD_TOO_LARGE, "보낸 내용이 너무 커요."),
    TOO_MANY_REQUESTS(HttpStatus.TOO_MANY_REQUESTS, "요청이 너무 많아요. 잠시 후 다시 시도해 주세요."),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요."),
    SERVICE_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "지금은 이 기능을 쓸 수 없어요. 잠시 후 다시 시도해 주세요."),
    UNPROCESSABLE(HttpStatus.UNPROCESSABLE_ENTITY, "처리할 수 있는 내용이 없어요. 입력한 내용을 확인해 주세요."),
    BAD_GATEWAY(HttpStatus.BAD_GATEWAY, "외부 서비스에서 답을 받지 못했어요. 잠시 후 다시 시도해 주세요."),

    // 개발 일지
    DEVLOG_EDIT_CONFLICT(HttpStatus.CONFLICT, "다른 사람이 먼저 고쳤어요. 새로고침한 뒤 다시 저장해 주세요."),

    // CS 서술형
    CS_ANSWER_TOO_LONG(HttpStatus.BAD_REQUEST, "답안은 5,000자까지 입력할 수 있어요."),

    // 코딩테스트 스터디
    ALGORITHM_EDIT_CODE_WRONG(HttpStatus.FORBIDDEN, "편집 코드가 맞지 않아요. 다시 확인해 주세요."),
    ALGORITHM_EDIT_LOCKED(HttpStatus.TOO_MANY_REQUESTS, "편집 코드를 너무 여러 번 틀려서 고치기를 막았어요. 내일 다시 시도해 주세요."),
    ALGORITHM_EDIT_CONFLICT(HttpStatus.CONFLICT, "그사이 먼저 바뀌었어요. 내 글을 복사해 두고 새로 연 내용에 다시 넣어 주세요."),

    // 검색
    SEARCH_QUERY_INVALID(HttpStatus.BAD_REQUEST, "검색어를 1자 이상 100자 이하로 입력해 주세요."),

    // 쿠키 도우미
    CHATBOT_QUESTION_INVALID(HttpStatus.BAD_REQUEST, "질문을 1자 이상 500자 이하로 입력해 주세요."),
    CHATBOT_STUDY_NOT_FOUND(HttpStatus.NOT_FOUND, "연결된 연습 문제를 찾을 수 없어요."),
    CHATBOT_DAILY_LIMIT(HttpStatus.TOO_MANY_REQUESTS, "오늘 질문 한도를 다 썼어요."),
    CHATBOT_TOTAL_LIMIT(HttpStatus.TOO_MANY_REQUESTS, "오늘 AI 답변 한도를 다 썼어요. 저장된 해설은 확인할 수 있어요."),

    // 채팅
    LOUNGE_MESSAGE_NOT_FOUND(HttpStatus.NOT_FOUND, "이미 없는 메시지예요."),

    // Spring 서술형 연습
    SPRING_WRITTEN_QUESTION_NOT_FOUND(HttpStatus.NOT_FOUND, "문항을 찾을 수 없어요."),
    SPRING_WRITTEN_ATTEMPT_NOT_FOUND(HttpStatus.NOT_FOUND, "저장한 답안을 찾을 수 없어요. 목록을 새로고침해 주세요."),
    SPRING_WRITTEN_ATTEMPT_DUPLICATED(HttpStatus.CONFLICT, "같은 요청으로 이미 다른 답안이 저장되어 있어요. 답안을 다시 제출해 주세요."),
    SPRING_WRITTEN_REPORT_CLOSED(HttpStatus.CONFLICT, "이미 신고했거나 검수가 끝난 답안이에요. 목록을 새로고침해 주세요."),

    // 학습 메일
    NEWSLETTER_CODE_WRONG(HttpStatus.BAD_REQUEST, "인증 번호가 맞지 않아요. 메일의 6자리 번호를 다시 확인해 주세요."),
    NEWSLETTER_CODE_EXPIRED(HttpStatus.BAD_REQUEST, "인증 번호가 만료되었거나 받은 적이 없어요. 새 번호를 받아 주세요."),
    LOGIN_LOCKED(HttpStatus.TOO_MANY_REQUESTS, "비밀번호를 여러 번 틀려서 잠시 로그인을 막았어요. 잠시 후 다시 시도해 주세요."),
    NEWSLETTER_CODE_LOCKED(HttpStatus.TOO_MANY_REQUESTS, "인증 번호를 너무 여러 번 틀렸어요. 새 번호를 받아 주세요."),
    REPORT_DAILY_LIMIT(HttpStatus.TOO_MANY_REQUESTS, "오늘 보낼 수 있는 제보 수를 넘었습니다. 내일 다시 보내 주세요."),
    FEEDBACK_DAILY_LIMIT(HttpStatus.TOO_MANY_REQUESTS, "오늘 보낼 수 있는 제보 수를 넘었습니다. 내일 다시 보내 주세요."),
    DONATION_DAILY_LIMIT(HttpStatus.TOO_MANY_REQUESTS, "오늘은 더 올릴 수 없습니다. 내일 다시 시도해 주세요."),
    DONATION_STORAGE_FULL(HttpStatus.SERVICE_UNAVAILABLE, "지금은 자료 보관 공간이 가득 차 더 받을 수 없어요. 나중에 다시 시도해 주세요."),
    NEWSLETTER_CODE_DAILY_LIMIT(HttpStatus.TOO_MANY_REQUESTS, "오늘 보낼 수 있는 인증 번호 메일을 모두 보냈어요. 내일 다시 시도해 주세요."),
    NEWSLETTER_ALREADY(HttpStatus.CONFLICT, "이미 등록된 메일입니다."),
    NEWSLETTER_NOT_SUBSCRIBED(HttpStatus.NOT_FOUND, "구독 중인 메일이 아니에요. 구독할 때 쓴 주소를 다시 확인해 주세요."),
    NEWSLETTER_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "지금은 메일 서버가 준비되지 않았어요. 잠시 후 다시 시도해 주세요."),
    NEWSLETTER_FULL(HttpStatus.CONFLICT, "학습 메일 구독자가 가득 찼어요. 자리가 나면 다시 열릴 테니 나중에 다시 신청해 주세요."),
    NEWSLETTER_CONCEPT_NOT_FOUND(HttpStatus.NOT_FOUND, "찾는 개념 설명이 없어요. 메일의 링크를 다시 확인해 주세요."),

    // 계정
    NICKNAME_DUPLICATED(HttpStatus.CONFLICT, "이미 사용 중인 닉네임입니다. 다른 이름을 사용해 주세요."),
    NICKNAME_RESERVED(HttpStatus.BAD_REQUEST, "관리용으로 예약된 닉네임이에요. 다른 이름을 사용해 주세요."),

    // 권한
    ADMIN_REQUIRED(HttpStatus.UNAUTHORIZED, "관리자만 볼 수 있어요. 관리자 계정으로 로그인해 주세요."),
    ROLE_REQUIRED(HttpStatus.FORBIDDEN, "이 페이지를 볼 권한이 없어요."),
    IP_TEMPORARILY_BLOCKED(HttpStatus.FORBIDDEN, "비정상적인 요청이 반복되어 잠시 접근이 막혔어요. 잠시 후 다시 시도해 주세요."),
    WEAK_ADMIN_PASSWORD(HttpStatus.BAD_REQUEST, "관리자 비밀번호를 입력해 주세요. 아이디와 같거나 아이디를 포함하면 안 돼요."),

    // 포인트 · 상점
    POINT_ITEM_UNKNOWN(HttpStatus.BAD_REQUEST, "상점에 없는 아이템이에요."),
    POINT_ITEM_OWNED(HttpStatus.CONFLICT, "이미 가지고 있는 아이템이에요."),
    POINT_NOT_ENOUGH(HttpStatus.BAD_REQUEST, "포인트가 부족해요. 출석하고 문제를 풀어 모아 보세요."),
    PROFILE_ITEM_LOCKED(HttpStatus.BAD_REQUEST, "포인트 상점에서 산 뒤에 쓸 수 있어요.");

    private final HttpStatus status;
    private final String message;

    CookieErrorCode(HttpStatus status, String message) {
        this.status = status;
        this.message = message;
    }

    public HttpStatus status() { return status; }
    public String message() { return message; }
    public String code() { return name(); }

    /** 상태 코드만 아는 오류(ResponseStatusException, Spring 내부 오류)를 공통 코드로 바꾼다. */
    public static CookieErrorCode from(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> INVALID_REQUEST;
            case 401 -> UNAUTHORIZED;
            case 403 -> FORBIDDEN;
            case 404 -> NOT_FOUND;
            case 405 -> METHOD_NOT_ALLOWED;
            case 409 -> CONFLICT;
            case 413 -> PAYLOAD_TOO_LARGE;
            case 422 -> UNPROCESSABLE;
            case 429 -> TOO_MANY_REQUESTS;
            case 502 -> BAD_GATEWAY;
            case 503 -> SERVICE_UNAVAILABLE;
            default -> status.is4xxClientError() ? INVALID_REQUEST : INTERNAL_ERROR;
        };
    }
}

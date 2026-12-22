import { account } from '../../sync';

const KEY = 'admin-key';

// 관리자 키는 이 기기에 기억해 둔다. 비공개 페이지 비밀번호만 넣으면 모니터링까지 바로 보이게 하려는 것이다.
// 공용 PC에서는 "이 기기에서 키 지우기"로 지운다
export const savedKey = () => { try { return localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || ''; } catch { return ''; } };
export const storeKey = (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* 저장소를 못 쓰면 이번 화면에서만 쓴다 */ } };
export const forgetKey = () => { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch { /* 무시 */ } };
// /admin은 ADMIN 권한 계정으로 로그인해서 연다(키 대신 로그인 토큰). 홈서버 스크립트처럼 키를 쓰는 길도 남겨 둔다
export const LOGIN = '__login__';
export const adminHeaders = (key: string): Record<string, string> => (key === LOGIN ? (account()?.token ? { Authorization: `Bearer ${account().token}` } : {}) : { 'X-Admin-Key': key });

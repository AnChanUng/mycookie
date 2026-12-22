import { useEffect, useState } from 'react';
import api from './api';
import { membershipHeaders } from './membership';
import { setMyProfile } from './profileStore';
import type { Account, Profile } from './types/account';

// 프로필 꾸미기에서 고치는 칸
export type ProfileEdit = Pick<Profile, 'avatar' | 'bio' | 'goal' | 'interests' | 'theme' | 'frame'>;

// 내 계정 화면이 쓰는 내 프로필(대표 아이콘, 소개, 테마, 테두리 등) 불러오기와 저장
export const EMPTY_PROFILE: Profile = { avatar: null, bio: null, goal: null, interests: [], theme: null, frame: null, owned: [] };
const normalize = (data?: Partial<Profile> | null): Profile => ({ ...EMPTY_PROFILE, ...data, interests: Array.isArray(data?.interests) ? data.interests : [], owned: Array.isArray(data?.owned) ? data.owned : [] });

export function useProfileData(user?: Account | null) {
  const signedIn = !!user;
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    api.get('/me/profile', { headers: membershipHeaders(), signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted && data) { setProfile(normalize(data)); setMyProfile(data); } })
      .catch(() => { /* 프로필을 못 불러와도 기본 모양은 보여 준다 */ })
      .finally(() => { if (!controller.signal.aborted) setLoaded(true); });
    return () => controller.abort();
  }, [signedIn, user?.token]);

  const save = async ({ avatar, bio, goal, interests, theme, frame }: ProfileEdit): Promise<void> => {
    const { data } = await api.put('/me/profile', { avatar, bio, goal, interests, theme, frame }, { headers: membershipHeaders(), timeout: 15000 });
    setProfile(normalize(data));
    setMyProfile(data);
  };
  return { profile, loaded, save };
}

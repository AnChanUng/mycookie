import assert from 'node:assert/strict';
import { mock } from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

// Shorts 줄: 서버가 인스타그램에서 읽은 릴스를 저장소 목록과 합치는 규칙과 최신순 정렬을 확인한다
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
try {
  const { embedHeightFrom, estimateEmbedHeight, mergeReels, onInstagram, publishedReels, reelEmbedUrl, sortReels, totalViews, viewLabel } = await server.ssrLoadModule('/src/data/interviewReels.ts');
  const list = [
    { id: 'a', no: 1, category: 'Spring', categoryNo: null, title: '첫 편', cover: '/a.webp', publishAt: '2026-12-03T18:00:00+09:00', url: 'https://www.instagram.com/reel/AAAAA1/' },
    { id: 'b', no: 2, category: 'DB', categoryNo: 1, title: '예약 편', cover: '/b.webp', publishAt: '2026-12-07T18:00:00+09:00', url: '' },
    { id: 'c', no: 3, category: 'OS', categoryNo: 1, title: '먼 예약 편', cover: '/c.webp', publishAt: '2026-12-20T18:00:00+09:00', url: '' },
  ];

  // 서버가 비어 있으면 저장소 목록 그대로
  assert.deepEqual(mergeReels([], list), list);

  const merged = mergeReels([
    // 이미 아는 편은 그대로
    { url: 'https://www.instagram.com/reel/AAAAA1/', publishedAt: '2026-12-03T09:00:00Z' },
    // 예약 편보다 7분 늦게 올라간 릴스는 그 예약 편 주소로 채운다
    { url: 'https://www.instagram.com/reel/BBBBB2/', publishedAt: '2026-12-07T09:07:00Z' },
    // 저장소에 없는 새 릴스는 재생기 카드로 더한다
    { url: 'https://www.instagram.com/reel/CCCCC3/', publishedAt: '2026-12-08T03:00:00Z' },
    // 모양이 다른 주소는 버린다
    { url: 'https://example.com/reel/x/', publishedAt: '2026-12-08T03:00:00Z' },
  ], list);
  assert.equal(merged.find(r => r.id === 'a').url, 'https://www.instagram.com/reel/AAAAA1/');
  assert.equal(merged.find(r => r.id === 'b').url, 'https://www.instagram.com/reel/BBBBB2/');
  assert.equal(merged.find(r => r.id === 'b').title, '예약 편');
  assert.equal(merged.find(r => r.id === 'c').url, '');
  const extra = merged.find(r => r.id === 'ig-CCCCC3');
  assert.ok(extra);
  assert.equal(reelEmbedUrl(extra), 'https://www.instagram.com/reel/CCCCC3/embed/');
  assert.equal(merged.length, 4);
  assert.equal(list[1].url, '', '저장소 목록은 바꾸지 않는다');

  // 최신 편이 맨 앞(맨 왼쪽)
  const shown = publishedReels(Date.parse('2026-12-08T12:00:00Z'), merged).map(r => r.id);
  assert.deepEqual(shown, ['ig-CCCCC3', 'b', 'a']);
  // 서버가 답했으면 주소를 아직 못 받은 편(c)은 공개 시각이 지나도 숨긴다
  const waiting = publishedReels(Date.parse('2026-12-21T12:00:00Z'), merged, { needUrl: true }).map(r => r.id);
  assert.ok(!waiting.includes('c'));
  assert.ok(publishedReels(Date.parse('2026-12-21T12:00:00Z'), merged).some(r => r.id === 'c'), '서버가 꺼져 있으면 썸네일 카드로 보인다');
  // 저장소에 주소를 적어 둔 편(a)이 서버 목록에서 빠지면 인스타그램에서 지운 편이라 재생기로 띄우지 않는다
  const afterDelete = mergeReels([
    { url: 'https://www.instagram.com/reel/BBBBB2/', publishedAt: '2026-12-07T09:07:00Z' },
  ], list);
  assert.equal(afterDelete.find(r => r.id === 'a').url, '');
  assert.ok(!publishedReels(Date.parse('2026-12-08T12:00:00Z'), afterDelete, { needUrl: true }).some(r => r.id === 'a'));
  assert.equal(list[0].url, 'https://www.instagram.com/reel/AAAAA1/', '저장소 목록은 바꾸지 않는다');
  // 서버가 최신 30편을 꽉 채워 주면, 그보다 오래된 편은 목록에 없어도 지운 것으로 보지 않는다
  const full = Array.from({ length: 30 }, (_, i) => ({
    url: `https://www.instagram.com/reel/NEWER${String(i).padStart(2, '0')}/`,
    publishedAt: new Date(Date.parse('2026-12-10T09:00:00Z') + i * 86400_000).toISOString(),
  }));
  assert.equal(mergeReels(full, list).find(r => r.id === 'a').url, 'https://www.instagram.com/reel/AAAAA1/');

  // 화면에는 서버가 지금 돌려준 편만 남긴다: 인스타그램에서 보관(숨김)하거나 지운 편(a)은 저장소에 주소가 있어도 뺀다
  const hiddenItems = [{ url: 'https://www.instagram.com/reel/BBBBB2/', publishedAt: '2026-12-07T09:07:00Z' }];
  assert.deepEqual(onInstagram(publishedReels(Date.parse('2026-12-08T12:00:00Z'), list, { needUrl: true }), hiddenItems).map(r => r.id), []);
  assert.deepEqual(onInstagram(publishedReels(Date.parse('2026-12-08T12:00:00Z'), mergeReels(hiddenItems, list), { needUrl: true }), hiddenItems).map(r => r.id), ['b']);
  // 서버가 30편을 꽉 채워 주어 합칠 때 주소가 남은 오래된 편도 화면에서는 뺀다
  assert.ok(!onInstagram(mergeReels(full, list), full).some(r => r.id === 'a'));
  assert.deepEqual(onInstagram(list, []), []);

  // 서버가 준 조회수는 같은 주소의 편에 붙고, 숫자가 아니면 붙지 않는다
  const counted = mergeReels([
    { url: 'https://www.instagram.com/reel/AAAAA1/', publishedAt: '2026-12-03T09:00:00Z', views: 12345 },
    { url: 'https://www.instagram.com/reel/BBBBB2/', publishedAt: '2026-12-07T09:07:00Z', views: null },
  ], list);
  assert.equal(counted.find(r => r.id === 'a').views, 12345);
  assert.equal(counted.find(r => r.id === 'b').views, undefined);
  assert.equal(list[0].views, undefined, '저장소 목록은 바꾸지 않는다');

  // 모아 보기(/shorts) 정렬: 조회수순은 많은 편부터, 조회수를 모르는 편은 뒤로(같으면 최신순). 원래 목록은 바꾸지 않는다
  const shelf = [
    { ...list[0], views: 120 }, { ...list[1], url: 'https://www.instagram.com/reel/BBBBB2/', views: 4100 }, { ...list[2], url: 'https://www.instagram.com/reel/CCCCC3/' },
    { ...list[2], id: 'd', category: null, publishAt: '2026-12-21T18:00:00+09:00', url: 'https://www.instagram.com/reel/DDDDD4/' },
  ];
  assert.deepEqual(sortReels(shelf, 'views').map(r => r.id), ['b', 'a', 'd', 'c']);
  assert.deepEqual(sortReels(shelf, 'new').map(r => r.id), ['d', 'c', 'b', 'a']);
  assert.deepEqual(sortReels(shelf, 'old').map(r => r.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(sortReels(shelf).map(r => r.id), ['d', 'c', 'b', 'a']);
  assert.deepEqual(shelf.map(r => r.id), ['a', 'b', 'c', 'd']);
  assert.equal(totalViews(shelf), 4220);

  // 조회수 표시: 천, 만, 억 단위는 소수 한 자리까지 내림
  assert.equal(viewLabel(812), '조회수 812회');
  assert.equal(viewLabel(1299), '조회수 1.2천회');
  assert.equal(viewLabel(12345), '조회수 1.2만회');
  assert.equal(viewLabel(0), null);
  assert.equal(viewLabel(undefined), null);
  assert.equal(viewLabel(-1), null);

  // 재생기 높이 알림: 문자열이든 객체든 MEASURE만 읽고, 이상한 값은 버린다
  assert.equal(embedHeightFrom(JSON.stringify({ type: 'MEASURE', details: { height: 712.4 } })), 713);
  assert.equal(embedHeightFrom({ type: 'MEASURE', details: { height: 640 } }), 640);
  assert.equal(embedHeightFrom({ type: 'MOUNTED' }), null);
  assert.equal(embedHeightFrom('not json'), null);
  assert.equal(embedHeightFrom({ type: 'MEASURE', details: { height: 50 } }), null);
  assert.equal(embedHeightFrom({ type: 'MEASURE', details: { height: 99999 } }), null);
  // 알림 전 어림 높이는 카드가 넓을수록 커진다
  assert.ok(estimateEmbedHeight(326) >= 600);
  assert.ok(estimateEmbedHeight(414) > estimateEmbedHeight(326));
  const { default: api } = await server.ssrLoadModule('/src/api.ts');
  const { default: HomeReels } = await server.ssrLoadModule('/src/components/HomeReels.tsx');
  const { default: ShortsPage } = await server.ssrLoadModule('/src/pages/ShortsPage.tsx');
  let requests = 0;
  let items = null;
  api.defaults.adapter = async config => {
    assert.equal(config.url, '/reels');
    requests += 1;
    if (items === null) throw new Error('일시적으로 목록 요청 실패');
    return { data: { items }, status: 200, statusText: 'OK', headers: {}, config };
  };

  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.window = new EventTarget();
  // 예약 목록이 끝난 뒤에도 홈과 모아 보기에서 목록을 다시 읽어야 한다.
  mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date('2027-01-22T09:00:00Z') });
  const refresh = () => act(async () => { mock.timers.tick(5 * 60_000); });
  const reel = (code, publishedAt) => ({ url: `https://www.instagram.com/reel/${code}/`, publishedAt });
  let screen;
  const embedUrls = () => screen.root.findAllByType('iframe').map(frame => frame.props.src);
  try {
    await act(async () => {
      screen = TestRenderer.create(React.createElement(MemoryRouter, null,
        React.createElement(HomeReels), React.createElement(ShortsPage)));
    });
    assert.equal(requests, 1, '동시에 연 화면은 요청을 공유한다');
    assert.ok(JSON.stringify(screen.toJSON()).includes('지금은 Shorts를 불러오지 못했어요'));

    items = [reel('POST_ONE', '2027-01-21T09:00:00Z')];
    await refresh();
    const first = reelEmbedUrl(items[0]);
    assert.deepEqual(embedUrls(), [first, first], '첫 요청에 실패해도 두 화면에서 복구한다');

    items = null;
    await refresh();
    assert.deepEqual(embedUrls(), [first, first], '갱신에 실패하면 마지막 목록을 유지한다');

    items = [reel('POST_TWO', '2027-01-22T09:00:05Z')];
    await refresh();
    const next = reelEmbedUrl(items[0]);
    assert.deepEqual(embedUrls(), [next, next], '예약 목록에 없는 최신 게시물을 반영하고 빠진 게시물은 숨긴다');

    items = [];
    await refresh();
    assert.deepEqual(embedUrls(), [], '성공한 빈 목록을 반영한다');
    assert.ok(JSON.stringify(screen.toJSON()).includes('아직 올라온 Shorts가 없어요.'));

    await act(async () => screen.unmount());
    screen = null;
    const before = requests;
    await refresh();
    assert.equal(requests, before, '화면을 닫으면 갱신도 멈춘다');
  } finally {
    if (screen) await act(async () => screen.unmount());
    mock.timers.reset();
    delete globalThis.window;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
  console.log('Reels merge and refresh passed');
} finally {
  await server.close();
}

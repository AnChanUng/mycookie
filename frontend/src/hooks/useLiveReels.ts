import { useEffect, useMemo, useState } from 'react';
import { mergeReels, onInstagram, publishedReels } from '../data/interviewReels';
import { fetchLive } from '../reelsApi';
import type { LiveReel } from '../reelsApi';

const REFRESH_MS = 5 * 60_000;

export default function useLiveReels() {
  const [{ items, failed }, setLive] = useState<{ items: LiveReel[] | null; failed: boolean }>({
    items: null,
    failed: false,
  });

  useEffect(() => {
    let active = true;
    async function refresh() {
      const fresh = await fetchLive();
      if (!active) return;
      if (fresh !== null) setLive({ items: fresh, failed: false });
      else setLive(previous => previous.items === null && !previous.failed ? { items: null, failed: true } : previous);
    }

    void refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const reels = useMemo(() => (
    items === null ? [] : onInstagram(publishedReels(undefined, mergeReels(items), { needUrl: true }), items)
  ), [items]);
  return { reels, loading: items === null && !failed, failed };
}

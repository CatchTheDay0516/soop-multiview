chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'FETCH_SOOP_FAVORITES') return false;

  Promise.allSettled([fetchSoopFavorites(), fetchChzzkFollowings()])
    .then(([soopRes, chzzkRes]) => {
      const items = [
        ...(soopRes.status === 'fulfilled' ? soopRes.value : []),
        ...(chzzkRes.status === 'fulfilled' ? chzzkRes.value : []),
      ];
      sendResponse({ ok: true, items });
    })
    .catch(() => sendResponse({ ok: false, items: [] }));

  return true;
});

async function fetchSoopFavorites() {
  const endpoints = [
    'https://myapi.sooplive.com/api/favorite?page=1&per_page=100',
    'https://myapi.sooplive.co.kr/api/favorite?page=1&per_page=100',
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) continue;
      const json = await res.json();
      const list = json?.data || json?.favorite || [];
      if (!Array.isArray(list)) continue;

      return list
        .map((item) => {
          const isLive = Boolean(item.is_live || item.broad_no || item.broad_info?.broad_no);
          const viewers = Number(
            item.broad_info?.total_view_cnt ||
              item.total_view_cnt ||
              item.view_cnt ||
              0
          );
          return {
            platform: 'soop',
            id: String(item.user_id || item.bj_id || '').toLowerCase(),
            name: item.user_nick || item.bj_nick || item.user_id || '',
            isLive,
            viewers: isLive ? viewers : 0,
            category: item.broad_info?.cate_name || '',
          };
        })
        .filter((x) => x.id);
    } catch {
      // Try next endpoint
    }
  }
  return [];
}

async function fetchChzzkFollowings() {
  const resultMap = new Map();

  // 1. Live followings (includes concurrent viewer count)
  try {
    const liveRes = await fetch(
      'https://api.chzzk.naver.com/service/v1/channels/followings/live',
      { credentials: 'include' }
    );
    if (liveRes.ok) {
      const json = await liveRes.json();
      const liveList = json?.content?.followingList || [];
      liveList.forEach((item) => {
        const ch = item.channel || {};
        const live = item.liveInfo || {};
        const id = String(ch.channelId || '').toLowerCase();
        if (!id) return;
        resultMap.set(id, {
          platform: 'chzzk',
          id,
          name: ch.channelName || id,
          isLive: true,
          viewers: Number(live.concurrentUserCount || 0),
          category: live.liveCategoryValue || '',
        });
      });
    }
  } catch {
    // Ignore if not logged in to CHZZK
  }

  // 2. All followings (includes offline channels)
  try {
    const allRes = await fetch(
      'https://api.chzzk.naver.com/service/v1/channels/followings?size=100&page=0&sortType=FOLLOW',
      { credentials: 'include' }
    );
    if (allRes.ok) {
      const json = await allRes.json();
      const list = json?.content?.followingList || [];
      list.forEach((item) => {
        const ch = item.channel || {};
        const id = String(ch.channelId || '').toLowerCase();
        if (!id || resultMap.has(id)) return;
        resultMap.set(id, {
          platform: 'chzzk',
          id,
          name: ch.channelName || id,
          isLive: Boolean(item.streamer?.openLive),
          viewers: 0,
          category: '',
        });
      });
    }
  } catch {
    // Ignore if not logged in to CHZZK
  }

  return Array.from(resultMap.values());
}

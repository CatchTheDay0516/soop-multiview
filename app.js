(() => {
  'use strict';

  const STORAGE_KEYS = {
    favorites: 'soop_mv_favorites_v2',
    presets: 'soop_mv_presets_v2',
    volumes: 'soop_mv_volumes_v2',
    active: 'soop_mv_active_v2',
    layout: 'soop_mv_layout_v2',
    sidebarCollapsed: 'soop_mv_sidebar_collapsed_v1',
    offlineCollapsed: 'soop_mv_offline_collapsed_v1',
  };

  const DEFAULT_FAVORITES = [
    { platform: 'soop', id: 'devil0108', name: '감스트', tag: '축구 · 종합', isLive: false, viewers: 0 },
    { platform: 'soop', id: 'lshooooo', name: '이상호', tag: '롤 · 종합', isLive: false, viewers: 0 },
    { platform: 'soop', id: 'kkmk1212', name: '김민교', tag: '롤 · 종합', isLive: false, viewers: 0 },
    { platform: 'chzzk', id: '75cbf189b3bb8f9f687d1aca0daca238', name: '한동숙', tag: '종합게임', isLive: false, viewers: 0 },
  ];

  const AVATAR_PALETTE = [
    '#2563EB',
    '#0D9488',
    '#D97706',
    '#DC2626',
    '#4F46E5',
    '#059669',
    '#0284C7',
    '#B45309',
  ];

  const state = {
    favorites: loadJSON(STORAGE_KEYS.favorites, DEFAULT_FAVORITES),
    presets: loadJSON(STORAGE_KEYS.presets, []),
    savedVolumes: loadJSON(STORAGE_KEYS.volumes, {}),
    streams: [], // { uid, key, platform, id, name, volume, muted, paused, ready }
    layout: localStorage.getItem(STORAGE_KEYS.layout) || 'auto',
    platformFilter: 'all',
    focusedUid: null,
    soloUid: null,
    preSoloMuteMap: null,
    sidebarCollapsed: localStorage.getItem(STORAGE_KEYS.sidebarCollapsed) === '1',
    offlineCollapsed: localStorage.getItem(STORAGE_KEYS.offlineCollapsed) === '1',
    cinemaMode: false,
    searchQuery: '',
    extensionConnected: false,
    shownWebVolumeHint: false,
    dragSourceUid: null,
    nextUid: 1,
    syncTimer: null,
  };

  // DOM References
  const $ = (id) => document.getElementById(id);
  const appShell = $('appShell');
  const toggleSidebarBtn = $('toggleSidebarBtn');
  const favSearchInput = $('favSearchInput');
  const openAddFavBtn = $('openAddFavBtn');
  const emptyAddFavBtn = $('emptyAddFavBtn');
  const openGuideBtn = $('openGuideBtn');
  const syncFavBtn = $('syncFavBtn');
  const favCount = $('favCount');
  const favList = $('favList');
  const presetChips = $('presetChips');
  const savePresetBtn = $('savePresetBtn');
  const extStatusBtn = $('extStatusBtn');
  const extDot = $('extDot');
  const extStatusText = $('extStatusText');
  const filterTabs = Array.from(document.querySelectorAll('.filter-tab'));

  const addStreamForm = $('addStreamForm');
  const streamInput = $('streamInput');
  const cinemaModeBtn = $('cinemaModeBtn');
  const exitCinemaBtn = $('exitCinemaBtn');
  const muteAllBtn = $('muteAllBtn');
  const clearAllBtn = $('clearAllBtn');
  const layoutBtns = Array.from(document.querySelectorAll('.layout-btn'));

  const emptyStage = $('emptyStage');
  const streamGrid = $('streamGrid');
  const mixerConsole = $('mixerConsole');
  const mixerModeSub = $('mixerModeSub');
  const mixerChannels = $('mixerChannels');

  const favModal = $('favModal');
  const favForm = $('favForm');
  const favIdInput = $('favIdInput');
  const favNickInput = $('favNickInput');
  const favTagInput = $('favTagInput');
  const guideModal = $('guideModal');
  const toastEl = $('toast');

  let toastTimer = null;

  // Helpers
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hashColor(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    }
    return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
  }

  function formatViewers(count) {
    const n = Number(count) || 0;
    if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}만명`;
    if (n > 0) return `${n.toLocaleString('ko-KR')}명`;
    return 'LIVE';
  }

  function makeKey(platform, id) {
    return `${platform}:${id}`;
  }

  function parseTarget(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return null;

    // Explicit prefix (soop:id or chzzk:id)
    const pref = trimmed.match(/^(soop|chzzk):([a-zA-Z0-9_]+)$/i);
    if (pref) {
      return { platform: pref[1].toLowerCase(), id: pref[2].toLowerCase() };
    }

    // CHZZK URL
    const chzzkUrl = trimmed.match(/chzzk\.naver\.com\/(?:live\/)?([0-9a-f]{32})/i);
    if (chzzkUrl) {
      return { platform: 'chzzk', id: chzzkUrl[1].toLowerCase() };
    }

    // Plain 32-char hex -> CHZZK channel ID
    if (/^[0-9a-f]{32}$/i.test(trimmed)) {
      return { platform: 'chzzk', id: trimmed.toLowerCase() };
    }

    // SOOP URL
    const soopUrl = trimmed.match(
      /(?:sooplive\.(?:com|co\.kr)|afreecatv\.com)\/(?:station\/)?([a-zA-Z0-9_]{2,20})(?:[/?#]|$)/i
    );
    if (soopUrl) {
      const candidate = soopUrl[1].toLowerCase();
      if (!['player', 'live', 'vod', 'catch', 'station'].includes(candidate)) {
        return { platform: 'soop', id: candidate };
      }
    }

    // Plain SOOP streamer ID
    if (/^[a-zA-Z0-9_]{2,20}$/.test(trimmed)) {
      return { platform: 'soop', id: trimmed.toLowerCase() };
    }

    return null;
  }

  function parseMultipleTargets(raw) {
    return raw
      .split(/[\s,]+/)
      .map(parseTarget)
      .filter(Boolean);
  }

  function findFavorite(platform, id) {
    return state.favorites.find((f) => f.platform === platform && f.id === id);
  }

  function isFavorite(platform, id) {
    return Boolean(findFavorite(platform, id));
  }

  function isWatching(platform, id) {
    return state.streams.some((s) => s.platform === platform && s.id === id);
  }

  function getDisplayName(platform, id) {
    const fav = findFavorite(platform, id);
    return fav?.name || (platform === 'chzzk' ? `${id.slice(0, 8)}…` : id);
  }

  function getPlayerOrigin(platform) {
    return platform === 'chzzk' ? 'https://chzzk.naver.com' : 'https://play.sooplive.com';
  }

  function getEmbedUrl(stream) {
    if (stream.platform === 'chzzk') {
      return `https://chzzk.naver.com/live/${encodeURIComponent(stream.id)}`;
    }
    return `https://play.sooplive.com/${encodeURIComponent(stream.id)}/direct?fromApi=1`;
  }

  // Extension Bridge Detection & Auto-Sync
  function detectExtension() {
    if (document.documentElement.dataset.soopMvExt === '1') {
      setExtensionConnected(true);
    }
    window.postMessage({ soopMv: 'ping' }, '*');
  }

  function setExtensionConnected(connected) {
    const changed = state.extensionConnected !== connected;
    state.extensionConnected = connected;
    extDot.classList.toggle('connected', connected);
    extStatusText.textContent = connected
      ? '확장 연결됨 · SOOP·치지직 활성'
      : '확장 연결 안내';
    mixerModeSub.textContent = connected
      ? '독립 볼륨 (0–100%) · 1~4 솔로'
      : '숫자키 1~4 솔로';

    if (connected && changed) {
      // Upgrade any gated CHZZK tiles to live iframes
      state.streams.forEach((s) => {
        if (s.platform === 'chzzk') {
          const viewport = document.querySelector(`#tile-${s.uid} .tile-viewport`);
          if (viewport && viewport.querySelector('.chzzk-gate')) {
            mountViewportContent(viewport, s);
          }
        }
        sendAudioToIframe(s);
      });
      requestExtensionFavorites(true);
      startAutoRefresh();
    }
  }

  function requestExtensionFavorites(silent = false) {
    if (!state.extensionConnected) {
      if (!silent) openModal(guideModal);
      return;
    }
    window.postMessage({ soopMv: 'fetchFavorites' }, '*');
    if (!silent) showToast('SOOP · 치지직 즐겨찾기와 LIVE 상태를 동기화하는 중...');
  }

  function startAutoRefresh() {
    clearInterval(state.syncTimer);
    state.syncTimer = setInterval(() => {
      if (state.extensionConnected && !document.hidden) {
        requestExtensionFavorites(true);
      }
    }, 60000);
  }

  function sendAudioToIframe(stream) {
    const iframe = document.getElementById(`frame-${stream.uid}`);
    if (!iframe || !iframe.contentWindow || !state.extensionConnected) return;
    const effectiveVolume = stream.muted ? 0 : stream.volume;
    iframe.contentWindow.postMessage(
      {
        soopMv: 'setAudio',
        volume: effectiveVolume / 100,
        muted: stream.muted || effectiveVolume === 0,
      },
      getPlayerOrigin(stream.platform)
    );
  }

  function reloadSoopWithMuteState(stream) {
    if (stream.platform !== 'soop') return;
    const iframe = document.getElementById(`frame-${stream.uid}`);
    if (!iframe) return;
    stream.ready = false;
    stream.loaded = false;
    iframe.src = 'about:blank';
    setTimeout(() => {
      const current = document.getElementById(`frame-${stream.uid}`);
      if (current) {
        current.src = `https://play.sooplive.com/${encodeURIComponent(stream.id)}/direct?fromApi=1&r=${Date.now()}`;
      }
    }, 200);
  }

  function destroyTileCleanly(tile) {
    if (!tile) return;
    const iframe = tile.querySelector('iframe');
    if (iframe && iframe.src && iframe.src !== 'about:blank') {
      try {
        iframe.contentWindow?.postMessage({ cmd: 'Ppause' }, 'https://play.sooplive.com');
      } catch {
        // Ignore cross-origin errors
      }
      tile.hidden = true;
      tile.style.display = 'none';
      tile.id = '';
      iframe.id = '';
      iframe.src = 'about:blank';
      setTimeout(() => tile.remove(), 220);
    } else {
      tile.remove();
    }
  }

  function reloadStreamTile(uid) {
    const stream = state.streams.find((s) => s.uid === uid);
    if (!stream) return;
    const iframe = document.getElementById(`frame-${uid}`);
    if (!iframe) return;

    stream.ready = false;
    stream.loaded = false;
    if (stream.platform === 'soop') {
      try {
        iframe.contentWindow?.postMessage({ cmd: 'Ppause' }, 'https://play.sooplive.com');
      } catch {
        // Ignore
      }
    }
    iframe.src = 'about:blank';
    setTimeout(() => {
      const current = document.getElementById(`frame-${uid}`);
      if (!current) return;
      const base = getEmbedUrl(stream);
      current.src = stream.platform === 'soop' ? `${base}&r=${Date.now()}` : base;
    }, 260);
    showToast(`${stream.name} 방송을 다시 불러옵니다.`);
  }

  // Stream Management
  function addStream(targetInput, options = {}) {
    const parsed = typeof targetInput === 'string' ? parseTarget(targetInput) : targetInput;
    if (!parsed) return false;

    const { platform, id } = parsed;
    const key = makeKey(platform, id);

    const existing = state.streams.find((s) => s.key === key);
    if (existing) {
      if (!options.silent) showToast(`${existing.name} 방송은 이미 열려 있습니다.`);
      return false;
    }

    if (state.streams.length >= 9) {
      showToast('최대 9개 방송까지 동시에 볼 수 있습니다.');
      return false;
    }

    const savedVol = typeof state.savedVolumes[key] === 'number' ? state.savedVolumes[key] : 80;
    // 2nd+ stream is muted by default to prevent audio overlap
    const shouldMuteByDefault = options.muted ?? state.streams.length > 0;

    const stream = {
      uid: state.nextUid++,
      key,
      platform,
      id,
      name: getDisplayName(platform, id),
      volume: savedVol,
      muted: shouldMuteByDefault,
      paused: false,
      ready: false,
      loaded: false,
    };

    state.streams.push(stream);
    if (state.focusedUid === null) {
      state.focusedUid = stream.uid;
    }

    mountStreamTile(stream, options.mountDelayMs || 0);
    if (!options.skipPersist) persistActiveStreams();
    updateStageVisibility();
    applyGridLayout();
    updateSlotNumbers();
    renderFavorites();
    renderMixer();
    updateMuteAllButton();

    if (!options.silent) {
      showToast(`${stream.name} 방송을 추가했습니다.`);
    }
    return true;
  }

  function removeStream(uid) {
    const idx = state.streams.findIndex((s) => s.uid === uid);
    if (idx === -1) return;

    const [removed] = state.streams.splice(idx, 1);
    destroyTileCleanly(document.getElementById(`tile-${uid}`));

    if (state.focusedUid === uid) {
      state.focusedUid = state.streams[0]?.uid ?? null;
    }
    if (state.soloUid === uid) {
      state.soloUid = null;
      state.preSoloMuteMap = null;
    }

    persistActiveStreams();
    updateStageVisibility();
    applyGridLayout();
    updateSlotNumbers();
    renderFavorites();
    renderMixer();
    updateMuteAllButton();
    showToast(`${removed.name} 방송을 닫았습니다.`);
  }

  function toggleStream(platform, id) {
    const existing = state.streams.find((s) => s.platform === platform && s.id === id);
    if (existing) {
      removeStream(existing.uid);
    } else {
      addStream({ platform, id });
    }
  }

  function clearAllStreams() {
    if (!state.streams.length) return;
    const existingTiles = Array.from(streamGrid.querySelectorAll('.stream-tile'));
    state.streams = [];
    state.focusedUid = null;
    state.soloUid = null;
    state.preSoloMuteMap = null;
    existingTiles.forEach(destroyTileCleanly);
    persistActiveStreams();
    updateStageVisibility();
    renderFavorites();
    renderMixer();
    updateMuteAllButton();
    showToast('열린 방송을 모두 닫았습니다.');
  }

  function persistActiveStreams() {
    saveJSON(
      STORAGE_KEYS.active,
      state.streams.map((s) => s.key)
    );
  }

  function createStreamIframeHtml(stream, url) {
    return `
      <iframe
        class="tile-iframe"
        id="frame-${stream.uid}"
        name="${escapeHtml(stream.id)}"
        src="${url}"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture; local-network *; loopback-network *; local-network-access *"
        allowfullscreen
        referrerpolicy="origin"
        title="${escapeHtml(stream.name)} 라이브 방송"
      ></iframe>
    `;
  }

  function mountViewportContent(viewport, stream, mountDelayMs = 0) {
    if (stream.platform === 'chzzk' && !state.extensionConnected) {
      viewport.innerHTML = `
        <div class="chzzk-gate">
          <span class="platform-badge chzzk">치지직</span>
          <h3>치지직 재생은 Chrome 확장 연결이 필요합니다</h3>
          <p>네이버 보안 정책(CSP) 때문에 확장 프로그램을 한 번만 연결하면 치지직 영상(채팅 제거)과 방송별 독립 볼륨이 바로 동작합니다.</p>
          <div class="chzzk-gate-actions">
            <a href="soop-multiview-extension.zip" download="soop-multiview-extension.zip" class="primary-btn">확장 다운로드 (.zip)</a>
            <button type="button" class="secondary-btn" data-open-guide="1">설치 안내</button>
          </div>
        </div>
      `;
      return;
    }

    const insertIframe = () => {
      // Ensure stream tile wasn't removed while waiting for staggered mount
      if (!state.streams.some((s) => s.uid === stream.uid) || !viewport.isConnected) return;
      viewport.innerHTML = createStreamIframeHtml(stream, getEmbedUrl(stream));
      const iframe = viewport.querySelector('iframe');
      if (iframe && stream.platform === 'chzzk') {
        iframe.addEventListener('load', () => {
          setTimeout(() => sendAudioToIframe(stream), 800);
          setTimeout(() => sendAudioToIframe(stream), 2000);
        });
      }
    };

    if (stream.platform === 'soop' && mountDelayMs > 0) {
      viewport.innerHTML = '';
      setTimeout(insertIframe, mountDelayMs);
    } else {
      insertIframe();
    }
  }

  function mountStreamTile(stream, mountDelayMs = 0) {
    const tile = document.createElement('article');
    tile.className = 'stream-tile';
    tile.id = `tile-${stream.uid}`;
    tile.dataset.uid = String(stream.uid);

    const badgeLabel = stream.platform === 'chzzk' ? '치지직' : 'SOOP';

    tile.innerHTML = `
      <div class="tile-bar" draggable="true" data-drag-uid="${stream.uid}" title="드래그해 자리 교체">
        <div class="tile-identity">
          <span class="tile-slot-num" id="slot-${stream.uid}">1</span>
          <span class="platform-badge ${stream.platform}">${badgeLabel}</span>
          <span class="tile-name" id="tile-name-${stream.uid}"></span>
        </div>
        <div class="tile-actions">
          <button type="button" class="tile-btn" data-action="reload" data-uid="${stream.uid}" title="이 방송 다시 불러오기" aria-label="다시 불러오기">↻</button>
          <button type="button" class="tile-btn" data-action="fav" data-uid="${stream.uid}" title="즐겨찾기 등록/해제">☆</button>
          <button type="button" class="tile-btn close-btn" data-action="close" data-uid="${stream.uid}" title="방송 닫기" aria-label="방송 닫기">✕</button>
        </div>
      </div>
      <div class="tile-viewport"></div>
    `;

    const viewport = tile.querySelector('.tile-viewport');
    mountViewportContent(viewport, stream, mountDelayMs);
    streamGrid.appendChild(tile);
    syncTileState(stream);
  }

  function updateSlotNumbers() {
    state.streams.forEach((s, index) => {
      const tile = document.getElementById(`tile-${s.uid}`);
      if (tile) tile.style.order = String(index);
      const el = document.getElementById(`slot-${s.uid}`);
      if (el) el.textContent = String(index + 1);
    });
  }

  function syncTileState(stream) {
    const tile = document.getElementById(`tile-${stream.uid}`);
    if (!tile) return;

    tile.classList.toggle('audio-active', !stream.muted && stream.volume > 0);
    tile.classList.toggle('is-focused', state.layout === 'focus' && state.focusedUid === stream.uid);

    const nameEl = tile.querySelector(`#tile-name-${stream.uid}`);
    if (nameEl) nameEl.textContent = stream.name;

    const favBtn = tile.querySelector('[data-action="fav"]');
    if (favBtn) {
      const faved = isFavorite(stream.platform, stream.id);
      favBtn.textContent = faved ? '★' : '☆';
      favBtn.classList.toggle('active', faved);
    }
  }

  // Drag-and-Drop Swap (Uses CSS order so live iframes never reload or leak sessions)
  function swapStreams(uidA, uidB) {
    if (uidA === uidB) return;
    const idxA = state.streams.findIndex((s) => s.uid === uidA);
    const idxB = state.streams.findIndex((s) => s.uid === uidB);
    if (idxA === -1 || idxB === -1) return;

    [state.streams[idxA], state.streams[idxB]] = [state.streams[idxB], state.streams[idxA]];

    persistActiveStreams();
    updateSlotNumbers();
    renderMixer();
    showToast('방송 위치를 바꿨습니다.');
  }

  // Audio Controls
  function toggleMute(uid) {
    const stream = state.streams.find((s) => s.uid === uid);
    if (!stream) return;

    stream.muted = !stream.muted;
    if (!stream.muted && stream.volume === 0) {
      stream.volume = 50;
      state.savedVolumes[stream.key] = 50;
      saveJSON(STORAGE_KEYS.volumes, state.savedVolumes);
    }

    if (state.soloUid === uid && stream.muted) {
      state.soloUid = null;
      state.preSoloMuteMap = null;
    }

    if (state.extensionConnected) {
      sendAudioToIframe(stream);
    } else {
      reloadSoopWithMuteState(stream);
    }

    syncTileState(stream);
    renderMixer();
    updateMuteAllButton();
  }

  function setVolume(uid, newVolume) {
    const stream = state.streams.find((s) => s.uid === uid);
    if (!stream) return;

    const vol = Math.max(0, Math.min(100, Number(newVolume)));
    const wasMuted = stream.muted;
    stream.volume = vol;
    stream.muted = vol === 0;
    state.savedVolumes[stream.key] = vol;
    saveJSON(STORAGE_KEYS.volumes, state.savedVolumes);

    if (state.extensionConnected) {
      sendAudioToIframe(stream);
    } else {
      if (wasMuted !== stream.muted) {
        reloadSoopWithMuteState(stream);
      } else if (!state.shownWebVolumeHint) {
        state.shownWebVolumeHint = true;
        showToast('0~100% 정밀 볼륨은 Chrome 확장 연결 시 실시간 반영됩니다.');
      }
    }

    syncTileState(stream);

    // Sync bottom mixer slider without full re-render
    const mixerSlider = document.getElementById(`mixer-slider-${uid}`);
    if (mixerSlider) mixerSlider.value = String(stream.muted ? 0 : stream.volume);
    const mixerVol = document.getElementById(`mixer-vol-${uid}`);
    if (mixerVol) mixerVol.textContent = stream.muted ? '음소거' : `${stream.volume}%`;
    const chEl = document.getElementById(`mixer-ch-${uid}`);
    if (chEl) {
      chEl.classList.toggle('muted', stream.muted);
      const muteBtn = chEl.querySelector('[data-mixer-action="mute"]');
      if (muteBtn) {
        muteBtn.textContent = stream.muted ? '음소거' : '소리';
        muteBtn.classList.toggle('muted', stream.muted);
      }
    }
    updateMuteAllButton();
  }

  function toggleSolo(uid) {
    const target = state.streams.find((s) => s.uid === uid);
    if (!target) return;

    if (state.soloUid === uid) {
      state.soloUid = null;
      state.streams.forEach((s) => {
        const prevMuted = state.preSoloMuteMap ? !!state.preSoloMuteMap[s.uid] : false;
        const changed = s.muted !== prevMuted;
        s.muted = prevMuted;
        if (state.extensionConnected) sendAudioToIframe(s);
        else if (changed) reloadSoopWithMuteState(s);
        syncTileState(s);
      });
      state.preSoloMuteMap = null;
      showToast('솔로 모드를 해제했습니다.');
    } else {
      if (!state.preSoloMuteMap) {
        state.preSoloMuteMap = {};
        state.streams.forEach((s) => {
          state.preSoloMuteMap[s.uid] = s.muted;
        });
      }
      state.soloUid = uid;
      state.streams.forEach((s) => {
        const nextMuted = s.uid !== uid;
        const changed = s.muted !== nextMuted;
        s.muted = nextMuted;
        if (!nextMuted && s.volume === 0) s.volume = 80;
        if (state.extensionConnected) sendAudioToIframe(s);
        else if (changed) reloadSoopWithMuteState(s);
        syncTileState(s);
      });
      showToast(`${target.name} 방송 소리만 듣는 중`);
    }

    renderMixer();
    updateMuteAllButton();
  }

  function toggleMuteAll() {
    if (!state.streams.length) return;
    const allMuted = state.streams.every((s) => s.muted);
    state.soloUid = null;
    state.preSoloMuteMap = null;

    state.streams.forEach((s) => {
      const nextMuted = !allMuted;
      const changed = s.muted !== nextMuted;
      s.muted = nextMuted;
      if (state.extensionConnected) sendAudioToIframe(s);
      else if (changed) reloadSoopWithMuteState(s);
      syncTileState(s);
    });

    renderMixer();
    updateMuteAllButton();
    showToast(allMuted ? '모든 방송 음소거를 해제했습니다.' : '모든 방송을 음소거했습니다.');
  }

  function updateMuteAllButton() {
    const allMuted = state.streams.length > 0 && state.streams.every((s) => s.muted);
    muteAllBtn.textContent = allMuted ? '전체 소리 켜기' : '전체 음소거';
    muteAllBtn.classList.toggle('active', allMuted);
  }

  // Layout & Cinema Mode
  function setLayout(mode) {
    const normalized = mode === '2' ? '2h' : mode;
    state.layout = normalized;
    localStorage.setItem(STORAGE_KEYS.layout, normalized);
    layoutBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.layout === normalized));
    applyGridLayout();
    state.streams.forEach(syncTileState);
    renderMixer();
  }

  function focusStream(uid, toggleIfFocused = false) {
    if (toggleIfFocused && state.layout === 'focus' && state.focusedUid === uid) {
      setLayout('auto');
      return;
    }
    state.focusedUid = uid;
    if (state.layout !== 'focus') {
      setLayout('focus');
    } else {
      applyGridLayout();
      state.streams.forEach(syncTileState);
      renderMixer();
    }
  }

  function toggleCinemaMode(force) {
    const next = typeof force === 'boolean' ? force : !state.cinemaMode;
    state.cinemaMode = next;
    appShell.classList.toggle('cinema-mode', next);
    cinemaModeBtn.classList.toggle('active', next);
    showToast(next ? '시네마 모드 (F 또는 Esc로 종료)' : '시네마 모드를 종료했습니다.');
  }

  function applyGridLayout() {
    const n = state.streams.length;
    streamGrid.classList.remove('mode-focus');
    streamGrid.style.gridTemplateColumns = '';
    streamGrid.style.gridTemplateRows = '';

    if (n === 0) return;

    if (state.layout === 'focus' && n > 1) {
      streamGrid.classList.add('mode-focus');
      if (!state.streams.some((s) => s.uid === state.focusedUid)) {
        state.focusedUid = state.streams[0].uid;
      }
      return;
    }

    let cols = 1;
    let rows = 1;
    if (state.layout === '2h' || state.layout === '2') {
      cols = Math.min(2, n);
      rows = Math.ceil(n / cols);
    } else if (state.layout === '2v') {
      cols = 1;
      rows = n;
    } else if (state.layout === '4') {
      cols = 2;
      rows = Math.max(2, Math.ceil(n / 2));
    } else {
      if (n === 1) { cols = 1; rows = 1; }
      else if (n === 2) { cols = 2; rows = 1; }
      else if (n <= 4) { cols = 2; rows = 2; }
      else if (n <= 6) { cols = 3; rows = 2; }
      else { cols = 3; rows = 3; }
    }

    streamGrid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    streamGrid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
  }

  function updateStageVisibility() {
    const hasStreams = state.streams.length > 0;
    emptyStage.hidden = hasStreams;
    streamGrid.hidden = !hasStreams;
    mixerConsole.classList.toggle('hidden', !hasStreams);
  }

  // Bottom Audio Mixer Render
  function renderMixer() {
    mixerChannels.innerHTML = '';
    state.streams.forEach((s, idx) => {
      const ch = document.createElement('div');
      ch.className = 'mixer-channel';
      ch.id = `mixer-ch-${s.uid}`;
      const isFocused = state.layout === 'focus' && state.focusedUid === s.uid;
      if (state.soloUid === s.uid) ch.classList.add('soloed');
      if (s.muted) ch.classList.add('muted');

      ch.innerHTML = `
        <div class="mixer-ch-meta">
          <div class="mixer-ch-name" title="${escapeHtml(s.name)}">${idx + 1}. ${escapeHtml(s.name)}</div>
          <div class="mixer-ch-vol" id="mixer-vol-${s.uid}">${s.muted ? '음소거' : `${s.volume}%`}</div>
        </div>
        <input
          type="range"
          class="mixer-slider"
          id="mixer-slider-${s.uid}"
          min="0"
          max="100"
          step="1"
          value="${s.muted ? 0 : s.volume}"
          data-uid="${s.uid}"
          aria-label="${escapeHtml(s.name)} 볼륨"
        >
        <div class="mixer-ch-btns">
          <button type="button" class="mixer-mini-btn ${state.soloUid === s.uid ? 'active' : ''}" data-mixer-action="solo" data-uid="${s.uid}" title="솔로 (단축키 ${idx + 1})">솔로</button>
          <button type="button" class="mixer-mini-btn ${s.muted ? 'muted' : ''}" data-mixer-action="mute" data-uid="${s.uid}" title="소리 켜기/음소거">${s.muted ? '음소거' : '소리'}</button>
          <button type="button" class="mixer-mini-btn ${isFocused ? 'active' : ''}" data-mixer-action="focus" data-uid="${s.uid}" title="이 방송 크게 보기">포커스</button>
        </div>
      `;
      mixerChannels.appendChild(ch);
    });
  }

  // Favorites Management (LIVE pinned to top + collapsible offline)
  function addFavorite(platform, id, name, tag = '') {
    const existing = findFavorite(platform, id);
    if (existing) {
      if (name) existing.name = name;
      if (tag) existing.tag = tag;
    } else {
      state.favorites.unshift({
        platform,
        id,
        name: name?.trim() || (platform === 'chzzk' ? `${id.slice(0, 8)}…` : id),
        tag: tag?.trim() || '',
        isLive: false,
        viewers: 0,
      });
    }
    saveJSON(STORAGE_KEYS.favorites, state.favorites);
    renderFavorites();
    state.streams.forEach(syncTileState);
  }

  function removeFavorite(platform, id) {
    state.favorites = state.favorites.filter((f) => !(f.platform === platform && f.id === id));
    saveJSON(STORAGE_KEYS.favorites, state.favorites);
    renderFavorites();
    state.streams.forEach(syncTileState);
  }

  function toggleFavoriteFromStream(uid) {
    const stream = state.streams.find((s) => s.uid === uid);
    if (!stream) return;
    if (isFavorite(stream.platform, stream.id)) {
      removeFavorite(stream.platform, stream.id);
      showToast(`${stream.name} 즐겨찾기를 해제했습니다.`);
    } else {
      addFavorite(stream.platform, stream.id, stream.name);
      showToast(`${stream.name} 스트리머를 즐겨찾기에 추가했습니다.`);
    }
  }

  function createFavoriteItemNode(fav) {
    const watching = isWatching(fav.platform, fav.id);
    const item = document.createElement('div');
    item.className = 'fav-item';
    item.setAttribute('role', 'listitem');
    if (watching) item.classList.add('watching');
    if (fav.isLive) item.classList.add('is-live');
    item.dataset.favPlatform = fav.platform;
    item.dataset.favId = fav.id;
    item.title = `${fav.name} — 클릭해서 멀티뷰에 ${watching ? '제거' : '추가'}`;

    const initial = (fav.name || fav.id).slice(0, 1).toUpperCase();
    const badgeLabel = fav.platform === 'chzzk' ? '치지직' : 'SOOP';
    const metaText = fav.isLive
      ? (fav.tag ? `LIVE · ${fav.tag}` : 'LIVE')
      : fav.tag || (fav.platform === 'chzzk' ? '치지직 채널' : fav.id);

    item.innerHTML = `
      <div class="fav-avatar" style="background: ${hashColor(fav.id)}">
        ${escapeHtml(initial)}
        <span class="status-dot" aria-hidden="true"></span>
      </div>
      <div class="fav-info">
        <div class="fav-name-row">
          <span class="fav-name">${escapeHtml(fav.name)}</span>
          <span class="platform-badge ${fav.platform}">${badgeLabel}</span>
        </div>
        <div class="fav-meta${fav.isLive ? ' live-viewers' : ''}">${escapeHtml(metaText)}</div>
      </div>
      <div class="fav-actions">
        ${watching ? '<span class="watch-tag">시청중</span>' : ''}
        <button type="button" class="fav-remove-btn" data-remove-platform="${fav.platform}" data-remove-id="${escapeHtml(fav.id)}" title="즐겨찾기 삭제" aria-label="${escapeHtml(fav.name)} 삭제">✕</button>
      </div>
    `;
    return item;
  }

  function renderFavorites() {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.favorites.filter((f) => {
      if (state.platformFilter !== 'all' && f.platform !== state.platformFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        (f.tag && f.tag.toLowerCase().includes(q))
      );
    });

    const liveItems = filtered
      .filter((f) => f.isLive)
      .sort((a, b) => (b.viewers || 0) - (a.viewers || 0));
    const offlineItems = filtered.filter((f) => !f.isLive);

    favCount.textContent = String(filtered.length);
    favList.innerHTML = '';

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'fav-empty';
      empty.textContent = q
        ? '검색 결과가 없습니다.'
        : '즐겨찾기한 방송이 없습니다. 상단 + 버튼으로 추가해 보세요.';
      favList.appendChild(empty);
      return;
    }

    if (liveItems.length) {
      const liveHead = document.createElement('div');
      liveHead.className = 'fav-group-head';
      liveHead.innerHTML = `<span>LIVE 중 (${liveItems.length})</span>`;
      favList.appendChild(liveHead);
      liveItems.forEach((fav) => favList.appendChild(createFavoriteItemNode(fav)));
    }

    if (offlineItems.length) {
      const showCollapseHeader = liveItems.length > 0;
      if (showCollapseHeader) {
        const offToggle = document.createElement('button');
        offToggle.type = 'button';
        offToggle.className = 'fav-group-toggle';
        offToggle.dataset.toggleOffline = '1';
        offToggle.innerHTML = `
          <span>오프라인 (${offlineItems.length})</span>
          <span>${state.offlineCollapsed ? '펼치기 ▾' : '접기 ▴'}</span>
        `;
        favList.appendChild(offToggle);
      }

      if (!showCollapseHeader || !state.offlineCollapsed) {
        offlineItems.forEach((fav) => favList.appendChild(createFavoriteItemNode(fav)));
      }
    }
  }

  // Presets Management
  function saveCurrentPreset() {
    if (!state.streams.length) {
      showToast('저장할 방송을 먼저 1개 이상 열어 주세요.');
      return;
    }
    const defaultLabel = state.streams
      .slice(0, 2)
      .map((s) => s.name)
      .join(' + ');
    const label = window.prompt('저장할 조합 이름을 입력하세요:', defaultLabel);
    if (!label || !label.trim()) return;

    state.presets.unshift({
      id: Date.now(),
      label: label.trim(),
      streamKeys: state.streams.map((s) => s.key),
      layout: state.layout,
    });
    state.presets = state.presets.slice(0, 8);
    saveJSON(STORAGE_KEYS.presets, state.presets);
    renderPresets();
    showToast(`"${label.trim()}" 조합을 저장했습니다.`);
  }

  function loadPreset(presetId) {
    const preset = state.presets.find((p) => p.id === presetId);
    if (!preset) return;

    const existingTiles = Array.from(streamGrid.querySelectorAll('.stream-tile'));
    const hadStreams = existingTiles.length > 0;
    state.streams = [];
    state.focusedUid = null;
    state.soloUid = null;
    state.preSoloMuteMap = null;
    existingTiles.forEach(destroyTileCleanly);

    const baseDelay = hadStreams ? 300 : 0;
    (preset.streamKeys || []).forEach((key, idx) => {
      addStream(key, { silent: true, mountDelayMs: baseDelay + idx * 240 });
    });
    setLayout(preset.layout || 'auto');
    showToast(`"${preset.label}" 조합을 불러왔습니다.`);
  }

  function deletePreset(presetId) {
    state.presets = state.presets.filter((p) => p.id !== presetId);
    saveJSON(STORAGE_KEYS.presets, state.presets);
    renderPresets();
  }

  function renderPresets() {
    presetChips.innerHTML = '';
    if (!state.presets.length) {
      const hint = document.createElement('span');
      hint.style.fontSize = '12px';
      hint.style.color = 'var(--ink-muted)';
      hint.textContent = '자주 보는 방송 조합을 저장해 두세요.';
      presetChips.appendChild(hint);
      return;
    }

    state.presets.forEach((p) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'preset-chip';
      chip.dataset.presetId = String(p.id);
      chip.innerHTML = `
        <span>${escapeHtml(p.label)} (${(p.streamKeys || []).length})</span>
        <span class="preset-chip-del" data-del-preset="${p.id}" title="조합 삭제">×</span>
      `;
      presetChips.appendChild(chip);
    });
  }

  // postMessage Protocol (SOOP Player + Extension Bridge)
  window.addEventListener('message', (e) => {
    const data = e.data;
    if (!data || typeof data !== 'object') return;

    if (data.soopMv === 'pong') {
      setExtensionConnected(true);
      return;
    }

    if (data.soopMv === 'favoritesResult' && Array.isArray(data.items)) {
      const syncedMap = new Map();
      data.items.forEach((item) => {
        if (!item?.id || !item?.platform) return;
        syncedMap.set(makeKey(item.platform, item.id), item);
      });

      // Reset live state for platforms returned in sync, then merge
      state.favorites.forEach((fav) => {
        const match = syncedMap.get(makeKey(fav.platform, fav.id));
        if (match) {
          fav.name = match.name || fav.name;
          fav.isLive = Boolean(match.isLive);
          fav.viewers = Number(match.viewers) || 0;
          if (match.category) fav.tag = match.category;
          syncedMap.delete(makeKey(fav.platform, fav.id));
        } else {
          fav.isLive = false;
          fav.viewers = 0;
        }
      });

      syncedMap.forEach((item) => {
        state.favorites.push({
          platform: item.platform,
          id: item.id,
          name: item.name || item.id,
          tag: item.category || '',
          isLive: Boolean(item.isLive),
          viewers: Number(item.viewers) || 0,
        });
      });

      saveJSON(STORAGE_KEYS.favorites, state.favorites);
      renderFavorites();
      return;
    }

    // SOOP Official Embed Protocol
    if (e.origin === 'https://play.sooplive.com' && typeof data.cmd === 'string') {
      const stream = state.streams.find((s) => {
        const frame = document.getElementById(`frame-${s.uid}`);
        return frame && frame.contentWindow === e.source;
      });
      if (!stream) return;

      if (data.cmd === 'PonReady') {
        if (stream.loaded) return;
        stream.ready = true;
        stream.loaded = true;
        e.source.postMessage(
          {
            cmd: 'Pload',
            id: stream.id,
            mutePlay: stream.muted || stream.volume === 0,
            showChat: false,
            autoPlay: true,
            isAdShow: true,
            showQualityBox: true,
            fromApi: '1',
          },
          'https://play.sooplive.com'
        );
        setTimeout(() => sendAudioToIframe(stream), 450);
      } else if (data.cmd === 'PupdateBroadInfo') {
        const nick = data.data?.nick;
        if (nick && nick !== stream.name) {
          stream.name = nick;
          const fav = findFavorite(stream.platform, stream.id);
          if (fav && fav.name === fav.id) {
            fav.name = nick;
            saveJSON(STORAGE_KEYS.favorites, state.favorites);
            renderFavorites();
          }
          syncTileState(stream);
          renderMixer();
        }
      }
    }
  });

  // Modals
  function openModal(modal) {
    modal.classList.add('open');
  }

  function closeModal(modal) {
    modal.classList.remove('open');
  }

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = $(btn.dataset.closeModal);
      if (target) closeModal(target);
    });
  });

  [favModal, guideModal].forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal(modal);
    });
  });

  // Event Listeners
  toggleSidebarBtn.addEventListener('click', () => {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    appShell.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
    localStorage.setItem(STORAGE_KEYS.sidebarCollapsed, state.sidebarCollapsed ? '1' : '0');
  });

  favSearchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderFavorites();
  });

  filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      state.platformFilter = tab.dataset.filter;
      filterTabs.forEach((t) => {
        const active = t.dataset.filter === state.platformFilter;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderFavorites();
    });
  });

  openAddFavBtn.addEventListener('click', () => {
    favForm.reset();
    openModal(favModal);
    favIdInput.focus();
  });

  emptyAddFavBtn.addEventListener('click', () => {
    favForm.reset();
    openModal(favModal);
    favIdInput.focus();
  });

  openGuideBtn.addEventListener('click', () => openModal(guideModal));
  extStatusBtn.addEventListener('click', () => openModal(guideModal));
  syncFavBtn.addEventListener('click', () => requestExtensionFavorites(false));

  favForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const parsed = parseTarget(favIdInput.value);
    if (!parsed) {
      showToast('올바른 SOOP 아이디 또는 치지직 방송 주소를 입력해 주세요.');
      return;
    }
    addFavorite(parsed.platform, parsed.id, favNickInput.value, favTagInput.value);
    closeModal(favModal);
    showToast(`${favNickInput.value.trim() || parsed.id} 스트리머를 즐겨찾기에 저장했습니다.`);
  });

  favList.addEventListener('click', (e) => {
    const offToggle = e.target.closest('[data-toggle-offline]');
    if (offToggle) {
      state.offlineCollapsed = !state.offlineCollapsed;
      localStorage.setItem(STORAGE_KEYS.offlineCollapsed, state.offlineCollapsed ? '1' : '0');
      renderFavorites();
      return;
    }

    const removeBtn = e.target.closest('[data-remove-id]');
    if (removeBtn) {
      e.stopPropagation();
      removeFavorite(removeBtn.dataset.removePlatform, removeBtn.dataset.removeId);
      showToast('즐겨찾기에서 삭제했습니다.');
      return;
    }

    const item = e.target.closest('.fav-item');
    if (item && item.dataset.favId) {
      toggleStream(item.dataset.favPlatform, item.dataset.favId);
    }
  });

  addStreamForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const targets = parseMultipleTargets(streamInput.value);
    if (!targets.length) {
      showToast('SOOP 아이디 또는 치지직 방송 주소를 입력해 주세요.');
      return;
    }
    targets.forEach((t, idx) =>
      addStream(t, { silent: targets.length > 1, mountDelayMs: idx * 240 })
    );
    if (targets.length > 1) {
      showToast(`${targets.length}개 방송을 추가했습니다.`);
    }
    streamInput.value = '';
  });

  layoutBtns.forEach((btn) => {
    btn.addEventListener('click', () => setLayout(btn.dataset.layout));
  });

  cinemaModeBtn.addEventListener('click', () => toggleCinemaMode());
  exitCinemaBtn.addEventListener('click', () => toggleCinemaMode(false));
  muteAllBtn.addEventListener('click', toggleMuteAll);
  clearAllBtn.addEventListener('click', clearAllStreams);
  savePresetBtn.addEventListener('click', saveCurrentPreset);

  presetChips.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-del-preset]');
    if (delBtn) {
      e.stopPropagation();
      deletePreset(Number(delBtn.dataset.delPreset));
      return;
    }
    const chip = e.target.closest('.preset-chip');
    if (chip && chip.dataset.presetId) {
      loadPreset(Number(chip.dataset.presetId));
    }
  });

  // Stream Grid Clicks & Drag-and-Drop Swap
  streamGrid.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-guide]')) {
      openModal(guideModal);
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const uid = Number(btn.dataset.uid);
    const action = btn.dataset.action;

    if (action === 'close') removeStream(uid);
    else if (action === 'fav') toggleFavoriteFromStream(uid);
    else if (action === 'reload') reloadStreamTile(uid);
  });

  streamGrid.addEventListener('dragstart', (e) => {
    const bar = e.target.closest('.tile-bar');
    if (!bar || e.target.closest('input') || e.target.closest('button')) {
      e.preventDefault();
      return;
    }
    const uid = Number(bar.dataset.dragUid);
    state.dragSourceUid = uid;
    document.body.classList.add('is-dragging');
    document.getElementById(`tile-${uid}`)?.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(uid));
  });

  streamGrid.addEventListener('dragover', (e) => {
    if (state.dragSourceUid === null) return;
    const tile = e.target.closest('.stream-tile');
    if (!tile) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    streamGrid.querySelectorAll('.stream-tile.drag-over').forEach((el) => {
      if (el !== tile) el.classList.remove('drag-over');
    });
    if (Number(tile.dataset.uid) !== state.dragSourceUid) {
      tile.classList.add('drag-over');
    }
  });

  streamGrid.addEventListener('drop', (e) => {
    if (state.dragSourceUid === null) return;
    const tile = e.target.closest('.stream-tile');
    if (!tile) return;
    e.preventDefault();
    const targetUid = Number(tile.dataset.uid);
    swapStreams(state.dragSourceUid, targetUid);
  });

  streamGrid.addEventListener('dragend', () => {
    state.dragSourceUid = null;
    document.body.classList.remove('is-dragging');
    streamGrid.querySelectorAll('.stream-tile').forEach((el) => {
      el.classList.remove('dragging', 'drag-over');
    });
  });

  // Bottom Mixer Events
  mixerChannels.addEventListener('input', (e) => {
    if (e.target.classList.contains('mixer-slider')) {
      setVolume(Number(e.target.dataset.uid), e.target.value);
    }
  });

  mixerChannels.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mixer-action]');
    if (!btn) return;
    const uid = Number(btn.dataset.uid);
    if (btn.dataset.mixerAction === 'solo') toggleSolo(uid);
    else if (btn.dataset.mixerAction === 'mute') toggleMute(uid);
    else if (btn.dataset.mixerAction === 'focus') focusStream(uid, true);
  });

  // Keyboard Shortcuts: 1-4 Solo, F Cinema Mode, Esc Close/Exit
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;

    if (e.key === 'Escape') {
      closeModal(favModal);
      closeModal(guideModal);
      if (state.cinemaMode) toggleCinemaMode(false);
      return;
    }

    if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      toggleCinemaMode();
      return;
    }

    if (['1', '2', '3', '4'].includes(e.key)) {
      const idx = Number(e.key) - 1;
      const target = state.streams[idx];
      if (target) {
        e.preventDefault();
        toggleSolo(target.uid);
      }
    }
  });

  // Release SOOP iframe sessions cleanly when refreshing or closing the tab
  window.addEventListener('pagehide', () => {
    streamGrid.querySelectorAll('iframe').forEach((fr) => {
      try {
        fr.src = 'about:blank';
      } catch {
        // Ignore
      }
    });
  });

  async function checkLoopbackPermissionHint() {
    if (!navigator.permissions?.query) return;
    try {
      const status = await navigator.permissions.query({ name: 'loopback-network' });
      if (status.state === 'denied') {
        showToast('SOOP 고화질(1080p)을 위해 주소창 왼쪽 사이트 설정에서 로컬 네트워크 권한을 허용해 주세요.');
      }
    } catch {
      // Browser does not support granular loopback-network permission query
    }
  }

  // Initialize
  function init() {
    appShell.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
    setLayout(state.layout);
    renderFavorites();
    renderPresets();
    detectExtension();
    checkLoopbackPermissionHint();

    const prevActive = loadJSON(STORAGE_KEYS.active, []);
    if (Array.isArray(prevActive) && prevActive.length > 0) {
      prevActive.forEach((key, idx) =>
        addStream(key, { silent: true, skipPersist: true, mountDelayMs: idx * 250 })
      );
      persistActiveStreams();
    }
    updateStageVisibility();
  }

  init();
})();

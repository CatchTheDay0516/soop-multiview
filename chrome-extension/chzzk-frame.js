(() => {
  'use strict';

  // Runs only inside embedded CHZZK iframes
  if (window.top === window) return;

  // Hide CHZZK header, sidebar, chat panel, and info below player so only clean video fills the tile
  const style = document.createElement('style');
  style.textContent = `
    html, body {
      overflow: hidden !important;
      background: #000 !important;
    }
    header,
    nav,
    aside,
    [class*="chatting_container"],
    [class*="live_chatting"],
    [class*="header_container"],
    [class*="navigator_wrapper"],
    [class*="live_information"] {
      display: none !important;
    }
    #live_player_layout,
    [class*="live_player_layout"],
    .pzp-pc {
      position: fixed !important;
      inset: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      max-width: 100vw !important;
      max-height: 100vh !important;
      z-index: 9999 !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  let targetVolume = null;
  let targetMuted = null;

  function applyAudioToVideos() {
    if (targetVolume === null && targetMuted === null) return;
    document.querySelectorAll('video').forEach((video) => {
      if (typeof targetVolume === 'number' && !Number.isNaN(targetVolume)) {
        const clamped = Math.max(0, Math.min(1, targetVolume));
        if (Math.abs(video.volume - clamped) > 0.005) {
          video.volume = clamped;
        }
      }
      if (typeof targetMuted === 'boolean' && video.muted !== targetMuted) {
        video.muted = targetMuted;
      }
    });
  }

  window.addEventListener('message', (e) => {
    const data = e.data;
    if (!data || data.soopMv !== 'setAudio') return;
    if (typeof data.volume === 'number') targetVolume = data.volume;
    if (typeof data.muted === 'boolean') targetMuted = data.muted;
    applyAudioToVideos();
  });

  const observer = new MutationObserver(() => applyAudioToVideos());
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener('play', applyAudioToVideos, true);
  document.addEventListener('loadedmetadata', applyAudioToVideos, true);
})();

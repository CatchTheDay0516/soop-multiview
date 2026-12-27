(() => {
  'use strict';

  // Runs only inside embedded CHZZK iframes
  if (window.top === window) return;

  // Force full-bleed 0,0 player layout while keeping CHZZK's player controls and quality settings menu interactive
  const style = document.createElement('style');
  style.textContent = `
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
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
    [class*="navigation_bar"],
    [class*="live_information"],
    [class*="toolbar_section"] {
      display: none !important;
    }
    #root,
    #layout-body,
    [class*="layout_glive"],
    [class*="layout_body"],
    [class*="layout_container"],
    [class*="live_wrapper"],
    [class*="live_section"],
    [class*="live_player"] {
      margin: 0 !important;
      padding: 0 !important;
      left: 0 !important;
      top: 0 !important;
      transform: none !important;
      max-width: 100vw !important;
      width: 100vw !important;
    }
    #live_player_layout,
    [class*="live_player_layout"],
    .pzp-pc {
      position: fixed !important;
      inset: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      left: 0 !important;
      top: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      max-width: 100vw !important;
      max-height: 100vh !important;
      z-index: 9999 !important;
      background: #000 !important;
    }
    .pzp-pc .webplayer-internal-core {
      position: relative !important;
      width: 100% !important;
      height: 100% !important;
      z-index: 1 !important;
    }
    .pzp-pc .pzp-pc__ui,
    .pzp-pc [class*="pzp-ui-setting"] {
      z-index: 50 !important;
    }
    .pzp-pc video,
    .webplayer-internal-video,
    video {
      width: 100% !important;
      height: 100% !important;
      object-fit: contain !important;
      left: 0 !important;
      top: 0 !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  let targetVolume = null;
  let targetMuted = null;

  // Walk up from the <video> player container and strip any sidebar/header offsets CHZZK applies dynamically
  function enforceFullBleedPlayer() {
    const player =
      document.querySelector('.pzp-pc') ||
      document.querySelector('#live_player_layout') ||
      document.querySelector('[class*="live_player_layout"]');
    if (!player) return;

    let el = player.parentElement;
    while (el && el !== document.documentElement) {
      const cs = window.getComputedStyle(el);
      if (cs.paddingLeft !== '0px' || cs.paddingTop !== '0px' || cs.paddingRight !== '0px') {
        el.style.setProperty('padding', '0', 'important');
      }
      if (cs.marginLeft !== '0px' || cs.marginTop !== '0px') {
        el.style.setProperty('margin', '0', 'important');
      }
      if (cs.transform && cs.transform !== 'none') {
        el.style.setProperty('transform', 'none', 'important');
      }
      el = el.parentElement;
    }
  }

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

  const observer = new MutationObserver(() => {
    enforceFullBleedPlayer();
    applyAudioToVideos();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener('play', () => {
    enforceFullBleedPlayer();
    applyAudioToVideos();
  }, true);
  document.addEventListener('loadedmetadata', () => {
    enforceFullBleedPlayer();
    applyAudioToVideos();
  }, true);
})();

(() => {
  'use strict';

  // Runs inside embedded play.sooplive.com iframes to apply independent per-stream volume.
  if (window.top === window) return;

  let targetVolume = null;
  let targetMuted = null;

  function applyAudioToVideos() {
    if (targetVolume === null && targetMuted === null) return;
    const videos = document.querySelectorAll('video');
    videos.forEach((video) => {
      if (typeof targetVolume === 'number' && !Number.isNaN(targetVolume)) {
        const clamped = Math.max(0, Math.min(1, targetVolume));
        if (Math.abs(video.volume - clamped) > 0.005) {
          video.volume = clamped;
        }
      }
      if (typeof targetMuted === 'boolean') {
        if (video.muted !== targetMuted) {
          video.muted = targetMuted;
        }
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

  // Re-apply when SOOP dynamically mounts or resets the <video> element
  const observer = new MutationObserver(() => applyAudioToVideos());
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener('play', applyAudioToVideos, true);
  document.addEventListener('loadedmetadata', applyAudioToVideos, true);
})();

(() => {
  'use strict';

  document.documentElement.dataset.soopMvExt = '1';

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || typeof e.data !== 'object') return;

    if (e.data.soopMv === 'ping') {
      window.postMessage({ soopMv: 'pong' }, '*');
      return;
    }

    if (e.data.soopMv === 'fetchFavorites') {
      chrome.runtime.sendMessage({ type: 'FETCH_SOOP_FAVORITES' }, (response) => {
        if (chrome.runtime.lastError || !response) {
          window.postMessage({ soopMv: 'favoritesResult', items: [] }, '*');
          return;
        }
        window.postMessage(
          { soopMv: 'favoritesResult', items: response.items || [] },
          '*'
        );
      });
    }
  });
})();

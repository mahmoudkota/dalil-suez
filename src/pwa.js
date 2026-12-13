/* Registers the service worker and picks up new deploys.
   The install prompt itself is the in-page block in app.js, so there is no floating bar here. */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function (reg) {
      reg.addEventListener('updatefound', function () {
        var sw = reg.installing;
        if (!sw) return;
        sw.addEventListener('statechange', function () {
          if (sw.state === 'installed' && navigator.serviceWorker.controller) {
            /* a newer build is ready: let it take over. No forced reload here: every page is
               fetched network-first, so the next open already shows the new content, and a
               reload mid-load can abort images that are still arriving. */
            sw.postMessage('SKIP_WAITING');
          }
        });
      });
    }).catch(function () {});
  });
})();

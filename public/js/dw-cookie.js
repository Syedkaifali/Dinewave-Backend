(function () {
  'use strict';

  try {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    if (!window.location.hash) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { window.scrollTo(0, 0); }, { once: true });
      } else {
        window.scrollTo(0, 0);
      }
    }
  } catch (_) {}
})();

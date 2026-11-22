/**
 * DineWaves — Global floating WhatsApp CTA
 * -----------------------------------------
 * Injects a fixed WhatsApp button on every page it's loaded on.
 * Also patches AudioContext to defer creation until first user gesture,
 * eliminating the "AudioContext was not allowed to start" warnings.
 *
 * No dependencies. Safe to load with `defer`.
 * Load once per page:  <script src="/js/dw-whatsapp.js" defer></script>
 */
(function () {
  'use strict';

  var WA_NUMBER = '917440700785';
  var DEFAULT_MSG =
    "Hi DineWaves! I'd like to know more about your QR menu and pricing for my restaurant.";

  // ── 1. Guard AudioContext against auto-start warnings ──────────────
  // Many blocks on the page do `new AudioContext()` immediately. We wrap
  // the constructor to skip creation when there is no user gesture yet,
  // and instantiate on the first click/keydown.
  try {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx && !window.__dwAudioPatched) {
      window.__dwAudioPatched = true;
      var userGesture = false;
      var pending = [];
      var flush = function () {
        userGesture = true;
        while (pending.length) {
          try { pending.shift()(); } catch (_) {}
        }
      };
      ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
        window.addEventListener(ev, flush, { once: true, passive: true });
      });

      function LazyAudioContext() {
        if (userGesture) return new Ctx();
        // Return a lightweight stub that queues resume until gesture
        var stub = {
          state: 'suspended',
          currentTime: 0,
          destination: null,
          createOscillator: function () { return _noopNode(); },
          createGain: function () { return _noopNode(); },
          resume: function () { return Promise.resolve(); },
          close: function () { return Promise.resolve(); }
        };
        function _noopNode() {
          return {
            connect: function () { return this; },
            start: function () {},
            stop: function () {},
            frequency: { setValueAtTime: function () {}, value: 0 },
            gain: { setValueAtTime: function () {}, value: 0, exponentialRampToValueAtTime: function () {}, linearRampToValueAtTime: function () {} },
            type: 'sine'
          };
        }
        return stub;
      }
      // Preserve prototype so `instanceof` doesn't lie for real usage post-gesture
      LazyAudioContext.prototype = Ctx.prototype;
      window.AudioContext = LazyAudioContext;
      if (window.webkitAudioContext) window.webkitAudioContext = LazyAudioContext;
    }
  } catch (_) { /* fail-soft */ }

  // ── 2. Inject the floating WhatsApp button ─────────────────────────
  
  // --- CACHE BUSTER FIX ---
  // Abort rendering WhatsApp button if we are inside the portal or signup flows
  if (window.location.pathname.startsWith('/portal')) {
    return;
  }

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    if (document.getElementById('dw-whatsapp-float')) return;

    // Build message from data-attribute on <body> if present
    var msg =
      (document.body && document.body.getAttribute('data-wa-msg')) || DEFAULT_MSG;
    var href =
      'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(msg);

    var a = document.createElement('a');
    a.id = 'dw-whatsapp-float';
    a.className = 'dw-whatsapp-float';
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.setAttribute('aria-label', 'Chat with DineWaves on WhatsApp');
    a.innerHTML =
      '<span class="dw-wa-pulse" aria-hidden="true"></span>' +
      '<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M16 3C8.82 3 3 8.82 3 16c0 2.29.6 4.44 1.66 6.31L3 29l6.87-1.63A12.94 12.94 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3zm7.51 18.36c-.32.89-1.87 1.7-2.61 1.76-.66.06-1.5.09-2.42-.15-.56-.15-1.28-.4-2.21-.79-3.89-1.68-6.42-5.58-6.62-5.84-.19-.26-1.59-2.12-1.59-4.04 0-1.92 1.01-2.86 1.37-3.26.36-.4.79-.5 1.05-.5.26 0 .52 0 .74.01.24.01.56-.09.87.66.32.77 1.09 2.68 1.19 2.87.1.19.16.42.03.68-.12.26-.19.42-.38.65-.19.23-.4.51-.57.68-.19.19-.39.4-.17.79.23.4 1.02 1.68 2.19 2.72 1.5 1.34 2.77 1.76 3.16 1.96.39.19.62.16.85-.1.23-.26.98-1.14 1.24-1.53.26-.4.51-.32.87-.19.36.13 2.28 1.08 2.68 1.27.4.19.66.29.75.45.09.16.09.94-.23 1.83z" fill="currentColor"/>' +
      '</svg>';
    document.body.appendChild(a);

    // Reply-time chip (desktop only via CSS)
    var chip = document.createElement('div');
    chip.className = 'dw-wa-reply-chip';
    chip.textContent = 'We reply within 2 hrs · 9am–9pm IST';
    document.body.appendChild(chip);

    // Reveal on scroll (or after 800 ms if page is short)
    var shown = false;
    function reveal() {
      if (shown) return;
      shown = true;
      a.classList.add('dw-visible');
      setTimeout(function () { chip.classList.add('dw-visible'); }, 400);
      setTimeout(function () { chip.classList.remove('dw-visible'); }, 5000);
    }
    window.addEventListener('scroll', function onScroll() {
      if (window.scrollY > 300) {
        reveal();
        window.removeEventListener('scroll', onScroll);
      }
    }, { passive: true });
    setTimeout(reveal, 2200);

    // GA hook if gtag is available
    a.addEventListener('click', function () {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'whatsapp_click', {
          location: 'floating_button',
          page_path: window.location.pathname
        });
      }
    });

    // ── 3. Sales-kit download tracking ─────────────────────────
    document.querySelectorAll('a[data-sales-kit]').forEach(function (link) {
      link.addEventListener('click', function () {
        var kit = link.getAttribute('data-sales-kit') || 'unknown';
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'sales_kit_download', {
            asset: kit,
            page_path: window.location.pathname
          });
        }
      });
    });
  });
})();

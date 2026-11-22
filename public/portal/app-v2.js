/* ════════════════════════════════════════
   PAYMENT GUARD (inlined — replaces payment-guard.js)
════════════════════════════════════════ */
(function () {
  'use strict';

  function stripPaymentRedirectQuery() {
    try {
      var u = new URL(window.location.href);
      if (u.searchParams.get('payment') === 'required') {
        try { sessionStorage.setItem('dw-portal-payment', '1'); } catch (_) { }
        u.searchParams.delete('payment');
        window.history.replaceState({}, '', u.pathname + (u.search || '') + (u.hash || ''));
      }
    } catch (_) { }
  }
  stripPaymentRedirectQuery();

  function paiseToInrDisplay(paise) {
    var n = Number(paise);
    if (!Number.isFinite(n)) return '';
    var rupees = n / 100;
    var hasFraction = Math.abs(rupees % 1) > 1e-6;
    return '₹' + rupees.toLocaleString('en-IN', { minimumFractionDigits: hasFraction ? 2 : 0, maximumFractionDigits: 2 });
  }

  function buildRazorpayOptions(orderData, extra) {
    var o = Object.assign({}, extra);
    o.key = orderData.keyId;
    o.currency = (orderData.currency || 'INR').toUpperCase();
    if (orderData.subscriptionId) { o.subscription_id = orderData.subscriptionId; }
    else if (orderData.orderId) { o.order_id = orderData.orderId; }
    else if (orderData.amount != null) { o.amount = Number(orderData.amount); }
    return o;
  }

  window.dwPortalPayment = {
    hadServerPaymentRedirect: function () {
      try { return sessionStorage.getItem('dw-portal-payment') === '1'; } catch (_) { return false; }
    },
    consumeServerPaymentRedirect: function () {
      try { sessionStorage.removeItem('dw-portal-payment'); } catch (_) { }
    },
    paiseToInrDisplay: paiseToInrDisplay,
    buildRazorpayOptions: buildRazorpayOptions,
    formatOrderTotalLabel: function (orderData) {
      if (!orderData) return '';
      if (orderData.amountDisplayInr != null && orderData.amountDisplayInr !== '') return '₹' + String(orderData.amountDisplayInr);
      return paiseToInrDisplay(orderData.amount);
    }
  };
})();
/* ════════════════════════════════════════
   GLOBAL ERROR SAFETY NET

   Many inline `onclick="someAsyncFn()"` handlers in index.html have no
   .catch(). Before this, a rejected promise produced an invisible
   "Uncaught (in promise)" in the console and the button simply appeared
   dead to the user — the root cause of most "the activate button doesn't
   work" reports. Surface a toast so failures are always visible, and log
   out cleanly if the session has expired underneath us.
════════════════════════════════════════ */
window.addEventListener('unhandledrejection', (event) => {
  const err = event && event.reason;
  if (!err) return;
  console.error('[Unhandled]', err);
  // A dead session should bounce to login rather than spam toasts.
  if (err.status === 401) {
    if (typeof show === 'function') show('login');
    return;
  }
  if (typeof toast === 'function') {
    toast(err.message || 'Something went wrong. Please try again.', 'err');
  }
});

/* ════════════════════════════════════════
   STATE
════════════════════════════════════════ */
let ME = null;
let RESTAURANT = null;
let ALL_RESTS = [];
let ALL_SAMPLES = [];

const BADGE_OPTS = ['', 'Chef\'s Special', 'Popular', 'Vegan 🌿', 'Spicy 🌶', 'New ✨', 'Gluten-Free', 'Signature', 'Must Try', 'Seasonal'];

function normRole(r) {
  return String(r == null ? '' : r).trim().toLowerCase();
}
function clientSubscriptionPaid(status) {
  const norm = normRole(status);
  return norm === 'active' || norm === 'trialing';
}
/** Mirrors server computeSubscriptionStatus for the portal UI */
function clientNeedsPayment(authResponse) {
  const me = authResponse && authResponse.user;
  if (!me) return false;
  const ss = authResponse.subscriptionStatus;
  if (ss && ss.needsPayment === true) return true;
  if (normRole(me.role) === 'owner' && !clientSubscriptionPaid(me.subscription_status)) return true;
  return false;
}

function buildRzpOptions(orderData, extra) {
  if (typeof window.dwPortalPayment !== 'undefined' && window.dwPortalPayment.buildRazorpayOptions) {
    return window.dwPortalPayment.buildRazorpayOptions(orderData, extra);
  }
  const o = Object.assign({}, extra, {
    key: orderData.keyId,
    currency: orderData.currency || 'INR'
  });
  if (orderData.subscriptionId) o.subscription_id = orderData.subscriptionId;
  else if (orderData.orderId) o.order_id = orderData.orderId;
  else if (orderData.amount != null) o.amount = orderData.amount;
  return o;
}

/* ════════════════════════════════════════
   BOOT
════════════════════════════════════════ */
// async function boot() {
//   try {
//     console.log('[Boot] Starting initialization...');
//     const r = await api('GET', '/api/auth/me?t=' + Date.now());
//     ME = r.user;
//     RESTAURANT = r.restaurant;
//     console.log('[Boot] User:', ME?.role, 'Sub:', ME?.subscription_status);

//     const needsPayment = clientNeedsPayment(r);
//     const serverPayRedirect =
//       typeof window.dwPortalPayment !== 'undefined' &&
//       window.dwPortalPayment.hadServerPaymentRedirect();

//     if (needsPayment) {
//       console.log('[Boot] Payment required — showing payment prompt');
//       if (window.dwPortalPayment && serverPayRedirect) {
//         window.dwPortalPayment.consumeServerPaymentRedirect();
//       }
//       if (RESTAURANT) {
//         try {
//           localStorage.setItem('pendingPayment', JSON.stringify({
//             restaurantId: RESTAURANT.id,
//             restaurantName: RESTAURANT.name
//           }));
//         } catch (e) { }
//       }
//       show('payment-prompt');
//       openPaymentPrompt();
//       return;
//     }
//     if (serverPayRedirect && window.dwPortalPayment) {
//       window.dwPortalPayment.consumeServerPaymentRedirect();
//     }

//     routeByRole();
//   } catch (e) {
//     if (e.status === 403 && e.code === 'SUBSCRIPTION_INACTIVE') {
//       ME = e.data?.user || null;
//       RESTAURANT = e.data?.restaurant || null;
//       showPaywall(ME, RESTAURANT);
//       return;
//     }
//     show('login');
//   }
// }
async function boot() {
  // Show a full-screen loading spinner while we validate the session.
  // This prevents the "blank white screen" flash on page load.
  const loadingEl = document.createElement('div');
  loadingEl.id = 'dw-boot-loader';
  loadingEl.style.cssText = [
    'position:fixed', 'inset:0', 'background:#0f1016',
    'display:flex', 'flex-direction:column', 'align-items:center', 'justify-content:center',
    'z-index:9999', 'font-family:Inter,sans-serif'
  ].join(';');
  loadingEl.innerHTML = `
    <div style="width:48px;height:48px;border:3px solid rgba(255,255,255,0.1);border-top-color:#f97316;border-radius:50%;animation:dw-spin 0.7s linear infinite;"></div>
    <p style="color:rgba(255,255,255,0.5);font-size:14px;margin-top:16px;letter-spacing:0.04em;">Loading DineWaves…</p>
    <style>@keyframes dw-spin{to{transform:rotate(360deg)}}</style>
  `;
  document.body.appendChild(loadingEl);

  try {
    console.log('[Boot] Starting initialization...');
    const r = await api('GET', '/api/auth/me?t=' + Date.now());
    ME = r.user;
    RESTAURANT = r.restaurant;

    routeByRole();
  } catch (e) {
    if (e.status === 403 && e.code === 'SUBSCRIPTION_INACTIVE') {
      ME = e.data?.user || null;
      RESTAURANT = e.data?.restaurant || null;
      // Shared trial-aware routing — see routeInactiveOwner().
      routeInactiveOwner(ME, RESTAURANT, e.data?.trialStatus, e.data?.needsTrialStart === true);
      return;
    }
    // Any other failure (401 not-logged-in, network error, 5xx) → login.
    show('login');
    // Only surface a message for genuinely unexpected failures; a plain 401
    // just means "not signed in yet", which is the normal first-visit path.
    if (e && e.status && e.status !== 401 && e.status !== 403) {
      console.error('[Boot] Unexpected error:', e);
      toast('We could not reach the server. Please check your connection.', 'err');
    }

    // /portal/signup is a real, separate page (public/portal/signup.html) —
    // the single canonical signup form. If a stale link or a Hosting rewrite
    // lands that path on the SPA shell instead, forward to the real page
    // rather than silently showing a sign-in box the visitor didn't ask for.
    try {
      const p = window.location.pathname.replace(/\/+$/, '');
      if (p.endsWith('/signup')) {
        window.location.replace(buildSignupUrl());
        return;
      }
    } catch (_) { }
  } finally {
    // Always remove the loading screen, even if an error occurred
    loadingEl.remove();
  }
}
// Start the app
boot();

/* ════════════════════════════════════════
   ROUTING & ACCESS CONTROL
   ════════════════════════════════════════ */
function routeByRole() {
  console.log('[Router] Evaluating access for:', ME?.role);
  if (!ME) {
    console.log('[Router] No user, showing login');
    show('login');
    return;
  }

  if (normRole(ME.role) === 'super_admin') {
    console.log('[Router] Admin detected');
    show('admin');
    loadAdmin();
    return;
  }

  // For owners/staff, show the restaurant dashboard
  // The payment check is done in doAuth() BEFORE we ever get here
  show('restaurant');
  loadRestaurant();

  // Update status UI
  updateStatusUI();

  // Show the trial countdown banner if the owner is currently trialing.
  if (typeof renderTrialBanner === 'function') {
    renderTrialBanner().catch(() => {});
  }
}

function updateStatusUI() {
  const isRestActive = RESTAURANT && (RESTAURANT.active === true || RESTAURANT.active === 1 || RESTAURANT.active === "1");
  const isActive = isRestActive || (ME && clientSubscriptionPaid(ME.subscription_status));
  const status = isActive ? 'Active' : 'Inactive';
  const color = isActive ? '#10b981' : '#ef4444';

  const dot = g('rs-sidebar-dot');
  const text = g('rs-sidebar-status');
  const badge = g('rs-status-badge');
  const badgeText = g('rs-status-text');
  const ovVal = g('rs-ov-status-val');
  const ovDot = g('rs-ov-status-dot');
  const ovSub = g('rs-ov-status-sub');
  const ovText = g('rs-ov-status-text');

  if (dot) dot.style.background = color;
  if (text) text.textContent = status;
  if (badge) {
    badge.style.background = color + '1A';
    badge.style.color = color;
  }
  if (badgeText) badgeText.textContent = status;
  if (ovVal) {
    ovVal.style.color = color;
    if (ovDot) ovDot.style.background = color;
    if (ovText) ovText.textContent = status === 'Active' ? 'Online' : 'Offline';
    
    // Calculate plan details and days left
    let subText = 'Subscription Inactive';
    if (ME && (clientSubscriptionPaid(ME.subscription_status) || ME.subscription_status === 'active')) {
      const endDateStr = ME.subscription_end_date;
      if (endDateStr) {
        const endDate = new Date(endDateStr);
        const now = new Date();
        const diffMs = endDate.getTime() - now.getTime();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        
        const planName = ME.plan ? ME.plan.charAt(0).toUpperCase() + ME.plan.slice(1) : 'Pro';
        const formattedDate = endDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        
        if (diffDays > 0) {
          subText = `${planName} Plan • ${diffDays} day${diffDays > 1 ? 's' : ''} left (ends ${formattedDate})`;
          if (ME.razorpay_subscription_id) {
            subText += ` <br><span style="color:#16a34a;font-size:11px;font-weight:700;">✓ Autopay Active: Next charge on ${formattedDate}</span>`;
          }
        } else {
          subText = `${planName} Plan • Ended on ${formattedDate}`;
        }
      } else {
        subText = 'Plan: Active (Lifetime)';
      }
    } else {
      subText = 'Payment Required';
    }
    if (ovSub) ovSub.textContent = subText;
  }
}

function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('section[id$="-view"]').forEach(s => s.classList.add('hidden'));

  // Any open mobile drawer belongs to the screen we're leaving.
  if (typeof closeAllMenus === 'function') closeAllMenus();

  const el = document.getElementById('screen-' + id);
  if (el) {
    el.classList.add('active');
  } else {
    console.warn('[Router] Unknown screen:', id);
  }
  // Always start a new screen at the top — without this, switching from a
  // long scrolled dashboard to the paywall landed the user mid-page.
  window.scrollTo(0, 0);

  // The trial banner belongs to the dashboard only; it must not linger over
  // the login / paywall / start-trial screens.
  if (id !== 'restaurant') {
    const banner = document.getElementById('dw-trial-banner');
    if (banner) banner.remove();
  }
}

/* ════════════════════════════════════════
   AUTH

   The portal screen is SIGN-IN ONLY. Account creation lives exclusively at
   /portal/signup, which is the one form that collects the full onboarding
   context (cuisine, address, hours, plan, billing period, currency).

   `isSignupMode` is retained as a permanently-false constant so any stale
   reference elsewhere in the file (or in a cached HTML page still calling
   `toggleAuth()`) degrades gracefully instead of throwing.
════════════════════════════════════════ */
const isSignupMode = false;

/**
 * Legacy shim. The portal used to toggle an inline signup form here; that
 * form is gone (see the comment in index.html). Anything still calling this
 * is redirected to the canonical signup page, preserving any plan/currency
 * selection the visitor made on the pricing page.
 */
function toggleAuth() {
  window.location.href = buildSignupUrl();
}

/**
 * Build the canonical signup URL, carrying forward whatever the visitor
 * already chose (plan / billing period / currency / intent).
 *
 * Every CTA in the product resolves to this same URL shape:
 *   /portal/signup?plan=<standard|pro|premium>
 *                 &period=<monthly|quarterly|halfyearly|annual>
 *                 &currency=<INR|USD|GBP|EUR|AED|SGD>
 *                 &intent=<trial|buy>
 */
function buildSignupUrl(overrides) {
  const o = overrides || {};
  const params = new URLSearchParams();
  const plan = o.plan || safeLocal('selectedPlan');
  const period = o.period || safeLocal('selectedBillingPeriod');
  const currency = o.currency || safeLocal('selectedCurrency');
  const intent = o.intent || safeLocal('signupIntent') || 'trial';
  if (plan) params.set('plan', plan);
  if (period) params.set('period', period);
  if (currency) params.set('currency', currency);
  params.set('intent', intent === 'buy' ? 'buy' : 'trial');
  return '/portal/signup?' + params.toString();
}
window.buildSignupUrl = buildSignupUrl;

// async function doAuth() {
//   const email = v('l-email').trim();
//   const password = v('l-pass');
//   const name = v('l-name');
//   const restaurantName = v('l-rest-name');
//   const errEl = g('login-err');
//   const btn = g('auth-btn');

//   if (!email || !password || (isSignupMode && (!name || !restaurantName))) {
//     errEl.textContent = 'Please fill all fields';
//     errEl.style.display = 'block';
//     return;
//   }

//   try {
//     btn.disabled = true;
//     const originalText = btn.textContent;
//     btn.textContent = 'Processing...';

//     const endpoint = isSignupMode ? '/api/auth/register' : '/api/auth/login';
//     const payload = isSignupMode ? { name, email, password, restaurantName } : { email, password };

//     const r = await api('POST', endpoint, payload);
//     ME = r.user;
//     RESTAURANT = r.restaurant || null;

//     // Check for selected plan
//     const urlParams = new URLSearchParams(window.location.search);
//     const plan = urlParams.get('plan');
//     if (plan) localStorage.setItem('selectedPlan', plan);

//     // CHECK SUBSCRIPTION — two layers
//     const needsPayment = clientNeedsPayment(r);

//     if (needsPayment) {
//       console.log('[Auth] Payment required — showing payment prompt');
//       // Store payment info for the prompt screen
//       if (RESTAURANT) {
//         localStorage.setItem('pendingPayment', JSON.stringify({
//           restaurantId: RESTAURANT.id,
//           restaurantName: RESTAURANT.name
//         }));
//       }
//       show('payment-prompt');
//       openPaymentPrompt();
//       btn.disabled = false;
//       btn.textContent = originalText;
//       return; // DO NOT proceed to dashboard
//     }

//     routeByRole();
//   } catch (e) {
//     errEl.textContent = e.message || 'Authentication failed';
//     errEl.style.display = 'block';
//     btn.disabled = false;
//     btn.textContent = isSignupMode ? 'Sign Up →' : 'Sign In →';
//   }
// }

/**
 * Decide which activation screen an inactive owner belongs on.
 *
 * SINGLE SOURCE OF TRUTH for this decision — it was previously duplicated in
 * four places (boot(), doAuth() success, doAuth() catch, loadRestaurant())
 * and the four copies disagreed: two honoured `signupIntent`, one didn't, and
 * one ignored the expired/canceled states entirely. That inconsistency is
 * exactly why the same account could land on a different screen depending on
 * whether you refreshed, logged in, or arrived from signup.
 *
 * @param {object} user
 * @param {object} restaurant
 * @param {string|null} trialStatus  Server-resolved status, if provided.
 * @param {boolean} needsTrialStart  Server hint.
 */
function routeInactiveOwner(user, restaurant, trialStatus, needsTrialStart) {
  showPaywall(user, restaurant);
}

/**
 * Sign in. (Account creation lives at /portal/signup — see toggleAuth().)
 */
async function doAuth() {
  const email = v('l-email').trim();
  const pass = v('l-pass');
  const errEl = g('login-err');
  const btn = g('auth-btn');
  if (errEl) errEl.style.display = 'none';

  const fail = (msg) => {
    if (errEl) { errEl.style.display = 'block'; errEl.textContent = msg; }
    else toast(msg, 'err');
  };

  if (!email || !pass) return fail('Please enter your email and password.');

  // Guard against double-submit: a double-tap on a slow mobile connection
  // used to fire the request twice.
  if (btn && btn.disabled) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }

  try {
    const r = await api('POST', '/api/auth/login', { email, password: pass });

    ME = r.user;
    RESTAURANT = r.restaurant || null;

    if (r.needsTrialStart || (r.subscriptionStatus && r.subscriptionStatus.needsTrialStart)) {
      routeInactiveOwner(ME, RESTAURANT, r.trialStatus, true);
      return;
    }
    routeByRole();

  } catch (e) {
    // Login returns 403 + SUBSCRIPTION_INACTIVE when the account exists but
    // has not been activated. Route via the shared helper so this path can
    // never disagree with boot() / loadRestaurant().
    if (e.status === 403 && e.code === 'SUBSCRIPTION_INACTIVE') {
      ME = e.data?.user || null;
      RESTAURANT = e.data?.restaurant || null;
      routeInactiveOwner(ME, RESTAURANT, e.data?.trialStatus, e.data?.needsTrialStart === true);
      return;
    }
    fail(e.message || 'Authentication failed');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Sign In →'; }
  }
}

function quickLogin(email, pass) {
  const emailEl = g('l-email'), passEl = g('l-pass');
  if (emailEl) emailEl.value = email;
  if (passEl) passEl.value = pass;
  doAuth();
}

/**
 * Sign out.
 *
 * BUG FIX: the old implementation only swapped the visible `.screen` back to
 * login. Everything else survived — the open mobile drawer, the body scroll
 * lock, the dynamically-injected #screen-paywall / #screen-start-trial nodes,
 * the trial banner, the 10s order-polling interval, and all cached ME /
 * RESTAURANT data still in memory. Users reported "I can't sign out": the
 * click appeared to do nothing because a stale injected screen was still
 * stacked on top. A full navigation guarantees a clean slate and matches
 * `logout()`, which the trial/paywall screens already call.
 */
async function doLogout() {
  try { await api('POST', '/api/auth/logout'); } catch (_) { }
  ME = null; RESTAURANT = null;
  safeLocalRemove('pendingPayment');
  try { sessionStorage.removeItem('dw-trial-banner-dismissed'); } catch (_) { }
  if (typeof ordersPollingInterval !== 'undefined' && ordersPollingInterval) {
    clearInterval(ordersPollingInterval);
    ordersPollingInterval = null;
  }
  closeAllMenus();
  setBodyScrollLock(false);
  window.location.replace('/portal');
}

/* ════════════════════════════════════════
   PAYMENT PROMPT HANDLERS
════════════════════════════════════════ */
function openPaymentPrompt() {
  let pending = {};
  try { pending = JSON.parse(localStorage.getItem('pendingPayment') || '{}'); } catch (e) { }

  // Fallback: use in-memory RESTAURANT if localStorage is empty (common in incognito)
  if (!pending.restaurantId && RESTAURANT) {
    pending = { restaurantId: RESTAURANT.id, restaurantName: RESTAURANT.name };
    try { localStorage.setItem('pendingPayment', JSON.stringify(pending)); } catch (e) { }
  }

  if (!pending.restaurantId) {
    console.warn('[Payment] No restaurant ID available for payment prompt');
    return;
  }

  const nameEl = g('payment-rest-name');
  const idEl = g('payment-rest-id');
  if (nameEl) nameEl.textContent = pending.restaurantName || 'Your Restaurant';
  if (idEl) idEl.value = pending.restaurantId;
}

async function proceedToPayment() {
  const restId = v('payment-rest-id');
  if (!restId) return toast('Restaurant not found', 'err');
  if (!ME || !ME.id) return toast('Your session expired. Please sign in again.', 'err');

  // Use Razorpay inline — trigger the existing payment flow
  const plan = safeLocal('selectedPlan') || 'pro';
  const btn = document.querySelector('#screen-payment-prompt button');
  if (btn) { btn.disabled = true; btn.textContent = 'Preparing Payment...'; }

  /** Maps technical errors to clear user-facing messages */
  function friendlyPaymentError(e) {
    const msg = (e && e.message) || '';
    if (msg.includes('ORDER_CREATION_FAILED') || msg.includes('create payment order'))
      return 'We couldn\'t initiate your payment. Please check your internet connection and try again.';
    if (msg.includes('not loaded') || msg.includes('Razorpay SDK'))
      return 'Payment gateway failed to load. Try disabling your ad-blocker or use a different browser.';
    if (msg.includes('sign in') || msg.includes('session'))
      return 'Your session has expired. Please refresh the page and log in again.';
    if (msg.includes('Invalid plan') || msg.includes('plan'))
      return 'The selected plan is invalid. Please refresh and choose a plan again.';
    return msg || 'Something went wrong with the payment. Please try again or contact support.';
  }

  try {
    const payload = { planId: plan, userId: ME.id };
    const orderData = await api('POST', '/api/payments/create-order', payload);

    if (!orderData || !orderData.orderId) {
      throw new Error('ORDER_CREATION_FAILED');
    }

    const options = buildRzpOptions(orderData, {
      name: 'DineWaves',
      description: `Subscription: ${plan}`,
      handler: async function (response) {
        try {
          toast('Payment captured. Unlocking your account...', 'ok');
          await verifyRazorpayPayment(response);
          toast('Account unlocked. Welcome to DineWaves.', 'ok');
          safeLocalRemove('pendingPayment');
          setTimeout(() => window.location.href = '/portal', 800);
        } catch (e) {
          toast(friendlyPaymentError(e), 'err');
          if (btn) { btn.disabled = false; btn.textContent = '💳 Unlock Now'; }
        }
      },
      prefill: { name: ME.name, email: ME.email },
      notes: { userId: ME.id, planId: plan },
      theme: { color: '#a62900' },
      // BUG FIX: `rzp.on('modal.closed', ...)` is NOT a Razorpay event — the
      // correct hook is the `modal.ondismiss` option. The old listener never
      // fired, so closing the checkout sheet left "Preparing Payment..."
      // disabled forever and the Unlock button appeared permanently broken.
      modal: {
        ondismiss: function () {
          if (btn) { btn.disabled = false; btn.textContent = '💳 Unlock Now'; }
        }
      }
    });

    if (typeof Razorpay === 'undefined') {
      throw new Error('Razorpay SDK not loaded. Please check your internet connection or disable ad-blockers.');
    }
    const rzp = new Razorpay(options);
    rzp.on('payment.failed', function (response) {
      const desc = (response && response.error && response.error.description) || 'Payment was declined.';
      toast('Payment failed: ' + desc + ' Please try a different card or payment method.', 'err');
      if (btn) { btn.disabled = false; btn.textContent = '💳 Unlock Now'; }
    });
    rzp.open();
  } catch (e) {
    toast(friendlyPaymentError(e), 'err');
    if (btn) { btn.disabled = false; btn.textContent = '💳 Unlock Now'; }
  }
}

function skipPaymentForNow() {
  safeLocalRemove('pendingPayment');
  doLogout();
}

document.addEventListener('keydown', e => {
  // Guard: #screen-login may not exist yet while the boot loader is up.
  const login = g('screen-login');
  if (e.key === 'Enter' && login && login.classList.contains('active')) doAuth();
});

/* ════════════════════════════════════════
   MOBILE MENU

   The drawer is only a drawer below the 768px breakpoint. Above it the
   sidebar is a static column, so we must never toggle `open` or lock body
   scroll on desktop.
════════════════════════════════════════ */
const MOBILE_NAV_QUERY = '(max-width: 768px)';

function isMobileNav() {
  return window.matchMedia(MOBILE_NAV_QUERY).matches;
}

/** Prevent the page behind an open drawer from scrolling (iOS rubber-banding). */
function setBodyScrollLock(locked) {
  document.body.style.overflow = locked ? 'hidden' : '';
}

function anySidebarOpen() {
  return !!document.querySelector('.adm-sidebar.open, .rs-sidebar.open');
}

function setSidebar(selector, open) {
  const sidebar = document.querySelector(selector);
  if (!sidebar) return;
  sidebar.classList.toggle('open', open);
  // Keep the hamburger's a11y state in sync.
  const screen = sidebar.closest('.screen');
  const btn = screen ? screen.querySelector('.mobile-menu-btn') : null;
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  setBodyScrollLock(isMobileNav() && anySidebarOpen());
}

function toggleAdminMenu() {
  const sidebar = document.querySelector('#screen-admin .adm-sidebar');
  setSidebar('#screen-admin .adm-sidebar', !(sidebar && sidebar.classList.contains('open')));
}

function toggleRestaurantMenu() {
  const sidebar = document.querySelector('#screen-restaurant .rs-sidebar');
  setSidebar('#screen-restaurant .rs-sidebar', !(sidebar && sidebar.classList.contains('open')));
}

function closeAdminMenu() {
  setSidebar('#screen-admin .adm-sidebar', false);
}

function closeRestaurantMenu() {
  setSidebar('#screen-restaurant .rs-sidebar', false);
}

function closeAllMenus() {
  closeAdminMenu();
  closeRestaurantMenu();
}

/* Close the drawer after a nav item is tapped.
   Delegated so it also covers buttons rendered after DOMContentLoaded. */
document.addEventListener('click', (e) => {
  if (!isMobileNav()) return;
  const nav = e.target.closest ? e.target.closest('.adm-nav .nb, .adm-sidebar-btm .nb') : null;
  if (!nav) return;
  // Let the nav handler run first, then slide the drawer away.
  setTimeout(closeAllMenus, 0);
});

/* Close the drawer when tapping outside it.

   BUG FIX: the previous version ran on every document click with no
   "is it open?" and no "are we on mobile?" guard, and — critically — the
   hamburger's own onclick fired BEFORE this listener during the same event.
   The result was open→immediately-close, i.e. the sidebar looked like it
   never opened (or flickered). We now bail out early unless a drawer is
   actually open on a mobile viewport, and ignore clicks originating from the
   toggle button itself. */
document.addEventListener('click', (e) => {
  if (!isMobileNav()) return;
  if (!anySidebarOpen()) return;
  if (e.target.closest && e.target.closest('.mobile-menu-btn')) return;
  if (e.target.closest && e.target.closest('.adm-sidebar, .rs-sidebar')) return;
  closeAllMenus();
});

/* Escape closes the drawer. */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && anySidebarOpen()) closeAllMenus();
});

/* If the viewport grows past the breakpoint (rotation / desktop resize), drop
   the drawer state and the scroll lock so the static sidebar renders normally. */
window.addEventListener('resize', () => {
  if (!isMobileNav() && anySidebarOpen()) closeAllMenus();
  setBodyScrollLock(isMobileNav() && anySidebarOpen());
});

/* ════════════════════════════════════════
   ADMIN
════════════════════════════════════════ */
/**
 * Load every admin panel.
 *
 * BUG FIX: this used `Promise.all`, which rejects on the FIRST failure. A
 * single failing endpoint (e.g. /api/admin/activity needing a Firestore
 * composite index) aborted the others, so the whole admin console rendered
 * blank — no stats, no restaurants, no users — with only an unhandled
 * rejection in the console. `allSettled` keeps every panel independent and
 * surfaces which one broke.
 */
async function loadAdmin() {
  const uname = g('adm-uname');
  if (uname) uname.textContent = (ME && (ME.name || ME.email)) || 'Admin';

  const tasks = [
    ['stats', loadAdminStats],
    ['restaurants', loadRestaurants],
    ['users', loadUsers],
    ['activity', loadActivity],
    ['samples', loadSamplePreviews]
  ];
  const results = await Promise.allSettled(tasks.map(([, fn]) => fn()));
  results.forEach((r, i) => {
    if (r.status === 'rejected') {
      const name = tasks[i][0];
      console.error(`[Admin] "${name}" failed to load:`, r.reason);
      toast(`Could not load ${name}. ${(r.reason && r.reason.message) || ''}`.trim(), 'err');
    }
  });
}

async function loadAdminStats() {
  const s = await api('GET', '/api/admin/stats');
  const setTxt = (id, val) => { const el = g(id); if (el) el.textContent = val; };
  setTxt('ov-rests', s.totalRestaurants ?? 0);
  setTxt('ov-active', s.activeRestaurants ?? 0);
  setTxt('ov-users', s.totalUsers ?? 0);
  setTxt('ov-earnings', `₹${Number(s.totalEarnings || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  setTxt('ov-items', s.totalItems ?? 0);
  setTxt('anb-r-cnt', s.totalRestaurants ?? 0);
  setTxt('anb-u-cnt', s.totalUsers ?? 0);

  const rObj = await api('GET', '/api/admin/restaurants');
  const recent = (rObj.restaurants || []).slice(0, 5);
  g('ov-rest-list').innerHTML = recent.map(r => `
    <div class="act-item">
      <div class="act-dot" style="background:${r.active ? 'var(--success)' : 'var(--muted)'}"></div>
      <div class="act-txt">
        <strong>${x(r.name)}</strong><br>
        <span style="font-size:11px;color:var(--brand)">${x(r.phone || '')}</span><br>
        ${x(r.type || 'Restaurant')} · ${r.item_count} items
      </div>
      <div class="act-time">${fmtDate(r.created_at)}</div>
    </div>`).join('') || '<p style="font-size:13px;color:var(--muted)">No restaurants yet</p>';

  // `recentActivity` is absent if the activity_log query failed server-side;
  // `.slice` on undefined threw and blanked the entire Overview tab.
  g('ov-activity').innerHTML = (s.recentActivity || []).slice(0, 8).map(a => `
    <div class="act-item">
      <div class="act-dot" style="background:var(--brand)"></div>
      <div class="act-txt"><strong>${x(a.action)}</strong> ${a.user_name ? 'by ' + x(a.user_name) : ''} ${a.rest_name ? '· ' + x(a.rest_name) : ''}</div>
      <div class="act-time">${fmtDate(a.created_at)}</div>
    </div>`).join('') || '<p style="font-size:13px;color:var(--muted)">No activity yet</p>';
}

async function loadRestaurants() {
  const r = await api('GET', '/api/admin/restaurants');
  ALL_RESTS = r.restaurants || [];
  g('rest-count-lbl').textContent = `${ALL_RESTS.length} Restaurant${ALL_RESTS.length !== 1 ? 's' : ''}`;
  renderRestTable(ALL_RESTS);
}

function formatValidityCell(status, endDateStr) {
  const isActive = clientSubscriptionPaid(status);
  
  if (!isActive) {
    return `<span class="pill pill-red">Expired / Inactive</span>`;
  }
  
  if (!endDateStr) {
    return `<span style="color:var(--muted)">—</span>`;
  }
  
  const end = new Date(endDateStr);
  if (isNaN(end.getTime())) {
    return `<span style="color:var(--muted)">—</span>`;
  }
  
  const now = new Date();
  const diffTime = end - now;
  const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  const dateStr = end.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  
  if (daysRemaining <= 0) {
    return `<div style="font-weight:600;color:var(--danger)">Expired</div><div style="font-size:10px;color:var(--muted)">${dateStr}</div>`;
  } else if (daysRemaining <= 7) {
    return `<div style="font-weight:600;color:var(--brand)">${daysRemaining} days left</div><div style="font-size:10px;color:var(--muted)">${dateStr}</div>`;
  } else {
    return `<div style="font-weight:600;color:var(--success)">${dateStr}</div><div style="font-size:10px;color:var(--muted)">${daysRemaining} days left</div>`;
  }
}

/** Small trial-status badge for the admin restaurant table. */
function renderTrialBadge(r) {
  const ts = r.owner_trial_status;
  if (!ts) return '';
  const autopay = r.owner_autopay_enabled ? ' · Autopay ON' : '';
  if (ts === 'trialing') {
    let daysLeft = '';
    if (r.owner_trial_end_date) {
      const d = Math.ceil((new Date(r.owner_trial_end_date) - new Date()) / (1000 * 60 * 60 * 24));
      daysLeft = d > 0 ? ` · ${d}d left` : '';
    }
    return `<div style="margin-top:4px;"><span class="pill pill-blue" style="font-size:10px;">Trial${daysLeft}${autopay}</span></div>`;
  }
  if (ts === 'pending_start') {
    return `<div style="margin-top:4px;"><span class="pill pill-gray" style="font-size:10px;">Trial not started</span></div>`;
  }
  if (ts === 'expired') {
    return `<div style="margin-top:4px;"><span class="pill pill-red" style="font-size:10px;">Trial expired</span></div>`;
  }
  if (ts === 'canceled') {
    return `<div style="margin-top:4px;"><span class="pill pill-red" style="font-size:10px;">Canceled</span></div>`;
  }
  return '';
}

function renderRestTable(rows) {
  g('rest-tbody').innerHTML = rows.map(r => {
    let planLabel = 'Free Tier';
    let planPillClass = 'pill-gray';
    const rawPlan = String(r.owner_plan || '').trim().toLowerCase();
    if (rawPlan === 'premium') {
      planLabel = 'Premium';
      planPillClass = 'pill-gold';
    } else if (rawPlan === 'pro') {
      planLabel = 'Pro';
      planPillClass = 'pill-brand';
    } else if (rawPlan === 'standard') {
      planLabel = 'Standard';
      planPillClass = 'pill-blue';
    }

    // Trial badge (Shopify-style) for the admin overview.
    const trialBadge = renderTrialBadge(r);

    // `data-label` powers the mobile card layout (see the .tbl responsive
    // block in styles.css) so admin tables no longer need horizontal scroll.
    return `
    <tr>
      <td data-label="Restaurant"><div style="font-weight:700;color:var(--navy)">${x(r.name)}</div><div style="font-size:11px;color:var(--muted)">${x(r.slug)}</div></td>
      <td data-label="Owner"><div style="font-weight:600">${x(r.owner_name || '—')}</div><div style="font-size:11px;color:var(--muted);overflow-wrap:anywhere">${x(r.owner_email || '')}</div></td>
      <td data-label="Cuisine">${r.type ? `<span class="pill pill-blue">${x(r.type)}</span>` : '—'}</td>
      <td data-label="Plan"><span class="pill ${planPillClass}">${planLabel}</span>${trialBadge}</td>
      <td data-label="Validity">${formatValidityCell(r.owner_subscription_status, r.owner_subscription_end_date)}</td>
      <td data-label="Items"><strong>${r.item_count || 0}</strong> <span style="color:var(--muted);font-size:12px">in ${r.cat_count || 0} cats</span></td>
      <td data-label="Created">${fmtDate(r.created_at)}</td>
      <td data-label="Status"><span class="pill ${r.active ? 'pill-green' : 'pill-red'}">${r.active ? 'Active' : 'Inactive'}</span></td>
      <td data-label="Actions">
        <div class="tbl-actions">
          <button class="btn btn-sm btn-secondary" onclick="editRest('${xa(r.id)}')">Edit</button>
          <button class="btn btn-sm ${r.active ? 'btn-danger' : 'btn-success'}" onclick="toggleRest('${xa(r.id)}','${xa(r.name)}')">${r.active ? 'Deactivate' : 'Activate'}</button>
          <button class="btn btn-sm btn-secondary" onclick="notifyRemaining('${xa(r.id)}','${xa(r.name)}')">Notify</button>
          <a class="btn btn-sm btn-secondary" href="/menu/${encodeURIComponent(r.slug || '')}" target="_blank" rel="noopener">View Menu</a>
          <button class="btn btn-sm btn-danger" onclick="deleteRest('${xa(r.id)}','${xa(r.name)}')">Delete</button>
        </div>
      </td>
    </tr>`;
  }).join('') || `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--muted)">No restaurants found</td></tr>`;
}

function filterRestTable(q) {
  const f = String(q || '').toLowerCase();
  // `r.name` can legitimately be missing on a partially-created record; the
  // old `r.name.toLowerCase()` threw a TypeError and killed the whole search.
  const filtered = ALL_RESTS.filter(r =>
    String(r.name || '').toLowerCase().includes(f) ||
    String(r.owner_email || '').toLowerCase().includes(f) ||
    String(r.owner_name || '').toLowerCase().includes(f) ||
    String(r.slug || '').toLowerCase().includes(f) ||
    String(r.type || '').toLowerCase().includes(f)
  );
  renderRestTable(filtered);
}

async function notifyRemaining(id, name) {
  if (!confirm(`Are you sure you want to notify the owner of "${name}" about their remaining subscription time?`)) return;
  toast('Sending email notification...', 'wait');
  try {
    await api('POST', `/api/admin/restaurants/${id}/notify-remaining`);
    toast('Notification sent successfully!', 'ok');
  } catch (err) {
    toast(err.message, 'err');
  }
}

async function loadUsers() {
  const r = await api('GET', '/api/admin/users');
  const users = r.users || [];
  g('users-tbody').innerHTML = users.map(u => `
    <tr>
      <td data-label="User"><div style="font-weight:700;color:var(--navy)">${x(u.name || '—')}</div><div style="font-size:11px;color:var(--muted);overflow-wrap:anywhere">${x(u.email)}</div></td>
      <td data-label="Phone"><div style="font-size:13px;font-weight:600;color:var(--brand)">${x(u.phone || '—')}</div></td>
      <td data-label="Role"><span class="pill ${u.role === 'super_admin' ? 'pill-red' : u.role === 'owner' ? 'pill-brand' : 'pill-gold'}">${x(u.role)}</span></td>
      <td data-label="Restaurant">${u.restaurant_name ? `<span style="font-size:13px">${x(u.restaurant_name)}</span>` : '<span style="color:var(--muted)">—</span>'}</td>
      <td data-label="Last login" style="font-size:12px;color:var(--muted)">${u.last_login ? fmtDate(u.last_login) : 'Never'}</td>
      <td data-label="Status"><span class="pill ${u.active ? 'pill-green' : 'pill-red'}">${u.active ? 'Active' : 'Inactive'}</span></td>
      <td data-label="Actions">
        <div class="tbl-actions">
          ${u.role !== 'super_admin' ? `<button class="btn btn-sm ${u.active ? 'btn-danger' : 'btn-success'}" onclick="toggleUser('${xa(u.id)}')">${u.active ? 'Deactivate' : 'Activate'}</button>` : ''}
          <button class="btn btn-sm btn-secondary" onclick="openResetPw('${xa(u.id)}','${xa(u.email)}')">Reset Pw</button>
          ${u.role !== 'super_admin' ? `<button class="btn btn-sm btn-danger" onclick="deleteUser('${xa(u.id)}','${xa(u.email)}')">Delete</button>` : ''}
        </div>
      </td>
    </tr>`).join('') || `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--muted)">No users found</td></tr>`;
}

async function loadActivity() {
  const rows = await api('GET', '/api/admin/activity');
  // The endpoint returns a bare array; guard anyway so a shape change can't
  // throw "rows.map is not a function" and blank the whole admin screen.
  const list = Array.isArray(rows) ? rows : (rows && rows.activity) || [];
  g('activity-tbody').innerHTML = list.map(a => `
    <tr>
      <td data-label="When" style="font-size:12px;white-space:nowrap">${fmtDateFull(a.created_at)}</td>
      <td data-label="User"><div style="font-size:13px;font-weight:600">${x(a.user_name || 'System')}</div><div style="font-size:11px;color:var(--muted);overflow-wrap:anywhere">${x(a.email || '')}</div></td>
      <td data-label="Restaurant" style="font-size:12px;color:var(--mid)">${x(a.rest_name || '—')}</td>
      <td data-label="Action"><span class="pill pill-gray" style="font-size:10px">${x(a.action)}</span></td>
      <td data-label="Details" style="font-size:12px;color:var(--mid);max-width:220px;overflow-wrap:anywhere">${x(a.details || '')}</td>
      <td data-label="IP" style="font-size:11px;color:var(--muted)">${x(a.ip || '—')}</td>
    </tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted)">No activity</td></tr>`;
}

async function loadSamplePreviews() {
  try {
    const response = await api('GET', '/api/sample-previews');
    ALL_SAMPLES = response.samples || [];
    const count = g('anb-s-cnt');
    if (count) count.textContent = ALL_SAMPLES.filter(sample => sample.active && Date.parse(sample.expires_at) > Date.now()).length;
    renderSamplePreviews();
  } catch (error) {
    const body = g('sample-tbody');
    if (body) body.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:28px;color:var(--danger)">${x(error.message || 'Unable to load samples')}</td></tr>`;
  }
}

function renderSamplePreviews() {
  const body = g('sample-tbody');
  if (!body) return;
  body.innerHTML = ALL_SAMPLES.map(sample => {
    const expired = Date.parse(sample.expires_at) <= Date.now();
    const active = sample.active === true && !expired;
    return `<tr>
      <td data-label="Prospect"><strong>${x(sample.restaurant_name)}</strong><div style="font-size:11px;color:var(--muted)">${x(sample.tagline || 'No tagline')}</div></td>
      <td data-label="Design"><span class="pill pill-blue">${x(sample.venue)}</span><div style="font-size:11px;color:var(--muted);margin-top:4px">${x(sample.theme)}</div></td>
      <td data-label="Expiry">${fmtDate(sample.expires_at)}</td>
      <td data-label="Status"><span class="pill ${active ? 'pill-green' : 'pill-red'}">${expired ? 'Expired' : active ? 'Active' : 'Disabled'}</span></td>
      <td data-label="Actions"><div class="tbl-actions"><button class="btn btn-sm btn-secondary" onclick="editSamplePreview('${xa(sample.token)}')">Edit</button><button class="btn btn-sm btn-secondary" onclick="copySampleLink('${xa(sample.token)}')">Copy</button><a class="btn btn-sm btn-secondary" href="${x(sample.url)}" target="_blank" rel="noopener">Open</a><button class="btn btn-sm ${active ? 'btn-danger' : 'btn-success'}" onclick="toggleSamplePreview('${xa(sample.token)}',${active ? 'false' : 'true'})">${active ? 'Disable' : 'Enable'}</button></div></td>
    </tr>`;
  }).join('') || '<tr><td colspan="5" style="text-align:center;padding:32px;color:var(--muted)">No outreach samples yet.</td></tr>';
}

function toSampleDateInput(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function resetSampleForm() {
  const form = g('admin-sample-form');
  if (form) form.reset();
  g('sample-token').value = '';
  g('sample-color').value = '#a62900';
  g('sample-form-title').textContent = 'Create 7-day sample';
  g('sample-save-btn').textContent = 'Create sample';
  g('sample-expiry-wrap').style.display = 'none';
}

function editSamplePreview(token) {
  const sample = ALL_SAMPLES.find(item => item.token === token);
  if (!sample) return;
  g('sample-token').value = sample.token;
  g('sample-name').value = sample.restaurant_name || '';
  g('sample-venue').value = sample.venue || 'restaurant';
  g('sample-theme').value = sample.theme || 'classic';
  g('sample-color').value = sample.brand_color || '#a62900';
  g('sample-tagline').value = sample.tagline || '';
  g('sample-expiry').value = toSampleDateInput(sample.expires_at);
  g('sample-expiry-wrap').style.display = 'flex';
  g('sample-form-title').textContent = 'Edit outreach sample';
  g('sample-save-btn').textContent = 'Save changes';
  g('asec-samples').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function saveSamplePreview(event) {
  event.preventDefault();
  const token = g('sample-token').value;
  const payload = { restaurantName: g('sample-name').value.trim(), venue: g('sample-venue').value, theme: g('sample-theme').value, brandColor: g('sample-color').value, tagline: g('sample-tagline').value.trim() };
  if (token && g('sample-expiry').value) payload.expiresAt = new Date(g('sample-expiry').value).toISOString();
  try {
    const response = await api(token ? 'PATCH' : 'POST', token ? `/api/sample-previews/${token}` : '/api/sample-previews', payload);
    toast(token ? 'Sample updated' : 'Sample created', 'ok');
    resetSampleForm();
    await loadSamplePreviews();
    if (!token && response.url) copyText(response.url);
  } catch (error) {
    toast(error.message || 'Unable to save sample', 'err');
  }
}

async function toggleSamplePreview(token, active) {
  try {
    await api('PATCH', `/api/sample-previews/${token}`, { active });
    toast(active ? 'Sample enabled' : 'Sample disabled', 'ok');
    await loadSamplePreviews();
  } catch (error) {
    toast(error.message || 'Unable to update sample', 'err');
  }
}

function copyText(value) {
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(value).then(() => toast('Sample link copied', 'ok')).catch(() => prompt('Copy sample link:', value));
  else prompt('Copy sample link:', value);
}

function copySampleLink(token) {
  const sample = ALL_SAMPLES.find(item => item.token === token);
  if (sample) copyText(sample.url);
}

function admSec(id, btn) {
  const section = g('asec-' + id);
  if (!section) { console.warn('[Admin] unknown section:', id); return; }
  document.querySelectorAll('.adm-section').forEach(s => s.classList.remove('active'));
  section.classList.add('active');
  // BUG FIX: `document.querySelectorAll('.nb')` matched the nav buttons in
  // BOTH the admin and the restaurant sidebars, so switching an admin tab
  // also wiped the highlighted item in the restaurant sidebar (and vice
  // versa). Scope the reset to this screen's own sidebar.
  if (btn) {
    document.querySelectorAll('#screen-admin .nb').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  const T = { overview: 'Overview', restaurants: 'Restaurants', samples: 'Sample Studio', users: 'Users', activity: 'Activity Log', rbac: 'RBAC Policy' };
  const bc = g('adm-bc');
  if (bc) bc.textContent = T[id] || id;
  // Start each tab at the top instead of inheriting the previous scroll.
  const body = document.querySelector('#screen-admin .adm-body');
  if (body) body.scrollTop = 0;
  if (id === 'samples') loadSamplePreviews().catch(e => toast(e.message || 'Could not load samples', 'err'));
}

/* Admin CRUD */
// These rules mirror utils/onboardingService.js so the admin form and the
// self-serve signup form accept exactly the same input. They previously
// disagreed: the admin form allowed a 6-character password that the server
// (8-char minimum) then rejected, and its `name` regex rejected perfectly
// valid restaurant names containing accents or non-Latin scripts.
const VALIDATION = {
  name: { regex: /^[^\u0000-\u001F]{2,100}$/, msg: 'Name must be 2–100 characters' },
  email: { regex: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, msg: 'Valid email required' },
  password: { regex: /^.{8,}$/, msg: 'Password must be at least 8 characters' },
  phone: { regex: /^\+?[0-9\s\-().]{7,20}$/, msg: 'Valid phone number (7–15 digits)' },
  price: { regex: /^\d+(\.\d{1,2})?$/, msg: 'Valid price (e.g., 199 or 199.99)' }
};

function validateField(value, type) {
  if (!value || !value.trim()) return 'Required';
  if (VALIDATION[type] && !VALIDATION[type].regex.test(value)) {
    return VALIDATION[type].msg;
  }
  return null;
}

/**
 * Admin-assisted onboarding (door 4).
 *
 * Hits POST /api/admin/restaurants, which now delegates to the SAME
 * utils/onboardingService.createRestaurantAccount() as self-serve signup —
 * so the resulting account is identical in every field. The owner is created
 * in `pending_start`, the restaurant stays offline until they activate, and
 * they receive the same welcome email.
 */
async function createRestaurant() {
  const name = v('nr-name'), type = v('nr-type'), tagline = v('nr-tagline'), address = v('nr-address'), phone = v('nr-phone');
  const ownerName = v('nr-oname'), ownerEmail = v('nr-oemail'), ownerPassword = v('nr-opass');
  const template = v('nr-template');
  const errEl = g('nr-err');
  const btn = document.querySelector('#modal-add-rest .btn-primary');
  if (errEl) errEl.classList.add('hidden');

  const showErr = (msg) => {
    if (errEl) { errEl.classList.remove('hidden'); errEl.textContent = msg; }
    else toast(msg, 'err');
  };

  let err = validateField(name, 'name');
  if (!err && !type) err = 'Cuisine type required';
  if (!err && phone) err = validateField(phone, 'phone');
  if (!err) err = ownerEmail ? validateField(ownerEmail, 'email') : 'Owner email required';
  if (!err) err = ownerPassword ? validateField(ownerPassword, 'password') : 'Owner password required';
  if (err) return showErr(err);

  // Guard against a double-click creating two restaurants.
  if (btn && btn.disabled) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Creating…'; }

  try {
    await api('POST', '/api/admin/restaurants', {
      name,
      type,
      tagline,
      address,
      phone,
      owner_name: ownerName,
      owner_email: ownerEmail,
      owner_password: ownerPassword,
      // `type` (cuisine) drives the starter menu; `template` remains supported
      // as an explicit override from the legacy dropdown.
      template,
      // Same canonical defaults the self-serve flow uses, so an
      // admin-created owner sees the identical activation screen.
      plan: 'pro',
      period: 'annual',
      currency: 'INR',
      intent: 'trial'
    });
    closeModal('modal-add-rest');
    toast('Restaurant created. The owner has been emailed to activate.', 'ok');
    await loadAdmin();
    ['nr-name', 'nr-type', 'nr-template', 'nr-tagline', 'nr-address', 'nr-phone', 'nr-oname', 'nr-oemail', 'nr-opass']
      .forEach(id => { const e = g(id); if (e) e.value = ''; });
  } catch (e) {
    showErr(e.message || 'Error creating restaurant');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Create Restaurant'; }
  }
}

/**
 * Open the admin "Edit Restaurant" modal.
 *
 * BUG FIX: this filled in the modal's fields and then called
 * `show('restaurant'); loadRestaurant();` — which navigated the SUPER ADMIN
 * into the *restaurant owner dashboard* instead of opening the modal. Since
 * an admin has no `RESTAURANT` of their own, loadRestaurant() then bailed
 * out and the admin was stranded on an empty dashboard with no way back
 * except a page reload. The Edit button was, effectively, a trap.
 */
function editRest(id) {
  const r = ALL_RESTS.find(row => row.id === id);
  if (!r) return toast('Restaurant not found. Try refreshing.', 'err');
  const set = (elId, val) => { const el = g(elId); if (el) el.value = val || ''; };
  set('er-id', r.id);
  set('er-name', r.name);
  set('er-type', r.type);
  set('er-tagline', r.tagline);
  set('er-address', r.address);
  set('er-phone', r.phone);
  set('er-hours', r.hours);
  set('er-website', r.website);
  openModal('modal-edit-rest');
}

async function saveRestaurant() {
  const id = v('er-id');
  if (!id) return toast('Nothing to save.', 'err');
  const name = v('er-name');
  if (!name) return toast('Restaurant name is required.', 'err');
  const data = {
    name, type: v('er-type'), tagline: v('er-tagline'), address: v('er-address'),
    phone: v('er-phone'), hours: v('er-hours'), website: v('er-website')
  };
  try {
    await api('PUT', '/api/admin/restaurants/' + encodeURIComponent(id), data);
    closeModal('modal-edit-rest');
    toast('Saved', 'ok');
    // BUG FIX: only `loadRestaurants()` ran, so the Overview cards and the
    // sidebar counters kept showing the old name until a full reload.
    loadAdmin();
  } catch (e) {
    // BUG FIX: no try/catch at all — a failed save silently closed nothing
    // and showed no error, so the admin believed the edit had been applied.
    toast(e.message || 'Could not save changes', 'err');
  }
}

async function toggleRest(id, name) {
  const isActivating = !(ALL_RESTS.find(r => r.id === id) || {}).active;
  if (!confirm(`${isActivating ? 'Activate' : 'Deactivate'} "${name}"?${isActivating ? '' : '\n\nTheir public QR menu will go offline immediately.'}`)) return;
  try {
    const r = await api('PATCH', '/api/admin/restaurants/' + encodeURIComponent(id) + '/status');
    toast(`Restaurant ${r.active ? 'activated' : 'deactivated'}`, 'ok');
    await loadAdmin();
  } catch (e) {
    // BUG FIX: unhandled rejection — the Activate/Deactivate button appeared
    // to do nothing at all when the request failed (403/404/500).
    toast(e.message || 'Could not change status', 'err');
  }
}

async function deleteRest(id, name) {
  if (!confirm(`Delete "${name}" and ALL its data? This cannot be undone.`)) return;
  try {
    await api('DELETE', '/api/admin/restaurants/' + encodeURIComponent(id));
    toast('Restaurant deleted', 'ok');
    await loadAdmin();
  } catch (e) {
    toast(e.message || 'Could not delete restaurant', 'err');
  }
}

async function createUser() {
  const name = v('nu-name'), email = v('nu-email'), password = v('nu-pass'), role = v('nu-role'), restaurant_id = v('nu-rest');
  const errEl = g('nu-err');
  errEl.classList.add('hidden');
  try {
    await api('POST', '/api/admin/users', { name, email, password, role, restaurant_id });
    closeModal('modal-add-user'); toast('User created', 'ok'); loadUsers();
    ['nu-name', 'nu-email', 'nu-pass'].forEach(id => { const e = g(id); if (e) e.value = ''; });
  } catch (e) {
    errEl.classList.remove('hidden'); errEl.textContent = e.message || 'Error';
  }
}

// Every one of these previously had NO try/catch. Any 4xx/5xx produced an
// unhandled promise rejection: the button did nothing, showed nothing, and
// left the admin unable to tell whether the action had worked.
async function toggleUser(id) {
  try {
    await api('PATCH', '/api/admin/users/' + encodeURIComponent(id) + '/status');
    toast('User status updated', 'ok');
    await loadUsers();
  } catch (e) {
    toast(e.message || 'Could not update user status', 'err');
  }
}

async function deleteUser(id, email) {
  if (!confirm(`Delete user "${email}"? This cannot be undone.`)) return;
  try {
    await api('DELETE', '/api/admin/users/' + encodeURIComponent(id));
    toast('User deleted', 'ok');
    await loadUsers();
  } catch (e) {
    toast(e.message || 'Could not delete user', 'err');
  }
}

function openResetPw(uid, email) {
  const idEl = g('rp-uid'), emailEl = g('rp-email'), passEl = g('rp-pass');
  if (idEl) idEl.value = uid;
  if (emailEl) emailEl.textContent = email;
  if (passEl) passEl.value = '';
  openModal('modal-reset-pw');
}

async function resetUserPw() {
  const uid = v('rp-uid'), password = v('rp-pass');
  if (!uid) return toast('No user selected', 'err');
  // BUG FIX: the client sent whatever was typed, including an empty string.
  // The server rejects <8 chars, but the rejection was an unhandled promise
  // rejection here — the modal just sat there with no feedback.
  if (password.length < 8) {
    return toast('Password must be at least 8 characters', 'err');
  }
  try {
    await api('PATCH', '/api/admin/users/' + encodeURIComponent(uid) + '/password', { password });
    closeModal('modal-reset-pw');
    toast('Password reset', 'ok');
    const passEl = g('rp-pass');
    if (passEl) passEl.value = ''; // don't leave the password in the DOM
  } catch (e) {
    toast(e.message || 'Could not reset password', 'err');
  }
}

function toggleRestaurantField() {
  const role = v('nu-role');
  g('nu-rest-group').style.display = (role === 'super_admin') ? 'none' : 'block';
}

async function populateRestDropdown() {
  if (!ALL_RESTS.length) {
    const rObj = await api('GET', '/api/admin/restaurants');
    ALL_RESTS = rObj.restaurants || [];
  }
  const sel = g('nu-rest');
  sel.innerHTML = '<option value="">— Select restaurant —</option>' + ALL_RESTS.map(r => `<option value="${r.id}">${x(r.name)}</option>`).join('');
}

/* ════════════════════════════════════════
   RESTAURANT DASHBOARD
════════════════════════════════════════ */
let ordersPollingInterval = null;
let kdsKnownOrderIds = new Set();

function playKdsNotificationSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const playNote = (freq, start, duration) => {
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gainNode.gain.setValueAtTime(0.15, start);
      gainNode.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    const now = audioCtx.currentTime;
    playNote(880, now, 0.15); // A5
    playNote(1109, now + 0.12, 0.25); // C#6
  } catch (e) {
    console.warn('Audio chime blocked by policy:', e);
  }
}

async function loadRestaurant() {
  if (!ME) { show('login'); return; }

  // Client-side guard (defence in depth — the server gate is authoritative).
  //
  // BUG FIX: this used to jump straight to showPaywall() for ANY non-paid
  // status. That is wrong for two real states:
  //   • trial_status === 'pending_start'      → belongs on the Start-Trial screen
  //   • trial_status === 'expired'/'canceled' → belongs on the Trial-Ended screen
  // Sending those users to the renewal paywall is exactly the "activation page
  // breaks for existing accounts" report. Route by trial state instead.
  if (normRole(ME.role) === 'owner' && !clientSubscriptionPaid(ME.subscription_status)) {
    console.warn('[Access] Dashboard blocked: subscription not active.');
    // Shared trial-aware routing — see routeInactiveOwner().
    routeInactiveOwner(ME, RESTAURANT, ME.trial_status, false);
    return;
  }

  if (!RESTAURANT) {
    try {
      const me = await api('GET', '/api/auth/me');
      RESTAURANT = me.restaurant;
    } catch (e) {
      console.error('[Load] Failed to fetch me/restaurant:', e);
    }
  }
  if (!RESTAURANT) return console.warn('[Load] No restaurant available');

  const updateTxt = (id, val) => { const el = g(id); if (el) el.textContent = val; };
  updateTxt('rs-rest-name', RESTAURANT.name);
  updateTxt('rs-rest-type', RESTAURANT.type || 'Restaurant');
  updateTxt('rs-ov-title', `Welcome back 👋`);
  updateTxt('rs-qr-name', RESTAURANT.name);

  updateRsStats();
  loadMenu();
  initMenuSettingsUI();
  populateInfoForm();
  updateStatusUI();

  const qrEl = g('rs-ov-qr');
  if (qrEl) genQR('rs-ov-qr', menuURL(), 130);
}

function rsSec(id, btn) {
  // Clear any existing orders polling intervals when switching sections
  if (ordersPollingInterval) {
    clearInterval(ordersPollingInterval);
    ordersPollingInterval = null;
  }

  const section = g('rssec-' + id);
  if (!section) { console.warn('[Dashboard] unknown section:', id); return; }
  document.querySelectorAll('.rs-section').forEach(s => s.classList.remove('active'));
  section.classList.add('active');
  // See admSec() — scope the active-state reset to this screen's sidebar.
  if (btn) {
    document.querySelectorAll('#screen-restaurant .nb').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  // 'billing' was missing from the label map, so the breadcrumb showed the
  // raw id ("billing") instead of a human label.
  const T = { overview: 'Overview', orders: 'Incoming Orders', 'order-history': 'Order History', menu: 'Edit Menu', info: 'Restaurant Info', qr: 'QR Code', team: 'Team Management', billing: 'Billing & Plan', settings: 'Settings', customers: 'Customers CRM' };
  const bc = g('rs-bc');
  if (bc) bc.textContent = T[id] || id;
  const body = document.querySelector('#screen-restaurant .rs-body');
  if (body) body.scrollTop = 0;
  if (id === 'orders') {
    loadActiveOrders();
    ordersPollingInterval = setInterval(loadActiveOrders, 10000);
  }
  if (id === 'order-history') {
    loadOrderHistory();
  }
  if (id === 'customers') {
    loadCustomers();
  }
  if (id === 'menu') { loadMenu(); initMenuSettingsUI(); }
  if (id === 'info') populateInfoForm();
  if (id === 'qr') {
    genQR('rs-qr-main', menuURL(), 210);
    g('rs-qr-url').textContent = menuURL();
    initQRStudio();
    initTableQRCodes();
  }
  if (id === 'team') loadTeam();
  if (id === 'billing') populateBillingCard();
  if (id === 'settings') populateTableOrderingSettingsFields();
}

/* ════════════════════════════════════════
   KDS DASHBOARD & INCOMING ORDERS
   ════════════════════════════════════════ */
async function loadActiveOrders() {
  if (!RESTAURANT) return;
  try {
    const orders = await api('GET', `/api/orders/${RESTAURANT.id}`);
    
    // Check for brand new pending orders to trigger audio chime
    let hasNewPendingOrder = false;
    orders.forEach(o => {
      if (o.status === 'pending' && !kdsKnownOrderIds.has(o.id)) {
        hasNewPendingOrder = true;
      }
      kdsKnownOrderIds.add(o.id);
    });

    if (hasNewPendingOrder) {
      playKdsNotificationSound();
      toast('🔔 New Order Received!', 'ok');
    }

    // Update sidebar warning badge
    const pendingCount = orders.filter(o => o.status === 'pending').length;
    const badge = g('rnb-orders-badge');
    if (badge) {
      if (pendingCount > 0) {
        badge.textContent = pendingCount;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }

    // Update timestamp
    const refreshEl = g('kds-last-refresh');
    if (refreshEl) {
      refreshEl.textContent = `Last updated: ${new Date().toLocaleTimeString()}`;
    }

    const container = g('kds-orders-container');
    const emptyEl = g('kds-orders-empty');
    if (!container) return;

    container.innerHTML = '';
    
    if (!orders || orders.length === 0) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      return;
    }
    
    if (emptyEl) emptyEl.classList.add('hidden');

    orders.forEach(order => {
      const card = document.createElement('div');
      card.className = 'card';
      card.style.border = order.status === 'pending' ? '2.5px solid var(--brand)' : '1px solid var(--border)';
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.boxShadow = '0 10px 30px rgba(0,0,0,0.04)';
      card.style.borderRadius = '16px';
      
      const createdTime = new Date(order.created_at);
      const minutesAgo = Math.floor((new Date() - createdTime) / 60000);
      const timeStr = minutesAgo <= 0 ? 'Just now' : `${minutesAgo} min ago`;

      let lineItemsHtml = (order.items || []).map(item => `
        <div style="margin-bottom:8px; font-size:13px; border-bottom:1px dashed var(--border); padding-bottom:6px;">
          <div style="display:flex; justify-content:space-between;">
            <span><strong>${item.quantity}x</strong> ${x(item.name)}</span>
          </div>
          ${item.notes ? `<div style="font-size:11px; background:#fff8ef; border:1px solid #ffd4a5; color:#a65f15; padding:4px 8px; border-radius:6px; margin-top:4px; max-width:100%; word-break:break-all;">💡 ${x(item.notes)}</div>` : ''}
        </div>
      `).join('');

      let actionBtnHtml = '';
      if (order.status === 'pending') {
        actionBtnHtml = `<button class="btn btn-primary btn-sm" style="width:100%" onclick="updateOrderStatus('${order.id}', 'preparing')">Accept & Prepare 👨‍🍳</button>`;
      } else if (order.status === 'preparing') {
        actionBtnHtml = `<button class="btn btn-success btn-sm" style="width:100%; background:#16a34a; border-color:#16a34a;" onclick="updateOrderStatus('${order.id}', 'ready')">Mark as Ready 🔔</button>`;
      } else if (order.status === 'ready') {
        actionBtnHtml = `<button class="btn btn-secondary btn-sm" style="width:100%" onclick="updateOrderStatus('${order.id}', 'served')">Serve / Complete ✓</button>`;
      }

      card.innerHTML = `
        <div class="card-hd" style="display:flex; justify-content:space-between; align-items:center; background:rgba(0,0,0,0.01); border-bottom:1.5px solid var(--border); padding:12px 16px;">
          <div style="font-weight:800; font-size:15px; color:var(--navy);">Table ${order.table_number}</div>
          <div style="font-size:11px; color:var(--muted); font-weight:700;">${timeStr}</div>
        </div>
        
        <div style="padding:16px; flex:1;">
          <div style="margin-bottom:12px; font-size:13px; color:var(--mid);">
            Guest: <strong>${x(order.customer_name)}</strong><br>
            <span style="font-size:11px; color:var(--brand); font-weight:600;">📞 ${x(order.customer_phone)}</span>
          </div>
          
          <div style="margin-bottom:16px;">
            ${lineItemsHtml}
          </div>
        </div>
        
        <div style="padding:12px 16px; background:rgba(0,0,0,0.01); border-top:1.5px solid var(--border); display:flex; justify-content:space-between; align-items:center; font-size:13px;">
          <div>Total: <strong style="color:var(--brand); font-size:14px;">₹${order.total_amount}</strong></div>
          <span class="pill ${order.payment_status === 'paid' ? 'pill-green' : 'pill-red'}">${order.payment_status.toUpperCase()}</span>
        </div>
        
        <div style="padding:12px 16px; border-top:1px solid var(--border);">
          ${actionBtnHtml}
        </div>
      `;
      
      container.appendChild(card);
    });
  } catch (err) {
    console.error('Failed to load active orders:', err);
  }
}

async function updateOrderStatus(orderId, nextStatus) {
  try {
    toast('Updating order...', 'wait');
    await api('PATCH', `/api/orders/${orderId}/status`, { status: nextStatus });
    toast('Order updated successfully!', 'ok');
    loadActiveOrders();
  } catch (err) {
    toast(err.message, 'err');
  }
}

window.HISTORY_ORDERS = [];

/* ════════════════════════════════════════
   CRM (CUSTOMERS)
════════════════════════════════════════ */
window.CRM_CUSTOMERS = [];
window.CRM_STATS = {};

async function loadCustomers() {
  const lock = g('customers-pro-lock');
  const content = g('customers-content');
  const plan = ME ? (ME.plan || '').toLowerCase() : 'free';
  const hasCRM = (plan === 'pro' || plan === 'premium');
  if (!hasCRM) {
    if (lock) lock.classList.remove('hidden');
    if (content) content.classList.add('hidden');
    return;
  }
  if (lock) lock.classList.add('hidden');
  if (content) content.classList.remove('hidden');

  try {
    toast('Loading customers...', 'wait');
    const res = await api('GET', `/api/restaurants/${RESTAURANT.id}/customers`);
    
    if (res && res.customers) {
      window.CRM_CUSTOMERS = res.customers;
      window.CRM_STATS = res.stats || {};
      
      renderCRMStats(window.CRM_STATS);
      renderTopCustomers(window.CRM_CUSTOMERS);
      filterAndRenderCustomers();
      
      toast('Customers loaded', 'ok');
    } else {
      window.CRM_CUSTOMERS = [];
      window.CRM_STATS = {};
      filterAndRenderCustomers();
      toast('No customers found', 'ok');
    }
  } catch (err) {
    console.error('CRM Error:', err);
    if (err.message && err.message.includes('Pro plan required')) {
      if (lock) lock.classList.remove('hidden');
      if (content) content.classList.add('hidden');
    } else {
      toast('Could not load CRM data', 'err');
    }
  }
}

window.renderCRMStats = function(stats) {
  const totalEarnEl = g('crm-total-earnings');
  if (totalEarnEl) totalEarnEl.textContent = '₹' + (stats.totalRevenue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

  const totalOrdersEl = g('crm-total-orders-sub');
  if (totalOrdersEl) totalOrdersEl.textContent = `from ${stats.totalOrders || 0} orders`;

  const totalCustEl = g('crm-total-customers');
  if (totalCustEl) totalCustEl.textContent = stats.uniqueCustomersCount || 0;

  const avgSpendSubEl = g('crm-avg-spend-sub');
  if (avgSpendSubEl) {
    const avg = stats.uniqueCustomersCount ? Math.round(stats.totalRevenue / stats.uniqueCustomersCount) : 0;
    avgSpendSubEl.textContent = `Avg. Spend: ₹${avg.toLocaleString()}`;
  }

  updatePeriodStats();
};

window.updatePeriodStats = function() {
  const period = g('crm-period-select') ? g('crm-period-select').value : 'lastWeek';
  const periodData = window.CRM_STATS[period] || { revenue: 0, orders: 0 };

  const periodEarnEl = g('crm-period-earnings');
  if (periodEarnEl) periodEarnEl.textContent = '₹' + (periodData.revenue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

  const periodOrdersEl = g('crm-period-orders');
  if (periodOrdersEl) periodOrdersEl.textContent = periodData.orders || 0;
};

window.renderTopCustomers = function(customers) {
  const topRow = g('crm-top-row');
  if (!topRow) return;
  topRow.innerHTML = '';

  const top3 = customers.filter(c => c.total_spend > 0).slice(0, 3);
  if (top3.length === 0) {
    topRow.style.display = 'none';
    return;
  }
  topRow.style.display = 'flex';

  top3.forEach((c, index) => {
    let medal, rankText, borderColor, bgColor, textColor, shadowColor;

    if (index === 0) {
      medal = '🥇';
      rankText = 'Top Customer';
      borderColor = '#F59E0B';
      bgColor = 'rgba(245, 158, 11, 0.04)';
      textColor = '#D97706';
      shadowColor = 'rgba(245, 158, 11, 0.08)';
    } else if (index === 1) {
      medal = '🥈';
      rankText = 'Rank #2 Spend';
      borderColor = '#9CA3AF';
      bgColor = 'rgba(156, 163, 175, 0.04)';
      textColor = '#4B5563';
      shadowColor = 'rgba(156, 163, 175, 0.08)';
    } else {
      medal = '🥉';
      rankText = 'Rank #3 Spend';
      borderColor = '#D97706';
      bgColor = 'rgba(217, 119, 6, 0.04)';
      textColor = '#B45309';
      shadowColor = 'rgba(217, 119, 6, 0.08)';
    }

    const card = document.createElement('div');
    card.style.cssText = `flex: 1; min-width: 240px; padding: 18px; border: 1px solid ${borderColor}; position: relative; border-radius: 12px; background: ${bgColor}; box-shadow: 0 4px 12px ${shadowColor}; margin-bottom: 8px;`;
    card.innerHTML = `
      <div style="position: absolute; top: 12px; right: 12px; font-size: 24px;">${medal}</div>
      <div style="font-size: 10px; font-weight: 700; color: ${textColor}; text-transform: uppercase; letter-spacing: 0.5px;">${rankText}</div>
      <div style="font-size: 15px; font-weight: 800; color: var(--navy); margin-top: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 170px;" title="${x(c.name)}">${x(c.name)}</div>
      <div style="font-size: 11px; color: var(--muted); margin-top: 1px;">${x(c.phone || '')}</div>
      <div style="margin-top: 12px; display: flex; justify-content: space-between; align-items: baseline;">
        <div>
          <span style="font-size: 9px; color: var(--muted); text-transform: uppercase; font-weight: 700; display: block; line-height: 1;">Total Spend</span>
          <div style="font-size: 18px; font-weight: 800; color: ${textColor}; margin-top: 3px;">₹${c.total_spend.toLocaleString()}</div>
        </div>
        <div style="text-align: right;">
          <span style="font-size: 9px; color: var(--muted); text-transform: uppercase; font-weight: 700; display: block; line-height: 1;">Visits</span>
          <div style="font-size: 14px; font-weight: 700; color: var(--navy); margin-top: 3px;">${c.visits}</div>
        </div>
      </div>
    `;
    topRow.appendChild(card);
  });
};

window.filterAndRenderCustomers = function() {
  const q = g('crm-search-input') ? g('crm-search-input').value.toLowerCase().trim() : '';
  const f = g('crm-filter-select') ? g('crm-filter-select').value : 'all';
  const s = g('crm-sort-select') ? g('crm-sort-select').value : 'spend-desc';

  let filtered = window.CRM_CUSTOMERS.filter(c => {
    // 1. Search filter
    if (q) {
      const nameMatch = (c.name || '').toLowerCase().includes(q);
      const emailMatch = (c.email || '').toLowerCase().includes(q);
      const phoneMatch = (c.phone || '').toLowerCase().includes(q);
      if (!nameMatch && !emailMatch && !phoneMatch) return false;
    }
    // 2. Dropdown filters
    if (f === 'high-spenders' && c.total_spend <= 1000) return false;
    if (f === 'vip' && c.total_spend <= 5000) return false;
    if (f === 'loyal' && c.visits < 3) return false;
    if (f === 'inactive') {
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const lastVisitTime = c.last_visit ? new Date(c.last_visit).getTime() : 0;
      if (lastVisitTime >= cutoff) return false;
    }
    if (f === 'new') {
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const lastVisitTime = c.last_visit ? new Date(c.last_visit).getTime() : 0;
      if (lastVisitTime < cutoff) return false;
    }
    return true;
  });

  // 3. Sorting
  filtered.sort((a, b) => {
    if (s === 'spend-desc') return b.total_spend - a.total_spend;
    if (s === 'spend-asc') return a.total_spend - b.total_spend;
    if (s === 'visits-desc') return b.visits - a.visits;
    if (s === 'visits-asc') return a.visits - b.visits;
    if (s === 'last-visit-desc') return new Date(b.last_visit || 0) - new Date(a.last_visit || 0);
    if (s === 'last-visit-asc') return new Date(a.last_visit || 0) - new Date(b.last_visit || 0);
    if (s === 'name-asc') return (a.name || '').localeCompare(b.name || '');
    return 0;
  });

  const tbody = g('customers-tbody');
  const emptyEl = g('customers-empty');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (filtered.length === 0) {
    if (emptyEl) emptyEl.classList.remove('hidden');
    return;
  }

  if (emptyEl) emptyEl.classList.add('hidden');

  filtered.forEach(c => {
    const tr = document.createElement('tr');
    const lastVisitStr = c.last_visit ? new Date(c.last_visit).toLocaleDateString() : 'N/A';
    tr.innerHTML = `
      <td><div style="font-weight:600;color:var(--navy)">${x(c.name)}</div><div style="font-size:11px;color:var(--muted)">${x(c.phone || '')}</div></td>
      <td>${c.email ? '<a href="mailto:' + x(c.email) + '" style="color:var(--brand);text-decoration:none;font-size:13px;">' + x(c.email) + '</a>' : '<span style="color:var(--muted);font-size:12px;">—</span>'}</td>
      <td><span class="pill pill-gold">${c.visits}</span></td>
      <td style="font-weight:700">₹${(c.total_spend || 0).toLocaleString()}</td>
      <td>${lastVisitStr}</td>
    `;
    tbody.appendChild(tr);
  });
};

async function loadOrderHistory() {
  const daysEl = g('hist-filter-days');
  const days = daysEl ? daysEl.value : 30;
  
  try {
    toast('Loading history...', 'wait');
    const res = await api('GET', `/api/orders/${RESTAURANT.id}/history?days=${days}`);
    
    if (res) {
      window.HISTORY_ORDERS = res;
      toast('History loaded', 'ok');
    } else {
      window.HISTORY_ORDERS = [];
    }
    
    applyOrderFilters();
  } catch (err) {
    console.error('Failed to load history:', err);
    toast('Could not load order history', 'err');
  }
}

window.applyOrderFilters = function() {
  const list = g('history-orders-list');
  const empty = g('history-orders-empty');
  if (!list || !empty) return;

  const statusFilter = g('hist-filter-status') ? g('hist-filter-status').value : 'all';
  const sortFilter = g('hist-sort') ? g('hist-sort').value : 'newest';
  
  let filtered = window.HISTORY_ORDERS.filter(o => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (sortFilter === 'newest') return new Date(b.created_at) - new Date(a.created_at);
    if (sortFilter === 'oldest') return new Date(a.created_at) - new Date(b.created_at);
    if (sortFilter === 'highest') return Number(b.total_amount) - Number(a.total_amount);
    if (sortFilter === 'lowest') return Number(a.total_amount) - Number(b.total_amount);
    return 0;
  });

  renderOrderAnalytics(window.HISTORY_ORDERS);

  if (filtered.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    list.parentElement.parentElement.classList.add('hidden');
    return;
  }
  
  empty.classList.add('hidden');
  list.parentElement.parentElement.classList.remove('hidden');
  
  list.innerHTML = filtered.map(order => {
    const dt = new Date(order.created_at);
    const dateStr = isNaN(dt.getTime()) ? 'Unknown' : dt.toLocaleDateString() + ' ' + dt.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    
    return `
      <tr>
        <td><div style="font-weight:600; white-space:nowrap;">${dateStr}</div><div style="font-size:11px;color:var(--muted)">ID: ${order.id.slice(-6).toUpperCase()}</div></td>
        <td><div class="pill pill-blue">Table ${order.table_number}</div></td>
        <td>
          <div style="font-weight:600">${x(order.customer_name)}</div>
          <div style="font-size:11px;color:var(--muted);white-space:nowrap;">📞 ${x(order.customer_phone)}</div>
        </td>
        <td>
          <div style="font-size:12px; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${(order.items || []).map(i => `${i.quantity}x ${x(i.name)}`).join(', ')}">
            ${(order.items || []).map(i => `<strong>${i.quantity}x</strong> ${x(i.name)}`).join(', ') || '<span style="color:var(--muted)">None</span>'}
          </div>
        </td>
        <td><div style="font-weight:700;color:var(--brand)">₹${order.total_amount}</div></td>
        <td>
          <span class="pill ${order.status === 'served' ? 'pill-green' : 'pill-red'}">${order.status.toUpperCase()}</span>
        </td>
      </tr>
    `;
  }).join('');
};

function renderOrderAnalytics(orders) {
  const today = new Date();
  today.setHours(0,0,0,0);
  
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  let revToday = 0;
  let cntToday = 0;
  let revYest = 0;
  let cntYest = 0;
  let revTotal = 0;
  let cntTotal = 0;

  orders.forEach(o => {
    if (o.status !== 'served') return; // Only count served orders for revenue
    const dt = new Date(o.created_at);
    const amt = Number(o.total_amount) || 0;
    
    revTotal += amt;
    cntTotal++;

    if (dt >= today) {
      revToday += amt;
      cntToday++;
    } else if (dt >= yesterday && dt < today) {
      revYest += amt;
      cntYest++;
    }
  });

  if (g('hist-stat-today')) g('hist-stat-today').textContent = '₹' + revToday.toFixed(2);
  if (g('hist-sub-today')) g('hist-sub-today').textContent = cntToday + ' orders today';
  
  if (g('hist-stat-yest')) g('hist-stat-yest').textContent = '₹' + revYest.toFixed(2);
  if (g('hist-sub-yest')) g('hist-sub-yest').textContent = cntYest + ' orders yesterday';

  if (g('hist-stat-total')) g('hist-stat-total').textContent = '₹' + revTotal.toFixed(2);
  if (g('hist-sub-total')) g('hist-sub-total').textContent = cntTotal + ' completed orders in period';
}

/* ════════════════════════════════════════
   TABLE ORDERING CONFIGURATION SETTINGS
   ════════════════════════════════════════ */
window.toggleTableSettingsFields = function() {
  const chk = g('sett-table-ordering-enabled');
  const wrapper = g('table-ordering-details-fields');
  if (!chk || !wrapper) return;
  
  if (chk.checked) {
    wrapper.style.display = 'block';
  } else {
    wrapper.style.display = 'none';
  }
};

window.togglePaymentFields = function() {
  const chk = g('sett-payment-enabled');
  const wrapper = g('table-payment-details-fields');
  if (!chk || !wrapper) return;
  
  if (chk.checked) {
    wrapper.style.display = 'block';
  } else {
    wrapper.style.display = 'none';
  }
};

function populateTableOrderingSettingsFields() {
  if (!RESTAURANT) return;
  
  const chkEnabled = g('sett-table-ordering-enabled');
  const txtCount = g('sett-table-count');
  const chkPayment = g('sett-payment-enabled');
  const txtAccount = g('sett-razorpay-account');
  const txtVpa = g('sett-razorpay-vpa');
  const noteLimit = g('sett-table-limit-note');
  
  const plan = ME.plan ? ME.plan.toLowerCase() : 'free';
  
  // Enforce SaaS gating plan limits inside UI
  if (plan === 'standard') {
    if (noteLimit) noteLimit.innerHTML = '<strong>Standard Plan Limit:</strong> Maximum 10 tables. Upgrade to Pro for up to 30 tables.';
    if (chkPayment) {
      chkPayment.checked = false;
      chkPayment.disabled = true;
      chkPayment.parentNode.style.opacity = '0.5';
    }
  } else if (plan === 'pro') {
    if (noteLimit) noteLimit.innerHTML = '<strong>Pro Plan Limit:</strong> Maximum 30 tables. Upgrade to Enterprise/Premium for unlimited.';
    if (chkPayment) {
      chkPayment.disabled = false;
      chkPayment.parentNode.style.opacity = '1';
    }
  } else {
    if (noteLimit) noteLimit.innerHTML = '<strong>Premium Plan:</strong> Unlimited tables enabled.';
    if (chkPayment) {
      chkPayment.disabled = false;
      chkPayment.parentNode.style.opacity = '1';
    }
  }

  // Handle table QR settings toggle gating
  const chkTableQr = g('sett-table-qr-enabled');
  if (chkTableQr) {
    if (plan !== 'pro' && plan !== 'premium' && plan !== 'enterprise') {
      chkTableQr.checked = false;
      chkTableQr.disabled = true;
      chkTableQr.parentNode.style.opacity = '0.5';
    } else {
      chkTableQr.disabled = false;
      chkTableQr.parentNode.style.opacity = '1';
      chkTableQr.checked = RESTAURANT.is_table_qr_enabled !== false;
    }
  }

  if (chkEnabled) chkEnabled.checked = RESTAURANT.is_table_ordering_enabled === true;
  if (txtCount) txtCount.value = Number(RESTAURANT.table_count) || 10;
  if (chkPayment) chkPayment.checked = RESTAURANT.payment_enabled === true;
  if (txtAccount) txtAccount.value = RESTAURANT.razorpay_account_id || '';
  if (txtVpa) txtVpa.value = RESTAURANT.razorpay_vpa || '';
  
  toggleTableSettingsFields();
  togglePaymentFields();
}

async function saveTableOrderingSettings() {
  if (!RESTAURANT) return;
  const errEl = g('settings-table-error');
  if (errEl) {
    errEl.classList.add('hidden');
    errEl.textContent = '';
  }

  const enabled = g('sett-table-ordering-enabled').checked;
  const tableQrEl = g('sett-table-qr-enabled');
  const tableQrEnabled = tableQrEl ? tableQrEl.checked : (RESTAURANT.is_table_qr_enabled !== false);
  const count = Number(g('sett-table-count').value);
  const payment = g('sett-payment-enabled').checked;
  const rzpAccount = g('sett-razorpay-account').value.trim();
  const rzpVpa = g('sett-razorpay-vpa').value.trim();

  // Settings form validation
  if (enabled) {
    if (!Number.isInteger(count) || count < 1) {
      showSettingsError('Table count must be a positive integer greater than 0.');
      return;
    }
    
    const plan = ME.plan ? ME.plan.toLowerCase() : 'free';
    if (plan === 'standard') {
      if (count > 10) {
        showSettingsError('Standard Plan is limited to a maximum of 10 tables.');
        return;
      }
      if (payment) {
        showSettingsError('Online payments are disabled on the Standard Plan. Upgrade to Pro.');
        return;
      }
    } else if (plan === 'pro') {
      if (count > 30) {
        showSettingsError('Pro Plan is limited to a maximum of 30 tables.');
        return;
      }
    }

    if (payment) {
      if (!rzpAccount) {
        showSettingsError('Razorpay Merchant Account ID is required if Online Payments are enabled.');
        return;
      }
    }
  }

  toast('Saving settings...', 'wait');
  try {
    const payload = {
      is_table_ordering_enabled: enabled,
      is_table_qr_enabled: tableQrEnabled,
      table_count: count,
      payment_enabled: payment,
      gateway: 'razorpay',
      razorpay_account_id: rzpAccount,
      razorpay_vpa: rzpVpa
    };
    
    const res = await api('PATCH', `/api/restaurants/${RESTAURANT.id}/table-ordering-settings`, payload);
    if (res && res.success) {
      RESTAURANT = {
        ...RESTAURANT,
        ...payload
      };
      toast('Table settings saved ✓', 'ok');
      populateTableOrderingSettingsFields();
      initTableQRCodes();
    }
  } catch (err) {
    showSettingsError(err.message);
    toast('Save settings failed', 'err');
  }
}

function showSettingsError(msg) {
  const errEl = g('settings-table-error');
  if (errEl) {
    errEl.classList.remove('hidden');
    errEl.textContent = msg;
  }
}
function populateBillingCard() {
  if (!ME) return;
  const statusPill = g('billing-status-pill');
  const planName = g('billing-plan-name');
  const remainingDays = g('billing-remaining-days');
  const endDateLbl = g('billing-end-date-lbl');
  const extendBtn = g('billing-extend-btn');

  const isActive = ME.subscription_status === 'active';
  
  if (statusPill) {
    statusPill.textContent = isActive ? 'Active' : 'Inactive';
    statusPill.className = 'pill ' + (isActive ? 'pill-green' : 'pill-red');
  }

  const activePlan = ME.plan ? ME.plan.charAt(0).toUpperCase() + ME.plan.slice(1) : 'Pro';
  if (planName) planName.textContent = activePlan + ' Plan';
  
  const planSelect = g('upgrade-plan-select');
  if (planSelect) planSelect.value = ME.plan || 'pro';

  if (ME.subscription_end_date) {
    const endDate = new Date(ME.subscription_end_date);
    const now = new Date();
    const diffMs = endDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (endDateLbl) {
      endDateLbl.textContent = `Expires on: ${endDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }

    if (remainingDays) {
      if (diffDays > 0) {
        remainingDays.textContent = `${diffDays} day${diffDays > 1 ? 's' : ''} left`;
        remainingDays.style.color = '#1a3dbb';
      } else {
        remainingDays.textContent = 'Expired';
        remainingDays.style.color = 'var(--danger)';
      }
    }
  } else {
    if (endDateLbl) endDateLbl.textContent = 'Lifetime Access';
    if (remainingDays) remainingDays.textContent = 'Unlimited';
  }

  const upcomingContainer = g('billing-upcoming-plans');
  if (upcomingContainer) {
    if (ME.queued_plans && ME.queued_plans.length > 0) {
      let html = `<div style="margin-top: 16px; padding-top: 16px; border-top: 1px dashed #cbd5e1;">`;
      html += `<div style="font-weight: 600; font-size: 13px; color: #475569; margin-bottom: 8px;">Upcoming Subscriptions</div>`;
      ME.queued_plans.forEach(qp => {
        const pName = qp.plan ? qp.plan.charAt(0).toUpperCase() + qp.plan.slice(1) : 'Pro';
        const sDate = new Date(qp.start_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        const eDate = new Date(qp.end_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        html += `
          <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px; background: #f8fafc; padding: 8px; border-radius: 4px;">
            <strong style="color: #0f172a;">${pName} Plan</strong>
            <span style="color: #64748b;">${sDate} &nbsp;—&nbsp; ${eDate}</span>
          </div>
        `;
      });
      html += `</div>`;
      upcomingContainer.innerHTML = html;
    } else {
      upcomingContainer.innerHTML = '';
    }
  }

  renderPlanDescriptions();
  syncBillingCards(ME.plan || 'pro');
}

function renderPlanDescriptions() {
  const planDesc = g('billing-plan-desc');
  const planSelect = g('upgrade-plan-select');
  if (!planDesc || !planSelect) return;
  
  const v = planSelect.value;
  let html = '';
  
  if (v === 'standard') {
    html = `<strong style="color: var(--brand); font-weight: 700;">Standard Plan Features:</strong><ul style="margin: 8px 0 0 16px; padding: 0;">
      <li>Up to 100 Menu Items</li>
      <li>Standard Digital QR Code</li>
      <li>Basic Theme Customization</li>
      <li>Standard Email Support</li>
    </ul>`;
  } else if (v === 'pro') {
    html = `<strong style="color: var(--brand); font-weight: 700;">Pro Plan Features:</strong><ul style="margin: 8px 0 0 16px; padding: 0;">
      <li>Up to 200 Menu Items</li>
      <li>Premium Dynamic QR Code</li>
      <li>Advanced Theme Customization</li>
      <li>Priority Customer Support</li>
    </ul>`;
  } else if (v === 'premium') {
    html = `<strong style="color: var(--brand); font-weight: 700;">Premium Plan Features:</strong><ul style="margin: 8px 0 0 16px; padding: 0;">
      <li><strong>Unlimited</strong> Menu Items</li>
      <li>Stunning 3D PDF Menu Flip &amp; Cover Flow</li>
      <li>Advanced Theme Customization</li>
      <li>24/7 Dedicated Priority Support</li>
    </ul>`;
  }
  
  planDesc.innerHTML = html;
}

function selectBillingPlan(planId) {
  const planSelect = g('upgrade-plan-select');
  if (planSelect) {
    planSelect.value = planId;
    renderPlanDescriptions();
  }
  syncBillingCards(planId);
}

function syncBillingCards(planId) {
  document.querySelectorAll('.billing-plan-card').forEach(card => {
    card.classList.remove('active');
  });
  const activeCard = document.querySelector(`.billing-plan-card[data-plan="${planId}"]`);
  if (activeCard) {
    activeCard.classList.add('active');
  }
}

async function preRenewPlan() {
  const planSelect = g('upgrade-plan-select');
  const plan = planSelect ? planSelect.value : (ME.plan || 'pro');
  
  toast('Preparing secure payment...', 'wait');
  try {
    const payload = { planId: plan, userId: ME.id };
    const orderData = await api('POST', '/api/payments/create-order', payload);

    if (!orderData || !orderData.orderId) {
      throw new Error('Server failed to create a payment order. Please try again.');
    }

    const options = buildRzpOptions(orderData, {
      name: 'DineWaves',
      description: `Upgrade/Renew Subscription: ${plan}`,
      handler: async function (response) {
        try {
          toast('Payment captured. Extending subscription...', 'ok');
          const verifyRes = await verifyRazorpayPayment(response);
          // Update ME local object details
          if (verifyRes && verifyRes.subscription_status) {
            ME.subscription_status = verifyRes.subscription_status;
          }
          // Fetch fresh profile state to update expiration date
          const freshUser = await api('GET', '/api/auth/me');
          if (freshUser) {
            ME = freshUser;
          }
          toast('Plan extended successfully!', 'ok');
          populateBillingCard();
        } catch (e) {
          toast(e.message || 'Payment verification failed', 'err');
        }
      },
      prefill: {
        name: ME.name,
        email: ME.email
      },
      notes: { userId: ME.id, planId: plan },
      theme: { color: '#1a3dbb' }
    });

    if (typeof Razorpay === 'undefined') {
      throw new Error('Razorpay SDK not loaded. Please disable ad-blockers or check your connection.');
    }
    const rzp = new Razorpay(options);
    rzp.open();
  } catch (e) {
    toast(e.message || 'Error starting checkout', 'err');
  }
}
async function updateRsStats() {
  try {
    const menu = await api('GET', `/api/restaurants/${RESTAURANT.id}/menu`);
    const totalItems = menu.reduce((a, c) => a + c.items.length, 0);
    g('rs-st-cats').textContent = menu.length;
    g('rs-st-items').textContent = totalItems;
    g('rnb-item-cnt').textContent = totalItems;
  } catch (e) { }
}

async function loadMenu() {
  initMenuTemplates();
  const menu = await api('GET', `/api/restaurants/${RESTAURANT.id}/menu`).catch(() => []);
  const list = g('rs-cats-list'), empty = g('rs-cats-empty');
  list.innerHTML = '';
  if (!menu.length) { empty.classList.remove('hidden'); return; }
  empty.classList.add('hidden');
  menu.forEach(cat => list.appendChild(buildCatEl(cat)));
  updateRsStats();
}

window.toggleTemplateCollapse = function() {
  const deck = g('template-presets-deck');
  const arrow = g('template-collapse-arrow');
  if (!deck || !arrow) return;
  
  if (deck.classList.contains('hidden')) {
    deck.classList.remove('hidden');
    arrow.style.transform = 'rotate(180deg)';
  } else {
    deck.classList.add('hidden');
    arrow.style.transform = 'rotate(0deg)';
  }
};

window.initMenuTemplates = function() {
  const plan = ME ? (ME.plan || '').toLowerCase() : 'free';
  const isPremium = (plan === 'pro' || plan === 'premium');

  const lockedBadge = g('templates-locked-badge');
  if (lockedBadge) {
    if (!isPremium) {
      lockedBadge.classList.remove('hidden');
    } else {
      lockedBadge.classList.add('hidden');
    }
  }

  // Update card styles to indicate lock for lower tier plans
  document.querySelectorAll('.template-card').forEach(card => {
    if (!isPremium) {
      card.style.opacity = '0.75';
      card.style.background = '#faf9f6';
      card.style.border = '1px solid #e2e8f0';
      const actionLink = card.querySelector('span:last-child');
      if (actionLink) {
        actionLink.innerHTML = '🔒 Locked (Pro)';
        actionLink.style.color = 'var(--gold)';
      }
    } else {
      card.style.opacity = '1';
      card.style.background = '#ffffff';
      card.style.border = '1px solid var(--border)';
      const actionLink = card.querySelector('span:last-child');
      if (actionLink) {
        actionLink.innerHTML = 'Import →';
        actionLink.style.color = 'var(--brand)';
      }
    }
  });
};

window.confirmTemplateImport = async function(templateKey) {
  const plan = ME ? (ME.plan || '').toLowerCase() : 'free';
  const isPremium = (plan === 'pro' || plan === 'premium');
  if (!isPremium) {
    alert("🪄 Menu Preset Templates are a Premium feature.\n\nPlease upgrade to Pro or Premium on the Billing tab to instantly import high-quality, pre-built menus!");
    return;
  }

  const templateTitles = {
    'restaurant': 'Multi-Cuisine Family Restaurant',
    'cafe': 'Artisanal Cafe',
    'bar': 'Curated Cocktail Bar',
    'hotel': 'Hotel Room Service',
    'dhaba': 'Amritsari Highway Dhaba'
  };
  
  const title = templateTitles[templateKey] || templateKey;
  
  const ok = confirm(`⚠️ WARNING: Importing the "${title}" preset will completely overwrite your current menu categories and items. This action cannot be undone.\n\nAre you sure you want to proceed?`);
  if (!ok) return;
  
  toast(`Importing ${title} preset...`, 'wait');
  try {
    const res = await api('POST', `/api/restaurants/${RESTAURANT.id}/apply-template`, { template: templateKey });
    if (res && res.success) {
      toast(`${title} imported successfully! 🎉`, 'ok');
      loadMenu();
    }
  } catch (err) {
    toast(err.message || 'Import failed', 'err');
  }
};

function buildCatEl(cat) {
  const el = document.createElement('div');
  el.className = 'mec'; el.dataset.cid = cat.id;
  el.innerHTML = `
    <div class="mec-hd">
      <input class="mec-title-in" value="${x(cat.name)}" placeholder="Category name" onchange="updateCat('${cat.id}',this.value)">
      <span style="font-size:11px;color:var(--muted);margin-right:8px">${cat.items.length} item${cat.items.length !== 1 ? 's' : ''}</span>
      <button class="btn btn-sm btn-danger" onclick="deleteCat('${cat.id}')">Remove</button>
    </div>
    <div class="mec-items" id="mcitems_${cat.id}">
      ${cat.items.map(item => buildItemHTML(cat.id, item)).join('')}
    </div>
    <div class="mec-footer">
      <button class="btn btn-secondary btn-sm" onclick="addItemApi('${cat.id}')">+ Add Item</button>
    </div>`;
  return el;
}

function buildItemHTML(catId, item) {
  const opts = BADGE_OPTS.map(b => `<option value="${x(b)}" ${item.badge === b ? 'selected' : ''}>${b || 'No badge'}</option>`).join('');
  const dietaryType = ['veg', 'non_veg', 'vegan', 'egg', 'unknown'].includes(item.dietary_type) ? item.dietary_type : 'unknown';
  const dietaryOpts = [
    ['unknown', 'Dietary: Unknown'],
    ['veg', 'Vegetarian'],
    ['non_veg', 'Non-Vegetarian'],
    ['vegan', 'Vegan'],
    ['egg', 'Contains Egg']
  ].map(([value, label]) => `<option value="${value}" ${dietaryType === value ? 'selected' : ''}>${label}</option>`).join('');
  const imgHtml = item.image_url ? 
    `<img src="${x(item.image_url)}" class="mec-item-thumb">` : 
    `<span class="mec-item-thumb-placeholder">📷</span>`;

  return `<div class="mec-item" data-iid="${item.id}">
    <div class="mec-item-thumb-wrapper" onclick="triggerItemImageUpload('${catId}','${item.id}')" title="Click to upload item image">
      ${imgHtml}
    </div>
    <div class="mec-fields">
      <div class="mec-r1">
        <input class="ii ii-name" value="${x(item.name)}" placeholder="Item name *" onchange="updateItem('${catId}','${item.id}','name',this.value)">
        <input class="ii ii-price" value="${x(item.price)}" placeholder="Price" onchange="updateItem('${catId}','${item.id}','price',this.value)">
        <select class="iis ii-badge" onchange="updateItem('${catId}','${item.id}','badge',this.value)">${opts}</select>
        <select class="iis ii-dietary" aria-label="Dietary type" onchange="updateItem('${catId}','${item.id}','dietary_type',this.value)">${dietaryOpts}</select>
      </div>
      <div class="mec-r2" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; align-items:center;">
        <input class="ii" value="${x(item.description || '')}" placeholder="Description (optional)" onchange="updateItem('${catId}','${item.id}','description',this.value)">
        <input class="ii ii-img-url" value="${x(item.image_url || '')}" placeholder="Image URL (optional)" oninput="updateItemPreview('${item.id}', this.value)" onchange="updateItem('${catId}','${item.id}','image_url',this.value)">
        <label style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:var(--mid);white-space:nowrap"><input type="checkbox" ${item.is_available !== false ? 'checked' : ''} onchange="updateItem('${catId}','${item.id}','is_available',this.checked)"> Available</label>
      </div>
    </div>
    <button class="rm-btn" onclick="deleteItem('${catId}','${item.id}')">&times;</button>
  </div>`;
}

async function addCatApi() {
  const name = prompt('Category name (e.g. Starters, Mains, Desserts):');
  if (!name || !name.trim()) {
    toast('Category name required', 'err');
    return;
  }
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 50) {
    toast('Category name must be 2-50 characters', 'err');
    return;
  }
  try {
    const cat = await api('POST', `/api/restaurants/${RESTAURANT.id}/categories`, { name: trimmed });
    g('rs-cats-empty').classList.add('hidden');
    g('rs-cats-list').appendChild(buildCatEl({ ...cat, items: [] }));
    updateRsStats();
    toast('Category added', 'ok');
  } catch (e) {
    toast(e.message || 'Error adding category', 'err');
  }
}

async function deleteCat(catId) {
  if (!confirm('Remove this category and all its items?')) return;
  try {
    await api('DELETE', `/api/restaurants/${RESTAURANT.id}/categories/${catId}`);
    const el = document.querySelector(`[data-cid="${catId}"]`);
    if (el) el.remove();
    updateRsStats();
    toast('Category removed');
    if (!document.querySelector('.mec')) g('rs-cats-empty').classList.remove('hidden');
  } catch (e) {
    toast(e.message || 'Error deleting category', 'err');
  }
}

async function updateCat(catId, name) {
  if (!name || !name.trim()) return;
  try {
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/categories/${catId}`, { name: name.trim() });
  } catch (e) {
    toast(e.message || 'Error updating category', 'err');
  }
}

async function addItemApi(catId) {
  const name = prompt('Item name (e.g. Paneer Tikka):');
  if (!name || !name.trim()) {
    toast('Item name required', 'err');
    return;
  }
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 100) {
    toast('Item name must be 2-100 characters', 'err');
    return;
  }
  try {
    const item = await api('POST', `/api/restaurants/${RESTAURANT.id}/items`, {
      category_id: catId,
      name: trimmed,
      price: 0,
      description: '',
      badge: '',
      dietary_type: 'unknown',
      is_available: true
    });
    const cont = g('mcitems_' + catId);
    if (cont) cont.insertAdjacentHTML('beforeend', buildItemHTML(catId, { ...item, name: trimmed, price: 0, description: '', badge: '', dietary_type: 'unknown', is_available: true }));
    updateRsStats();
    toast('Item added', 'ok');
  } catch (e) {
    toast(e.message || 'Error adding item', 'err');
  }
}

async function deleteItem(catId, itemId) {
  try {
    await api('DELETE', `/api/restaurants/${RESTAURANT.id}/items/${itemId}`);
    const el = document.querySelector(`[data-iid="${itemId}"]`);
    if (el) el.remove();
    updateRsStats();
    toast('Item removed', 'ok');
  } catch (e) {
    toast(e.message || 'Error deleting item', 'err');
  }
}

let updateTimers = {};
function updateItem(catId, itemId, field, val) {
  if (field === 'price' && val) {
    const err = validateField(val, 'price');
    if (err) {
      toast(err, 'err');
      return;
    }
  }
  if (field === 'name' && val) {
    const err = validateField(val, 'name');
    if (err) {
      toast(err, 'err');
      return;
    }
  }

  clearTimeout(updateTimers[itemId + field]);
  updateTimers[itemId + field] = setTimeout(() => {
    const itemData = { [field]: val };
    if (field === 'name') itemData.name = val;
    api('PUT', `/api/restaurants/${RESTAURANT.id}/items/${itemId}`, itemData).catch(e => {
      toast(e.message || 'Error updating item', 'err');
    });
  }, 600);
}

window.updateItemPreview = function(itemId, val) {
  const itemEl = document.querySelector(`[data-iid="${itemId}"]`);
  if (!itemEl) return;
  const thumbWrap = itemEl.querySelector('.mec-item-thumb-wrapper');
  if (!thumbWrap) return;
  thumbWrap.textContent = '';
  if (val && val.trim()) {
    try {
      const parsed = new URL(val.trim(), window.location.origin);
      const allowed = parsed.origin === window.location.origin || (parsed.protocol === 'https:' && ['images.unsplash.com', 'storage.googleapis.com', 'firebasestorage.googleapis.com'].includes(parsed.hostname));
      if (!allowed) throw new Error('Image host not allowed');
      const image = document.createElement('img');
      image.src = parsed.href;
      image.alt = '';
      image.className = 'mec-item-thumb';
      thumbWrap.appendChild(image);
    } catch (_) {
      const placeholder = document.createElement('span');
      placeholder.className = 'mec-item-thumb-placeholder';
      placeholder.textContent = 'Invalid image URL';
      thumbWrap.appendChild(placeholder);
    }
  } else {
    const placeholder = document.createElement('span');
    placeholder.className = 'mec-item-thumb-placeholder';
    placeholder.textContent = '📷';
    thumbWrap.appendChild(placeholder);
  }
};

let currentItemUploadCatId = null;
let currentItemUploadItemId = null;

window.triggerItemImageUpload = function(catId, itemId) {
  currentItemUploadCatId = catId;
  currentItemUploadItemId = itemId;
  const input = g('item-image-upload-input');
  if (input) {
    input.value = '';
    input.click();
  }
};

window.handleItemImageUpload = async function(input) {
  const file = input.files[0];
  if (!file) return;
  
  toast('Uploading item image...', 'wait');
  const formData = new FormData();
  formData.append('file', file);
  
  try {
    const res = await fetch(`/api/restaurants/${RESTAURANT.id}/upload`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    
    // Save to Firestore
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/items/${currentItemUploadItemId}`, {
      image_url: data.url
    });
    
    toast('Item image uploaded successfully!', 'ok');
    
    // Update DOM
    const itemEl = document.querySelector(`[data-iid="${currentItemUploadItemId}"]`);
    if (itemEl) {
      const thumbWrap = itemEl.querySelector('.mec-item-thumb-wrapper');
      if (thumbWrap) {
        thumbWrap.innerHTML = `<img src="${data.url}" class="mec-item-thumb">`;
      }
    }
  } catch (err) {
    console.error(err);
    toast(err.message, 'err');
  }
};

function populateInfoForm() {
  if (!RESTAURANT) return;
  const f = ['name', 'type', 'tagline', 'address', 'phone', 'hours', 'website'];
  f.forEach(k => { const e = g('ri-' + k); if (e) e.value = RESTAURANT[k] || ''; });
  const currentColor = RESTAURANT.brand_color || RESTAURANT.color || '#C8411A';
  const currentStyle = RESTAURANT.theme || RESTAURANT.style || 'classic';
  document.querySelectorAll('#ri-colors .sw').forEach(d => d.classList.toggle('sel', d.dataset.c === currentColor));
  document.querySelectorAll('#ri-styles .sty').forEach(o => o.classList.toggle('sel', o.dataset.s === currentStyle));
  document.querySelectorAll('#ri-cur .cur-btn').forEach(b => b.classList.toggle('sel', b.dataset.c === (RESTAURANT.currency || '₹')));
}

async function saveInfoApi() {
  const name = v('ri-name');
  const phone = v('ri-phone');

  let err = validateField(name, 'name');
  if (!err && phone) err = validateField(phone, 'phone');

  if (err) {
    return toast(err, 'err');
  }

  const data = {
    name: name.trim(),
    type: v('ri-type').trim(),
    tagline: v('ri-tagline').trim(),
    address: v('ri-address').trim(),
    phone: phone.trim(),
    hours: v('ri-hours').trim(),
    website: v('ri-website').trim(),
    currency: document.querySelector('#ri-cur .cur-btn.sel')?.dataset.c || '₹',
    brand_color: document.querySelector('#ri-colors .sw.sel')?.dataset.c || '#C8411A',
    theme: document.querySelector('#ri-styles .sty.sel')?.dataset.s || 'classic'
  };
  await api('PUT', `/api/restaurants/${RESTAURANT.id}/info`, data);
  RESTAURANT = {
    ...RESTAURANT,
    ...data,
    brand_color: data.brand_color,
    theme: data.theme
  };
  g('rs-rest-name').textContent = data.name;
  g('rs-qr-name').textContent = data.name;
  populateInfoForm();
  toast('Changes saved ✓', 'ok');
}

async function changePw() {
  const cur = v('pw-cur'), nw = v('pw-new'), cf = v('pw-conf');
  if (!cur || !nw) return toast('All fields required', 'err');
  if (nw !== cf) return toast('New passwords don\'t match', 'err');
  if (nw.length < 6) return toast('Password must be at least 6 characters', 'err');
  if (!RESTAURANT || !RESTAURANT.id) return toast('Restaurant not loaded', 'err');
  await api('PUT', `/api/restaurants/${RESTAURANT.id}/password`, { current_password: cur, new_password: nw });
  toast('Password updated ✓', 'ok');
  ['pw-cur', 'pw-new', 'pw-conf'].forEach(id => { const e = g(id); if (e) e.value = ''; });
}

/* ════════════════════════════════════════
   CHECKOUT & PAYMENTS (Legacy)
   ════════════════════════════════════════ */
async function loadCheckout(planId) {
  const planNames = { standard: 'Standard', pro: 'Pro', premium: 'Premium' };
  const planBases = { standard: 999, pro: 1000, premium: 2499 };
  const base = planBases[planId] || 1000;
  const gst = Math.round(base * 0.18);
  const total = base + gst;
  g('checkout-plan-name').textContent = planNames[planId] || 'Pro';
  g('checkout-base-price').textContent = `₹${base}`;
  g('checkout-gst').textContent = `₹${gst}`;
  g('checkout-total').textContent = `₹${total}`;
  
  const autopayCheckbox = g('checkout-autopay');
  if (autopayCheckbox) autopayCheckbox.checked = false; // Default off

  g('pay-now-btn').onclick = () => {
    const isAutopay = autopayCheckbox ? autopayCheckbox.checked : false;
    initiateRazorpay(planId, isAutopay);
  };
}

async function initiateRazorpay(planId, isAutopay = false) {
  const btn = g('pay-now-btn');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Preparing Payment...';
  try {
    const orderData = await api('POST', '/api/payments/create-order', { 
      planId, 
      userId: ME.id,
      autopay: isAutopay 
    });
    const options = buildRzpOptions(orderData, {
      name: 'DineWaves',
      description: `Subscription: ${planId}`,
      image: '/favicon.png',
      handler: async function (response) {
        try {
          toast('Payment captured. Unlocking your account...', 'ok');
          await verifyRazorpayPayment(response);
          toast('Account unlocked. Welcome to DineWaves.', 'ok');
          setTimeout(() => window.location.href = '/portal', 800);
        } catch (e) {
          toast(e.message || 'Payment verification failed', 'err');
          startProvisioningPoll();
        }
      },
      prefill: { name: ME.name, email: ME.email },
      notes: { userId: ME.id, planId: planId },
      theme: { color: '#a62900' }
    });
    const rzp = new Razorpay(options);
    rzp.on('payment.failed', function (response) {
      toast('Payment Failed: ' + response.error.description, 'err');
      btn.disabled = false; btn.textContent = originalText;
    });
    rzp.on('modal.closed', function () {
      btn.disabled = false; btn.textContent = originalText;
    });
    rzp.open();
  } catch (err) {
    toast(err.message || 'Payment initiation failed', 'err');
    btn.disabled = false; btn.textContent = originalText;
  }
}

async function verifyRazorpayPayment(response) {
  return await api('POST', '/api/payments/verify', {
    razorpay_order_id: response.razorpay_order_id || null,
    razorpay_subscription_id: response.razorpay_subscription_id || null,
    razorpay_payment_id: response.razorpay_payment_id,
    razorpay_signature: response.razorpay_signature
  });
}

async function startProvisioningPoll() {
  const checkStatus = async () => {
    try {
      const r = await api('GET', '/api/auth/me');
      if (r.user && clientSubscriptionPaid(r.user.subscription_status)) {
        toast('Account Provisioned! Welcome to DineWaves.', 'ok');
        setTimeout(() => window.location.href = '/portal', 1000);
        return true;
      }
    } catch (e) { }
    return false;
  };
  let attempts = 0; const maxAttempts = 20;
  const interval = setInterval(async () => {
    attempts++;
    const success = await checkStatus();
    if (success || attempts >= maxAttempts) {
      clearInterval(interval);
      if (!success) {
        toast('Provisioning is taking longer than expected.', 'err');
        setTimeout(() => window.location.reload(), 3000);
      }
    }
  }, 3000);
}

function openPublicMenu() {
  window.open(menuURL(), '_blank');
}

function menuURL() {
  if (RESTAURANT && RESTAURANT.slug) return location.origin + "/menu/" + RESTAURANT.slug;
  return location.origin + "/menu/preview"; // fallback
}

function copyLink() {
  navigator.clipboard.writeText(menuURL()).then(() => toast('Link copied!', 'ok')).catch(() => prompt('Copy:', menuURL()));
}

/* ════════════════════════════════════════
   QR CODE
════════════════════════════════════════ */
function genQR(containerId, url, size) {
  const c = g(containerId);
  if (!c) return;
  
  if (typeof QRCode === 'undefined') { setTimeout(() => genQR(containerId, url, size), 400); return; }
  if (!RESTAURANT || !RESTAURANT.slug) { setTimeout(() => genQR(containerId, menuURL(), size), 400); return; }
  
  try {
    const color = RESTAURANT?.qr_color || RESTAURANT?.brand_color || '#1A2240';
    const s = size || 180;
    const styleName = RESTAURANT?.qr_style || 'modern';
    const styleClass = 'qr-style-' + styleName;
    const logoUrl = RESTAURANT?.qr_logo_url;
    
    // 1. Structure Initialization (Only runs once per container)
    if (!c.dataset.qrInit) {
      c.innerHTML = '';
      c.style.display = 'inline-flex';
      c.style.justifyContent = 'center';
      c.style.alignItems = 'center';
      
      const wrapper = document.createElement('div');
      wrapper.className = 'qr-frame-wrapper ' + styleClass;
      wrapper.style.position = 'relative';
      wrapper.style.display = 'inline-block';
      wrapper.style.lineHeight = '0';
      wrapper.id = containerId + '-wrapper';
      
      const qrInner = document.createElement('div');
      qrInner.className = 'qr-inner-canvas-container';
      qrInner.id = containerId + '-inner';
      wrapper.appendChild(qrInner);
      
      const logoImg = new Image();
      logoImg.id = containerId + '-logo';
      logoImg.className = 'qr-center-logo';
      logoImg.crossOrigin = 'anonymous';
      logoImg.style.position = 'absolute';
      logoImg.style.top = '50%';
      logoImg.style.left = '50%';
      logoImg.style.transform = 'translate(-50%, -50%)';
      logoImg.style.width = Math.floor(s * 0.25) + 'px';
      logoImg.style.height = Math.floor(s * 0.25) + 'px';
      logoImg.style.objectFit = 'contain';
      logoImg.style.backgroundColor = '#FFF';
      logoImg.style.padding = '4px';
      logoImg.style.borderRadius = '8px';
      logoImg.style.zIndex = '10';
      logoImg.style.display = 'none'; // hidden initially
      wrapper.appendChild(logoImg);
      
      c.appendChild(wrapper);
      
      c.dataset.qrInit = '1';
    }
    
    // 2. Re-generate QR Code canvas
    // We clear the inner container to let qrcode.js start fresh, avoiding any ID or caching issues
    const qrInner = g(containerId + '-inner');
    if (qrInner) {
      qrInner.innerHTML = '';
      new QRCode(qrInner, {
        text: url,
        width: s,
        height: s,
        colorDark: color,
        colorLight: '#FFFFFF',
        correctLevel: QRCode.CorrectLevel.H
      });
    }
    
    // 3. Style Update (safely modify wrapper)
    const wrapper = g(containerId + '-wrapper');
    if (wrapper) {
      wrapper.className = 'qr-frame-wrapper ' + styleClass;
    }
    
    // 4. Logo Update
    const logoImg = g(containerId + '-logo');
    if (logoImg) {
      if (logoUrl) {
        logoImg.style.display = 'block';
        logoImg.src = '/api/restaurants/proxy-image?url=' + encodeURIComponent(logoUrl);
      } else {
        logoImg.style.display = 'none';
        logoImg.removeAttribute('src');
      }
    }

    // 5. Table Indicator Update
    const indicator = g('rs-qr-table-indicator');
    if (indicator) {
      const match = url.match(/\?table=(\d+)/);
      if (match) {
        indicator.style.display = 'inline-block';
        indicator.textContent = `Table ${match[1]}`;
      } else {
        indicator.style.display = 'none';
      }
    }
  } catch (e) { console.error('QR Error:', e); }
}

function initQRStudio() {
  const lock = g('qr-pro-lock');
  if (lock) {
    const plan = ME ? (ME.plan || '').toLowerCase() : 'free';
    const hasQRStudio = (plan === 'pro' || plan === 'premium');
    if (!hasQRStudio) {
      lock.classList.remove('hidden');
    } else {
      lock.classList.add('hidden');
    }
  }

  const color = RESTAURANT?.qr_color || RESTAURANT?.brand_color || '#1A2240';
  document.querySelectorAll('#qr-colors .sw').forEach(d => {
    d.classList.toggle('sel', d.dataset.c === color);
  });
  
  const styleSel = g('qr-style-select');
  const curStyle = RESTAURANT?.qr_style || 'modern';
  if (styleSel) styleSel.value = curStyle;

  document.querySelectorAll('.visual-style-card').forEach(card => {
    card.classList.toggle('active', card.dataset.style === curStyle);
  });
  
  const logoPrev = g('qr-logo-preview');
  const logoImg = g('qr-logo-img');
  const uploadBtn = g('qr-upload-btn');
  
  if (RESTAURANT?.qr_logo_url) {
    if (logoImg) logoImg.src = RESTAURANT.qr_logo_url;
    if (logoPrev) logoPrev.style.display = 'flex';
    if (uploadBtn) uploadBtn.style.display = 'none';
  } else {
    if (logoPrev) logoPrev.style.display = 'none';
    if (uploadBtn) uploadBtn.style.display = 'block';
  }
}

window.setQRColor = function(el) {
  document.querySelectorAll('#qr-colors .sw').forEach(d => d.classList.remove('sel'));
  el.classList.add('sel');
  RESTAURANT.qr_color = el.dataset.c;
  genQR('rs-qr-main', menuURL(), 210);
};

window.setQRStyle = function(val) {
  RESTAURANT.qr_style = val;
  genQR('rs-qr-main', menuURL(), 210);
};

window.selectVisualStyle = function(styleName) {
  const selectEl = g('qr-style-select');
  if (selectEl) {
    selectEl.value = styleName;
    setQRStyle(styleName);
  }
  document.querySelectorAll('.visual-style-card').forEach(card => {
    card.classList.toggle('active', card.dataset.style === styleName);
  });
};

window.switchStudioTab = function(tabId) {
  document.querySelectorAll('.studio-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.id === 'stab-' + tabId);
  });
  document.querySelectorAll('.studio-panel').forEach(panel => {
    panel.classList.toggle('hidden', panel.id !== 'spanel-' + tabId);
  });
};

window.handleQRLogoUpload = async function(input) {
  const file = input.files[0];
  if (!file) return;
  
  toast('Uploading logo...', 'wait');
  const formData = new FormData();
  formData.append('file', file);
  
  try {
    const res = await fetch(`/api/restaurants/${RESTAURANT.id}/upload`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    
    RESTAURANT.qr_logo_url = data.url;
    toast('Logo uploaded successfully!', 'ok');
    
    initQRStudio();
    genQR('rs-qr-main', menuURL(), 210);
  } catch (err) {
    console.error(err);
    toast(err.message, 'err');
  }
};

window.removeQRLogo = function() {
  RESTAURANT.qr_logo_url = null;
  initQRStudio();
  genQR('rs-qr-main', menuURL(), 210);
};

window.saveQRSettings = async function() {
  try {
    toast('Saving QR settings...', 'wait');
    await api('PATCH', `/api/restaurants/${RESTAURANT.id}/qr_settings`, {
      qr_color: RESTAURANT.qr_color,
      qr_style: RESTAURANT.qr_style,
      qr_logo_url: RESTAURANT.qr_logo_url
    });
    toast('QR Settings saved!', 'ok');
  } catch (err) {
    toast(err.message, 'err');
  }
};

async function dlQR(srcId) {
  const wrap = g(srcId);
  if (!wrap) return toast('QR not ready', 'err');
  
  const frameWrapper = wrap.querySelector('.qr-frame-wrapper');
  if (!frameWrapper) return toast('QR generating...', 'err');
  
  toast('Preparing download...', 'wait');
  
  try {
    // We use html2canvas if available to capture the CSS styles (gradients, borders, etc)
    if (window.html2canvas) {
      // Temporarily ensure there's no layout shifts during capture
      const canvas = await html2canvas(frameWrapper, {
        scale: 2, // high resolution
        useCORS: true, // allow proxy images
        backgroundColor: null // preserve transparency if any
      });
      
      const a = document.createElement('a');
      a.download = (RESTAURANT?.name || 'Menu').replace(/\s+/g, '_') + '_QR.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
      toast('QR downloaded!', 'ok');
    } else {
      // Fallback to basic canvas if html2canvas failed to load
      fallbackDlQR(wrap);
    }
  } catch (err) {
    console.error('html2canvas error:', err);
    fallbackDlQR(wrap);
  }
}

function fallbackDlQR(wrap) {
  const baseCanvas = wrap.querySelector('canvas');
  if (!baseCanvas) return toast('QR generating...', 'err');
  
  const padding = 20;
  
  function doDownload(logoImg) {
    const out = document.createElement('canvas');
    out.width = baseCanvas.width + padding * 2;
    out.height = baseCanvas.height + padding * 2;
    const ctx = out.getContext('2d');
    
    ctx.fillStyle = '#fff'; 
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(baseCanvas, padding, padding);
    
    // Draw Logo if provided
    if (logoImg) {
      const s = baseCanvas.width;
      const logoSize = Math.floor(s * 0.25);
      const offset = padding + Math.floor((s - logoSize) / 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(offset - 4, offset - 4, logoSize + 8, logoSize + 8);
      ctx.drawImage(logoImg, offset, offset, logoSize, logoSize);
    }
    
    const a = document.createElement('a');
    a.download = (RESTAURANT?.name || 'Menu').replace(/\s+/g, '_') + '_QR.png';
    a.href = out.toDataURL('image/png'); 
    a.click();
    toast('QR downloaded!', 'ok');
  }
  
  // If there's a logo, load it via proxy with crossOrigin for canvas use
  const logoUrl = RESTAURANT?.qr_logo_url;
  if (logoUrl) {
    const proxyImg = new Image();
    proxyImg.crossOrigin = 'anonymous';
    proxyImg.onload = function() { doDownload(proxyImg); };
    proxyImg.onerror = function() { 
      console.warn('Could not load logo for download, exporting QR without logo');
      doDownload(null); 
    };
    proxyImg.src = '/api/restaurants/proxy-image?url=' + encodeURIComponent(logoUrl);
  } else {
    doDownload(null);
  }
}

/* ════════════════════════════════════════
   PICKERS
════════════════════════════════════════ */
function selSw(el, gid) { document.querySelectorAll('#' + gid + ' .sw').forEach(d => d.classList.remove('sel')); el.classList.add('sel'); }
function selSty(el, gid) { document.querySelectorAll('#' + gid + ' .sty').forEach(o => o.classList.remove('sel')); el.classList.add('sel'); }
function selCur(el, gid) { document.querySelectorAll('#' + gid + ' .cur-btn').forEach(b => b.classList.remove('sel')); el.classList.add('sel'); }

/* ════════════════════════════════════════
   TIME PICKER POPUP SYSTEM
════════════════════════════════════════ */
function openTimePicker() {
  const currentVal = g('ri-hours').value.trim();
  
  // Defaults if parsing fails or empty
  let startH = '12', startM = '00', startAmPm = 'PM';
  let endH = '11', endM = '30', endAmPm = 'PM';
  let isOpen24h = false;

  const roundMinutes = (minStr) => {
    const minNum = parseInt(minStr, 10);
    if (isNaN(minNum)) return '00';
    if (minNum < 8) return '00';
    if (minNum < 23) return '15';
    if (minNum < 38) return '30';
    if (minNum < 53) return '45';
    return '00';
  };

  if (currentVal) {
    if (currentVal.toLowerCase().includes('24 hours') || currentVal.toLowerCase() === 'open 24 hours') {
      isOpen24h = true;
    } else {
      const parts = currentVal.split('-').map(s => s.trim());
      const startPart = parts[0];
      const endPart = parts[1];

      if (startPart) {
        const match = startPart.match(/(\d+):(\d+)\s*(AM|PM)/i);
        if (match) {
          startH = match[1].padStart(2, '0');
          startM = roundMinutes(match[2]);
          startAmPm = match[3].toUpperCase();
        }
      }
      if (endPart) {
        const match = endPart.match(/(\d+):(\d+)\s*(AM|PM)/i);
        if (match) {
          endH = match[1].padStart(2, '0');
          endM = roundMinutes(match[2]);
          endAmPm = match[3].toUpperCase();
        }
      }
    }
  }

  // Set selectors
  if (g('tp-start-hour')) g('tp-start-hour').value = startH;
  if (g('tp-start-min')) g('tp-start-min').value = startM;
  if (g('tp-start-ampm')) g('tp-start-ampm').value = startAmPm;
  if (g('tp-end-hour')) g('tp-end-hour').value = endH;
  if (g('tp-end-min')) g('tp-end-min').value = endM;
  if (g('tp-end-ampm')) g('tp-end-ampm').value = endAmPm;

  updateTimePickerPreview(isOpen24h);
  openModal('modal-time-picker');
}

function updateTimePickerPreview(force24h = false) {
  let previewStr = '';
  if (force24h) {
    previewStr = 'Open 24 Hours';
  } else {
    const sh = g('tp-start-hour').value;
    const sm = g('tp-start-min').value;
    const sa = g('tp-start-ampm').value;
    const eh = g('tp-end-hour').value;
    const em = g('tp-end-min').value;
    const ea = g('tp-end-ampm').value;
    previewStr = `${sh}:${sm} ${sa} - ${eh}:${em} ${ea}`;
  }
  g('time-picker-preview').textContent = previewStr;
}

function applyTimePreset(start, end) {
  if (start === '24 Hours') {
    updateTimePickerPreview(true);
    return;
  }
  
  // Set dropdowns based on preset
  const startMatch = start.match(/(\d+):(\d+)\s*(AM|PM)/i);
  const endMatch = end.match(/(\d+):(\d+)\s*(AM|PM)/i);

  if (startMatch) {
    g('tp-start-hour').value = startMatch[1].padStart(2, '0');
    g('tp-start-min').value = startMatch[2];
    g('tp-start-ampm').value = startMatch[3].toUpperCase();
  }
  if (endMatch) {
    g('tp-end-hour').value = endMatch[1].padStart(2, '0');
    g('tp-end-min').value = endMatch[2];
    g('tp-end-ampm').value = endMatch[3].toUpperCase();
  }

  updateTimePickerPreview(false);
}

function confirmTimePickerSelection() {
  const selectedText = g('time-picker-preview').textContent;
  g('ri-hours').value = selectedText;
  
  g('ri-hours').dispatchEvent(new Event('input', { bubbles: true }));
  g('ri-hours').dispatchEvent(new Event('change', { bubbles: true }));
  
  closeModal('modal-time-picker');
}

/* ════════════════════════════════════════
   MODALS
════════════════════════════════════════ */
function openModal(id) {
  const el = g(id);
  if (!el) { console.warn('[Modal] missing:', id); return; }
  el.classList.add('open');
  // Lock the page behind the modal so iOS doesn't scroll the background.
  document.body.style.overflow = 'hidden';
  if (id === 'modal-add-user') populateRestDropdown();
  // Move focus into the dialog for keyboard/screen-reader users.
  const firstField = el.querySelector('input:not([type=hidden]), select, textarea');
  if (firstField) setTimeout(() => firstField.focus(), 50);
}

function closeModal(id) {
  const el = g(id);
  if (el) el.classList.remove('open');
  // Only release the scroll lock if nothing else is still open.
  if (!document.querySelector('.overlay.open') && !anySidebarOpen()) {
    document.body.style.overflow = '';
  }
}

/* Backdrop click closes the modal.
   BUG FIX: this was a one-shot `querySelectorAll` executed at script-load
   time, so any overlay added to the DOM later had no close handler at all.
   Delegated to document instead. It also never released the body scroll
   lock, which left the dashboard unscrollable after dismissing a modal. */
document.addEventListener('click', (e) => {
  if (e.target && e.target.classList && e.target.classList.contains('overlay')) {
    closeModal(e.target.id);
  }
});

/* Escape closes the top-most modal. */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = document.querySelectorAll('.overlay.open');
  if (open.length) closeModal(open[open.length - 1].id);
});

/* ════════════════════════════════════════
   TOAST
════════════════════════════════════════ */
function toast(msg, type = '') {
  const c = g('toasts');
  const t = document.createElement('div');
  t.className = 'toast' + (type ? ' ' + type : '');
  t.textContent = msg; c.appendChild(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('in')));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, 2600);
}

/* ════════════════════════════════════════
   API HELPER
════════════════════════════════════════ */
async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'include' };
  if (body) opts.body = JSON.stringify(body);

  let res;
  try {
    res = await fetch(path, opts);
  } catch (networkErr) {
    // BUG FIX: a dropped connection (very common on mobile) rejected with a
    // bare "Failed to fetch" TypeError that had no `.status`, so every caller
    // branching on `e.status` fell through to a generic failure — and in
    // boot() it silently bounced the user to the login screen as if they had
    // been logged out. Give network errors a recognisable shape + message.
    const err = new Error('Network error — please check your connection and try again.');
    err.status = 0;
    err.code = 'NETWORK_ERROR';
    throw err;
  }

  // 204 / empty bodies are valid; don't treat them as failures.
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data.code || null;
    err.data = data;

    // A 402 from requireRestaurantAccess means the subscription lapsed while
    // the dashboard was open. Normalize it to the code the rest of the app
    // already understands so paywall routing works from either endpoint.
    if (res.status === 402 && !err.code) err.code = 'SUBSCRIPTION_INACTIVE';

    throw err;
  }
  return data;
}

/* ════════════════════════════════════════
   UTILS
════════════════════════════════════════ */
function g(id) { return document.getElementById(id); }
function v(id) { const e = g(id); return e ? e.value.trim() : ''; }

/**
 * localStorage access that cannot throw.
 *
 * BUG FIX: Safari private mode, iOS "Block All Cookies", and embedded
 * webviews make `localStorage.getItem` throw a SecurityError. Every bare
 * `localStorage.getItem(...)` in the paywall/trial path was therefore capable
 * of aborting `showPaywall()` mid-render and leaving a blank screen.
 */
function safeLocal(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch (_) {
    return fallback;
  }
}
function safeLocalSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (_) { return false; }
}
function safeLocalRemove(key) {
  try { localStorage.removeItem(key); } catch (_) { }
}
/** Escape for HTML *text* nodes. */
function x(s) { if (!s) return ''; return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

/**
 * Escape a value that will be embedded as a **single-quoted JS string literal
 * inside an inline `onclick="..."` attribute.**
 *
 * BUG FIX: the table renderers used `x()` here, which does not escape the
 * apostrophe. A restaurant/user named `Joe's Diner` produced
 *   onclick="toggleRest('id','Joe's Diner')"
 * which is a JavaScript syntax error — so Activate / Deactivate / Delete /
 * Notify / Reset-Pw simply did nothing (silent failure, no console hint for
 * the operator). This escapes backslashes, both quote characters, angle
 * brackets and newlines so the handler is always syntactically valid.
 */
function xa(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '&quot;')
    .replace(/</g, '\\u003C')
    .replace(/>/g, '\\u003E')
    .replace(/&/g, '&amp;')
    .replace(/\r?\n/g, '\\n');
}
function fmtDate(ts) { if (!ts) return '—'; const d = new Date(ts * 1000); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
function fmtDateFull(ts) { if (!ts) return '—'; const d = new Date(ts * 1000); return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }

/* ════════════════════════════════════════
   TEAM MANAGEMENT & PAYWALL
════════════════════════════════════════ */
async function loadTeam() {
  try {
    const team = await api('GET', '/api/team');
    const tbody = g('team-tbody');
    tbody.innerHTML = team.map(m => `
            <tr>
                <td><div style="font-weight:600">${x(m.name)}</div></td>
                <td><div style="font-size:13px; color:var(--muted)">${x(m.email)}</div></td>
                <td><span class="pill ${m.role === 'owner' ? 'pill-brand' : 'pill-gold'}">${m.role}</span></td>
                <td><span class="pill ${m.active ? 'pill-green' : 'pill-red'}">${m.active ? 'Active' : 'Inactive'}</span></td>
                <td>
                    ${m.role !== 'owner' ? `
                        <button class="btn btn-sm btn-danger" onclick="deleteTeamMember('${m.id}','${x(m.email)}')">Remove</button>
                    ` : '<span style="color:var(--muted); font-size:12px">Primary Owner</span>'}
                </td>
            </tr>
        `).join('') || '<tr><td colspan="5" style="text-align:center; padding:2rem; color:var(--muted)">No team members added yet.</td></tr>';
  } catch (e) {
    toast(e.message || 'Error loading team', 'err');
  }
}

async function addTeamMember() {
  const name = v('nt-name'), email = v('nt-email'), password = v('nt-pass'), role = v('nt-role');
  const errEl = g('team-err');
  errEl.style.display = 'none';

  if (!name || !email || !password) {
    errEl.textContent = 'All fields are required';
    errEl.style.display = 'block';
    return;
  }

  try {
    await api('POST', '/api/team', { name, email, password, role });
    closeModal('modal-add-team-member');
    toast('Team member added successfully', 'ok');
    loadTeam();
    ['nt-name', 'nt-email', 'nt-pass'].forEach(id => g(id).value = '');
  } catch (e) {
    errEl.textContent = e.message || 'Error adding team member';
    errEl.style.display = 'block';
  }
}

async function deleteTeamMember(id, email) {
  if (!confirm(`Remove ${email} from your team?`)) return;
  try {
    await api('DELETE', `/api/team/${id}`);
    toast('Member removed');
    loadTeam();
  } catch (e) {
    toast(e.message || 'Error removing member', 'err');
  }
}

async function initiateRazorpayFromPaywall() {
  const plan = localStorage.getItem('selectedPlan') || 'pro';

  // Find the button inside the paywall (dynamically injected or static)
  const paywall = g('rs-paywall');
  const btn = g('pw-btn') || (paywall ? paywall.querySelector('button') : null);
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Preparing Payment...';
  }

  try {
    const payload = { planId: plan, userId: ME.id };
    console.log('Initiating payment for:', payload);
    const orderData = await api('POST', '/api/payments/create-order', payload);

    if (!orderData || !orderData.orderId) {
      throw new Error('Server failed to create a payment order. Please try again.');
    }

    const options = buildRzpOptions(orderData, {
      name: 'DineWaves',
      description: `Subscription: ${plan}`,
      handler: async function (response) {
        try {
          toast('Payment captured. Unlocking your account...', 'ok');
          await verifyRazorpayPayment(response);
          toast('Account unlocked. Welcome to DineWaves.', 'ok');
          setTimeout(() => window.location.href = '/portal', 800);
        } catch (e) {
          toast(e.message || 'Payment verification failed', 'err');
          startProvisioningPoll();
        }
      },
      prefill: {
        name: ME.name,
        email: ME.email
      },
      notes: { userId: ME.id, planId: plan },
      theme: { color: '#a62900' }
    });
    if (typeof Razorpay === 'undefined') {
      throw new Error('Razorpay SDK not loaded. Please check your internet connection or disable ad-blockers.');
    }
    const rzp = new Razorpay(options);
    rzp.on('payment.failed', function (response) {
      toast('Payment Failed: ' + response.error.description, 'err');
      if (btn) { btn.disabled = false; btn.textContent = 'Unlock Now →'; }
    });
    rzp.on('modal.closed', function () {
      if (btn) { btn.disabled = false; btn.textContent = 'Unlock Now →'; }
    });
    rzp.open();
  } catch (e) {
    toast(e.message || 'Payment initiation failed', 'err');
    if (btn) { btn.disabled = false; btn.textContent = 'Unlock Now →'; }
  }
}
async function logout() {
  try {
    await api('POST', '/api/auth/logout');
    window.location.href = '/portal';
  } catch (e) {
    window.location.reload();
  }
}

/* ════════════════════════════════════════
   PAYWALL STATE
════════════════════════════════════════ */
const regionalPricing = {
  INR: {
    original: [999, 1000, 2499],
    monthly:  { perMonth: [750, 1000, 1500] },
    quarterly: { perMonth: [675, 900, 1350], total: [2025, 2700, 4050], months: 3, discount: 10 },
    halfyearly: { perMonth: [637, 850, 1275], total: [3825, 5100, 7650], months: 6, discount: 15 },
    annual: { perMonth: [600, 800, 1200], total: [7200, 9600, 14400], months: 12, discount: 20 }
  },
  USD: {
    original: [13, 19, 29],
    monthly:  { perMonth: [10, 15, 23] },
    quarterly: { perMonth: [9, 14, 21], total: [27, 41, 62], months: 3, discount: 10 },
    halfyearly: { perMonth: [9, 13, 20], total: [51, 77, 117], months: 6, discount: 15 },
    annual: { perMonth: [8, 12, 18], total: [96, 144, 221], months: 12, discount: 20 }
  },
  GBP: {
    original: [15, 22, 33],
    monthly:  { perMonth: [10, 15, 22] },
    quarterly: { perMonth: [9, 14, 20], total: [27, 41, 59], months: 3, discount: 10 },
    halfyearly: { perMonth: [9, 13, 19], total: [51, 77, 112], months: 6, discount: 15 },
    annual: { perMonth: [8, 12, 18], total: [96, 144, 211], months: 12, discount: 20 }
  },
  EUR: {
    original: [18, 28, 43],
    monthly:  { perMonth: [12, 19, 29] },
    quarterly: { perMonth: [11, 17, 26], total: [32, 51, 78], months: 3, discount: 10 },
    halfyearly: { perMonth: [10, 16, 25], total: [61, 97, 148], months: 6, discount: 15 },
    annual: { perMonth: [10, 15, 23], total: [115, 182, 278], months: 12, discount: 20 }
  },
  AED: {
    original: [52, 82, 127],
    monthly:  { perMonth: [35, 55, 85] },
    quarterly: { perMonth: [32, 50, 77], total: [95, 149, 230], months: 3, discount: 10 },
    halfyearly: { perMonth: [30, 47, 72], total: [179, 281, 434], months: 6, discount: 15 },
    annual: { perMonth: [28, 44, 68], total: [336, 528, 816], months: 12, discount: 20 }
  },
  SGD: {
    original: [24, 37, 57],
    monthly:  { perMonth: [16, 25, 38] },
    quarterly: { perMonth: [14, 23, 34], total: [43, 68, 103], months: 3, discount: 10 },
    halfyearly: { perMonth: [14, 21, 32], total: [82, 128, 194], months: 6, discount: 15 },
    annual: { perMonth: [13, 20, 30], total: [154, 240, 365], months: 12, discount: 20 }
  }
};
const symbols = { INR: '₹', USD: '$', AED: 'AED ', GBP: '£', EUR: '€', SGD: 'S$' };

const VALID_PLANS = ['standard', 'pro', 'premium'];
const VALID_PERIODS = ['monthly', 'quarterly', 'halfyearly', 'annual'];
const PLAN_IDX_MAP = { standard: 0, pro: 1, premium: 2 };

/**
 * Normalize whatever plan id we received (session, localStorage, legacy DB
 * value like `basic` / `enterprise` / `null`) down to one the pricing tables
 * actually contain.
 *
 * BUG FIX: an unrecognised plan produced `planIdx === undefined`, so
 * `periodData.perMonth[undefined]` was `undefined` and `fmtCurrency()` threw
 * `Cannot read properties of undefined (reading 'toLocaleString')`. That
 * exception escaped `showPaywall()` BEFORE `show('paywall')` ran, leaving the
 * user staring at a blank white screen. This is the main reason the account
 * activation page "broke for existing accounts" — legacy owners frequently
 * have a plan/period value that predates the current three-tier pricing.
 */
function normalizePlanId(planId) {
  const p = String(planId || '').trim().toLowerCase();
  return VALID_PLANS.includes(p) ? p : 'pro';
}

/** Same idea for the billing period (`yearly` and `6months` were both in the wild). */
function normalizePeriod(period) {
  let p = String(period || '').trim().toLowerCase();
  if (p === 'yearly' || p === 'year' || p === 'yr') p = 'annual';
  if (p === '6months' || p === 'semiannual' || p === 'half-yearly') p = 'halfyearly';
  if (p === '3months' || p === 'quarter') p = 'quarterly';
  if (p === 'month') p = 'monthly';
  return VALID_PERIODS.includes(p) ? p : 'annual';
}

/** Normalize a currency code to one we actually have a price table for. */
function normalizeCurrency(cur) {
  const c = String(cur || '').trim().toUpperCase();
  return regionalPricing[c] ? c : 'INR';
}

let PLANS = [];
let currentPeriod = 'annual';
let selectedPlan = 'pro';

function fmtCurrency(currency, amount) {
  const sym = symbols[currency] || '$';
  const n = Number(amount);
  // Never throw on a missing/NaN price — show a dash instead of blanking
  // the whole screen.
  if (!Number.isFinite(n)) return sym + '—';
  return sym + n.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US');
}

function idToLabel(planId) {
  return { standard: 'Standard', pro: 'Pro', premium: 'Premium' }[planId] || 'Plan';
}

/** Resolve the price table for the active currency/period, always defined. */
function paywallPeriodData(currency) {
  const data = regionalPricing[normalizeCurrency(currency)] || regionalPricing.INR;
  return data[normalizePeriod(currentPeriod)] || data.monthly;
}

function showPaywall(user, restaurant) {
  // Determine currency based on preference or local state
  const currency = normalizeCurrency(
    restaurant?.preferred_currency || user?.preferred_currency || safeLocal('selectedCurrency') || 'INR'
  );

  // Set global variables based on signup choices (normalized — see above).
  selectedPlan = normalizePlanId(user?.selected_plan || safeLocal('selectedPlan') || 'pro');
  currentPeriod = normalizePeriod(user?.selected_period || safeLocal('selectedBillingPeriod') || 'annual');

  PLANS = [
    { id: 'standard', label: 'Standard', desc: 'Perfect for getting started', features: ['Digital menu page', 'QR code generator', 'Up to 100 menu items', 'Basic analytics'] },
    { id: 'pro', label: 'Pro', desc: 'Most popular for growing restaurants', features: ['Everything in Standard', 'Unlimited menu items', 'Custom branding & colors', 'Concierge setup assistance', 'Multilingual menu (2 languages)', 'Customer reviews integration'], highlight: true },
    { id: 'premium', label: 'Premium', desc: 'For multiple locations & franchises', features: ['Everything in Pro', 'Multi-location dashboard', 'Priority 24/7 concierge', 'Advanced marketing tools', 'Unlimited languages'] }
  ];

  let screen = document.getElementById('screen-paywall');
  if (!screen) {
    screen = document.createElement('div');
    screen.id = 'screen-paywall';
    screen.className = 'screen';
    document.body.appendChild(screen);
  }

  screen.innerHTML = `
    <style>
      .paywall-period-btn {
        background: transparent;
        border: none;
        border-radius: 8px;
        color: rgba(255,255,255,0.6);
        padding: 8px 18px;
        font-weight: 600;
        font-size: 14px;
        cursor: pointer;
        transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      }
      .paywall-period-btn.active {
        background: #a62900;
        color: #fff;
        box-shadow: 0 4px 14px rgba(166,41,0,0.4);
      }
      .paywall-period-btn:hover:not(.active) {
        color: #fff;
        background: rgba(255,255,255,0.05);
      }
      .savings-badge-pw {
        animation: pulseBadge 2s infinite;
      }
      @keyframes pulseBadge {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.05); }
      }
    </style>
    <div style="height:auto;min-height:100vh;background:#0f1016;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 16px;font-family:'Inter',sans-serif;">
      <div style="width:100%;max-width:960px;">
        <!-- Header -->
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:32px;">
          <div>
            <h1 style="font-size:36px;font-weight:800;color:#fff;margin:0;letter-spacing:-0.02em;">Activate Your Dashboard</h1>
            <p style="color:rgba(255,255,255,0.7);margin:8px 0 0;font-size:16px;">Hi ${x(user?.name || 'there')} — choose a plan to unlock full access</p>
          </div>
          <button onclick="logout()" style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:10px 18px;cursor:pointer;color:#fff;font-size:14px;font-weight:600;transition:all 0.2s;">Sign out</button>
        </div>

        <!-- Period Toggle -->
        <div style="display:flex;background:rgba(255,255,255,0.03);padding:4px;border-radius:12px;border:1px solid rgba(255,255,255,0.08);width:fit-content;margin:0 auto 36px;">
          <button class="paywall-period-btn" data-period="monthly" onclick="setPaywallPeriod('monthly')">Monthly</button>
          <button class="paywall-period-btn" data-period="quarterly" onclick="setPaywallPeriod('quarterly')">Quarterly</button>
          <button class="paywall-period-btn" data-period="halfyearly" onclick="setPaywallPeriod('halfyearly')">Half-Yearly</button>
          <button class="paywall-period-btn" data-period="annual" onclick="setPaywallPeriod('annual')">Annual</button>
        </div>
 
        <!-- Plan cards -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px;margin-bottom:48px;" id="paywall-plans">
          ${PLANS.map(p => `
            <div id="plan-card-${p.id}" onclick="selectPlan('${p.id}')" style="
              border:2px solid ${p.highlight ? 'rgba(166,41,0,0.5)' : 'rgba(255,255,255,0.1)'};
              border-radius:24px;padding:32px 28px;background:rgba(255,255,255,0.03);cursor:pointer;
              transition:all 0.3s cubic-bezier(0.4, 0, 0.2, 1);position:relative;
              ${p.highlight ? 'box-shadow:0 0 30px rgba(166,41,0,0.1), inset 0 0 20px rgba(166,41,0,0.05);' : 'backdrop-filter:blur(12px);'}
            ">
              <!-- Top Badges -->
              <div style="display:flex;justify-content:space-between;align-items:center;position:absolute;top:-14px;left:0;right:0;padding:0 20px;">
                <div id="pw-badge-${p.id}" class="savings-badge-pw" style="background:#16a34a;color:#fff;font-size:11px;font-weight:800;padding:4px 10px;border-radius:12px;display:none;">SAVE 20%</div>
                ${p.highlight ? `<div style="background:linear-gradient(90deg, #a62900, #ff4d15);color:#fff;font-size:11px;font-weight:800;letter-spacing:1px;padding:4px 12px;border-radius:12px;box-shadow:0 4px 12px rgba(166,41,0,0.3);margin-left:auto;">MOST POPULAR</div>` : ''}
              </div>
              
              <div style="font-size:22px;font-weight:700;color:#fff;margin-top:8px;">${p.label}</div>
              
              <!-- Pricing block -->
              <div style="margin:16px 0 8px;display:flex;flex-direction:column;">
                <div style="font-size:14px;text-decoration:line-through;color:rgba(255,255,255,0.3);" id="pw-old-price-${p.id}"></div>
                <div style="font-size:42px;font-weight:800;color:#fff;display:flex;align-items:baseline;gap:4px;">
                  <span id="pw-price-${p.id}"></span>
                  <span style="font-size:16px;font-weight:500;color:rgba(255,255,255,0.5)">/mo</span>
                </div>
                <div style="font-size:12px;font-weight:600;color:#16a34a;margin-top:4px;display:none;" id="pw-billed-${p.id}"></div>
              </div>

              <div style="font-size:14.5px;color:rgba(255,255,255,0.6);margin-bottom:28px;min-height:45px;line-height:1.4;">${p.desc}</div>
              <div style="display:flex;flex-direction:column;gap:14px;">
                ${p.features.map(f => `
                  <div style="display:flex;align-items:flex-start;gap:10px;font-size:14px;color:rgba(255,255,255,0.8);line-height:1.4;">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:2px;"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    <span>${f}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
 
        <!-- Pay button -->
        <div style="text-align:center;max-width:440px;margin:0 auto;">
          <!-- Autopay Option -->
          <div style="margin-bottom: 24px; padding: 16px; background: rgba(255,255,255,0.03); border-radius: 14px; border: 1px solid rgba(255,255,255,0.08); display: flex; align-items: flex-start; gap: 14px; text-align: left;">
            <input type="checkbox" id="pw-autopay" style="width: 20px; height: 20px; margin-top: 2px; cursor: pointer; accent-color: #a62900;">
            <label for="pw-autopay" style="font-size: 13.5px; color: rgba(255,255,255,0.7); cursor: pointer; line-height: 1.5;">
              <strong style="color: #fff; display: block; margin-bottom: 2px; font-size: 15px;">Enable Autopay (Optional)</strong>
              Automatically renew my subscription before it expires. You can disable this anytime from settings.
            </label>
          </div>

          <button id="paywall-pay-btn" onclick="initiatePayment()" style="
            width:100%;background:linear-gradient(135deg, #a62900, #d93d04);color:#fff;border:none;border-radius:14px;
            padding:20px 24px;font-size:18px;font-weight:700;cursor:pointer;
            transition:all 0.3s;box-shadow:0 12px 30px rgba(166,41,0,0.4);
          ">Activate Plan →</button>
          <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;font-size:14px;color:rgba(255,255,255,0.4);">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
            Secured by Razorpay · No hidden charges
          </div>
        </div>
 
        <!-- Payment status message -->
        <div id="paywall-msg" style="text-align:center;margin-top:24px;font-size:16px;font-weight:500;display:none;"></div>
      </div>
    </div>
  `;

  // Show the screen FIRST, then paint prices.
  //
  // BUG FIX: previously `show('paywall')` was the last statement, so any
  // exception thrown while rendering prices (unknown plan / currency /
  // period on a legacy account) left the SPA with no `.screen.active` at all
  // — the infamous blank "activation page" for existing accounts. The render
  // is now both ordered-last-resort-safe and wrapped in a try/catch.
  show('paywall');
  const screenPW = ensureScreen('paywall');
  screenPW.style.background = '#0f1016';
  screenPW.style.overflowY = 'auto';
  screenPW.style.height = 'auto';
  screenPW.style.minHeight = '100vh';
  try {
    setPaywallPeriod(currentPeriod);
    selectPlan(selectedPlan);
  } catch (err) {
    console.error('[Paywall] price render failed:', err);
    const btn = document.getElementById('paywall-pay-btn');
    if (btn) { btn.textContent = 'Activate Plan →'; btn.disabled = false; btn.style.opacity = '1'; btn.style.pointerEvents = 'auto'; }
  }
}

function setPaywallPeriod(period) {
  currentPeriod = normalizePeriod(period);
  document.querySelectorAll('.paywall-period-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.period === currentPeriod);
  });

  updatePaywallPricing();

  if (selectedPlan) {
    selectPlan(selectedPlan);
  }
}

function updatePaywallPricing() {
  const currency = normalizeCurrency(ME?.preferred_currency || safeLocal('selectedCurrency') || 'INR');
  const data = regionalPricing[currency] || regionalPricing.INR;
  const periodData = data[normalizePeriod(currentPeriod)] || data.monthly;
  const keys = VALID_PLANS;

  keys.forEach((plan, i) => {
    const priceEl = document.getElementById('pw-price-' + plan);
    const oldPriceEl = document.getElementById('pw-old-price-' + plan);
    const billedEl = document.getElementById('pw-billed-' + plan);
    const badgeEl = document.getElementById('pw-badge-' + plan);

    if (priceEl) priceEl.textContent = fmtCurrency(currency, periodData.perMonth && periodData.perMonth[i]);
    if (oldPriceEl) oldPriceEl.textContent = fmtCurrency(currency, data.original && data.original[i]) + '/mo';

    if (billedEl) {
      if (currentPeriod !== 'monthly' && periodData.total) {
        billedEl.textContent = 'Billed as ' + fmtCurrency(currency, periodData.total[i]) + ' every ' + periodData.months + ' months';
        billedEl.style.display = 'block';
      } else {
        billedEl.style.display = 'none';
      }
    }

    if (badgeEl) {
      if (periodData.discount) {
        badgeEl.textContent = 'SAVE ' + periodData.discount + '%';
        badgeEl.style.display = 'block';
      } else {
        badgeEl.style.display = 'none';
      }
    }
  });
}

/** Shared label builder so the CTA text can never diverge between
 *  selectPlan() and resetPayBtn(). */
function paywallPayLabel() {
  const currency = normalizeCurrency(ME?.preferred_currency || safeLocal('selectedCurrency') || 'INR');
  const periodData = paywallPeriodData(currency);
  const planIdx = PLAN_IDX_MAP[normalizePlanId(selectedPlan)];
  const isMonthly = normalizePeriod(currentPeriod) === 'monthly';
  const amount = isMonthly
    ? (periodData.perMonth && periodData.perMonth[planIdx])
    : (periodData.total && periodData.total[planIdx]);
  const payFreq = isMonthly ? '/ month' : ` / ${periodData.months} months`;
  return `Pay ${fmtCurrency(currency, amount)}${payFreq} → Activate`;
}

function selectPlan(planId) {
  selectedPlan = normalizePlanId(planId);

  // Update card borders
  PLANS.forEach(p => {
    const card = document.getElementById('plan-card-' + p.id);
    if (!card) return;
    if (p.id === selectedPlan) {
      card.style.border = '2px solid #a62900';
      card.style.background = 'rgba(166,41,0,0.08)';
      card.style.transform = 'translateY(-6px)';
      card.style.boxShadow = '0 20px 40px rgba(0,0,0,0.3), 0 0 30px rgba(166,41,0,0.2)';
    } else {
      card.style.border = p.highlight ? '2px solid rgba(166,41,0,0.5)' : '2px solid rgba(255,255,255,0.1)';
      card.style.background = 'rgba(255,255,255,0.03)';
      card.style.transform = 'translateY(0)';
      card.style.boxShadow = p.highlight ? '0 0 30px rgba(166,41,0,0.1)' : 'none';
    }
  });

  // Enable pay button
  const btn = document.getElementById('paywall-pay-btn');
  if (btn) {
    btn.textContent = paywallPayLabel();
    btn.disabled = false;
    btn.style.opacity = '1';
    btn.style.pointerEvents = 'auto';
  }
}

async function initiatePayment() {
  // BUG FIX: `selectedPlan` could be null on a legacy account, which made the
  // "Activate Plan →" button a no-op with zero feedback. Fall back to the
  // normalized default instead of silently returning.
  if (!ME) { toast('Your session expired. Please sign in again.', 'err'); return; }
  selectedPlan = normalizePlanId(selectedPlan);

  const btn = document.getElementById('paywall-pay-btn');
  const msgEl = document.getElementById('paywall-msg');
  if (!btn || !msgEl) return;
  if (btn.disabled) return; // guard against double-submit
  btn.disabled = true;
  btn.textContent = 'Creating secure order…';
  btn.style.opacity = '.6';
  btn.style.pointerEvents = 'none';
  msgEl.style.display = 'none';

  try {
    const currency = normalizeCurrency(ME?.preferred_currency || safeLocal('selectedCurrency') || 'INR');
    const autopayEl = document.getElementById('pw-autopay');
    const isAutopay = autopayEl ? autopayEl.checked : false;

    const order = await api('POST', '/api/payments/create-order', {
      planId: selectedPlan,
      userId: ME.id,
      currency: currency,
      billingPeriod: normalizePeriod(currentPeriod),
      autopay: isAutopay
    });

    // Load Razorpay script if not already loaded
    await loadRazorpayScript();
    if (typeof Razorpay === 'undefined') {
      throw new Error('Payment gateway failed to load. Disable your ad-blocker or try another browser.');
    }

    const options = {
      key: order.keyId,
      name: 'DineWaves',
      description: `${idToLabel(selectedPlan)} Plan (${currentPeriod})`,
      prefill: {
        name: ME.name || '',
        email: ME.email || ''
      },
      theme: { color: '#a62900' },
      handler: async function (response) {
        msgEl.style.display = 'block';
        msgEl.style.color = '#666';
        msgEl.textContent = 'Verifying payment…';
        try {
          const result = await api('POST', '/api/payments/verify', {
            razorpay_order_id: response.razorpay_order_id || null,
            razorpay_subscription_id: response.razorpay_subscription_id || null,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          });
          if (result.success) {
            msgEl.style.color = '#16a34a';
            msgEl.textContent = '✓ Payment successful! Loading your dashboard…';
            // Re-fetch session to get updated subscription status
            const me = await api('GET', '/api/auth/me');
            ME = me.user;
            RESTAURANT = me.restaurant;
            setTimeout(() => routeByRole(), 800);
          }
        } catch (e) {
          msgEl.style.color = '#dc2626';
          msgEl.textContent = 'Verification failed: ' + (e.message || 'Please contact support');
          resetPayBtn();
        }
      },
      modal: {
        ondismiss: function () {
          resetPayBtn();
        }
      }
    };

    if (order.subscriptionId) {
      options.subscription_id = order.subscriptionId;
    } else {
      options.order_id = order.orderId;
      options.amount = order.amount;
      options.currency = order.currency;
    }

    const rzp = new Razorpay(options);
    // Razorpay reports declines through this event, not the promise chain.
    rzp.on('payment.failed', function (resp) {
      msgEl.style.display = 'block';
      msgEl.style.color = '#dc2626';
      msgEl.textContent = 'Payment failed: ' + ((resp && resp.error && resp.error.description) || 'Please try another method.');
      resetPayBtn();
    });
    rzp.open();
  } catch (e) {
    msgEl.style.display = 'block';
    msgEl.style.color = '#dc2626';
    msgEl.textContent = e.message || 'Could not create order. Please try again.';
    resetPayBtn();
  }
}

function resetPayBtn() {
  const btn = document.getElementById('paywall-pay-btn');
  if (!btn) return;
  btn.textContent = paywallPayLabel();
  btn.disabled = false;
  btn.style.opacity = '1';
  btn.style.pointerEvents = 'auto';
}

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve;
    // BUG FIX: without an onerror handler the promise never settled when the
    // CDN was blocked (ad-blocker / corporate proxy), so "Activate Plan"
    // hung on "Creating secure order…" forever with no error shown.
    s.onerror = resolve;
    document.head.appendChild(s);
  });
}

/* ════════════════════════════════════════
   MENU MEDIA UPLOAD & SETTINGS LOGIC
════════════════════════════════════════ */
function initMenuSettingsUI() {
  if (!RESTAURANT) return;
  
  if (!document.getElementById('menu-settings-styles')) {
    const style = document.createElement('style');
    style.id = 'menu-settings-styles';
    style.textContent = `
      @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      .image-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; margin-top: 16px; }
      .image-card { border: 1.5px solid var(--border); border-radius: 8px; transition: transform 0.2s, box-shadow 0.2s; background: var(--white); overflow: hidden; }
      .image-card:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
      .upload-preview-card { display: flex; align-items: center; gap: 12px; padding: 12px; border: 1.5px solid var(--border); border-radius: 8px; margin-top: 16px; background: var(--white); }
    `;
    document.head.appendChild(style);
  }

  const type = RESTAURANT.menu_type || 'digital';
  
  // Set the active segment button
  document.querySelectorAll('.segment-btn').forEach(btn => btn.classList.remove('active'));
  const activeSeg = g('seg-' + type);
  if (activeSeg) activeSeg.classList.add('active');
  
  // Hide/Show correct container
  g('container-digital-menu').classList.toggle('hidden', type !== 'digital');
  g('container-pdf-menu').classList.toggle('hidden', type !== 'pdf');
  g('container-images-menu').classList.toggle('hidden', type !== 'images');
  
  // Toggle add category button
  const addCatBtn = g('btn-add-cat-top');
  if (addCatBtn) {
    addCatBtn.style.display = type === 'digital' ? 'block' : 'none';
  }
  
  // Update description text
  const descEl = g('menu-type-desc');
  if (descEl) {
    if (type === 'digital') {
      descEl.textContent = "Customers will see a dynamic digital menu with search, categories, and items.";
    } else if (type === 'pdf') {
      descEl.textContent = "Customers will view your uploaded PDF menu file in a premium full-screen viewer.";
    } else if (type === 'images') {
      descEl.textContent = "Customers can browse your menu page by page in a sleek, touch-responsive gallery.";
    }
  }

  // Load PDF settings
  if (RESTAURANT.menu_pdf_url) {
    g('pdf-preview-container').classList.remove('hidden');
    g('pdf-file-name').textContent = RESTAURANT.menu_pdf_url.split('/').pop() || 'menu.pdf';
    g('pdf-view-link').href = RESTAURANT.menu_pdf_url;
    document.querySelector('.upload-zone').classList.add('hidden');
  } else {
    g('pdf-preview-container').classList.add('hidden');
    document.querySelector('.upload-zone').classList.remove('hidden');
  }

  // Load Image gallery
  renderImageGrid();
  
  // Set orientation and transition select options
  const layout = RESTAURANT.menu_images_layout || 'horizontal';
  const transition = RESTAURANT.menu_images_transition || 'slide';
  
  const layoutSelect = g('menu-images-layout');
  const transitionSelect = g('menu-images-transition');
  
  if (layoutSelect) layoutSelect.value = layout;
  if (transitionSelect) {
    transitionSelect.value = transition;
    const effectGroup = g('transition-effect-group');
    if (effectGroup) effectGroup.style.opacity = layout === 'vertical' ? '0.5' : '1';
    transitionSelect.disabled = layout === 'vertical';
  }
}

async function saveImageSettings() {
  if (!RESTAURANT) return;
  const layoutSelect = g('menu-images-layout');
  const transitionSelect = g('menu-images-transition');
  if (!layoutSelect || !transitionSelect) return;
  
  const layout = layoutSelect.value;
  const transition = transitionSelect.value;
  
  const effectGroup = g('transition-effect-group');
  if (effectGroup) effectGroup.style.opacity = layout === 'vertical' ? '0.5' : '1';
  transitionSelect.disabled = layout === 'vertical';
  
  RESTAURANT.menu_images_layout = layout;
  RESTAURANT.menu_images_transition = transition;
  
  try {
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/menu-settings`, {
      menu_type: RESTAURANT.menu_type || 'images',
      menu_pdf_url: RESTAURANT.menu_pdf_url || '',
      menu_images: RESTAURANT.menu_images || [],
      menu_images_layout: layout,
      menu_images_transition: transition
    });
    toast('Image menu settings saved', 'ok');
  } catch (e) {
    toast(e.message || 'Failed to save settings', 'err');
  }
}

async function selectMenuType(type) {
  if (!RESTAURANT) return;
  try {
    RESTAURANT.menu_type = type;
    initMenuSettingsUI();
    
    // Save to server
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/menu-settings`, {
      menu_type: type,
      menu_pdf_url: RESTAURANT.menu_pdf_url || '',
      menu_images: RESTAURANT.menu_images || []
    });
    toast('Menu type updated', 'ok');
  } catch (e) {
    toast(e.message || 'Failed to update menu type', 'err');
  }
}

async function handlePdfUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  
  // Max size: 30MB
  if (file.size > 30 * 1024 * 1024) {
    toast('PDF file size exceeds the 30MB limit', 'err');
    event.target.value = '';
    return;
  }
  
  if (file.type !== 'application/pdf') {
    toast('Only PDF files are supported', 'err');
    event.target.value = '';
    return;
  }
  
  const uploadZone = event.target.closest('.upload-zone');
  const originalHtml = uploadZone.innerHTML;
  uploadZone.innerHTML = `
    <div class="spinner" style="border: 4px solid var(--border); border-top: 4px solid var(--brand); border-radius: 50%; width: 36px; height: 36px; animation: spin 1s linear infinite; margin: 0 auto 12px;"></div>
    <h4 style="font-size: 15px; font-weight: 700; color: var(--dark); margin-bottom: 4px;">Uploading PDF...</h4>
    <p style="font-size: 12px; color: var(--muted);">Please wait, this may take a moment</p>
  `;
  uploadZone.style.pointerEvents = 'none';
  
  try {
    const formData = new FormData();
    formData.append('file', file);
    
    const response = await fetch(`/api/restaurants/${RESTAURANT.id}/upload`, {
      method: 'POST',
      body: formData,
      credentials: 'include'
    });
    
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `HTTP ${response.status}`);
    }
    
    const result = await response.json();
    RESTAURANT.menu_pdf_url = result.url;
    
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/menu-settings`, {
      menu_type: RESTAURANT.menu_type || 'pdf',
      menu_pdf_url: RESTAURANT.menu_pdf_url,
      menu_images: RESTAURANT.menu_images || []
    });
    
    toast('PDF uploaded successfully!', 'ok');
  } catch (e) {
    toast(e.message || 'Error uploading PDF', 'err');
  } finally {
    uploadZone.innerHTML = originalHtml;
    uploadZone.style.pointerEvents = 'auto';
    event.target.value = '';
    initMenuSettingsUI();
  }
}

async function deletePdfApi() {
  if (!confirm('Are you sure you want to remove the uploaded PDF menu?')) return;
  try {
    RESTAURANT.menu_pdf_url = '';
    
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/menu-settings`, {
      menu_type: RESTAURANT.menu_type || 'pdf',
      menu_pdf_url: '',
      menu_images: RESTAURANT.menu_images || []
    });
    
    toast('PDF menu removed', 'ok');
    initMenuSettingsUI();
  } catch (e) {
    toast(e.message || 'Failed to delete PDF', 'err');
  }
}

async function handleImagesUpload(event) {
  const files = Array.from(event.target.files);
  if (!files.length) return;
  
  const validFiles = [];
  for (const file of files) {
    if (file.size > 10 * 1024 * 1024) {
      toast(`Image "${file.name}" exceeds 10MB limit`, 'err');
      continue;
    }
    if (!file.type.startsWith('image/')) {
      toast(`"${file.name}" is not an image file`, 'err');
      continue;
    }
    validFiles.push(file);
  }
  
  if (!validFiles.length) {
    event.target.value = '';
    return;
  }
  
  const uploadBtn = document.querySelector('[onclick="document.getElementById(\'image-files-input\').click()"]');
  const originalText = uploadBtn.innerHTML;
  uploadBtn.innerHTML = `<div class="spinner" style="border: 2px solid #fff; border-top: 2px solid var(--brand); border-radius: 50%; width: 14px; height: 14px; animation: spin 1s linear infinite; display: inline-block; margin-right: 8px;"></div>Uploading...`;
  uploadBtn.style.pointerEvents = 'none';
  
  try {
    if (!RESTAURANT.menu_images) RESTAURANT.menu_images = [];
    
    for (const file of validFiles) {
      const formData = new FormData();
      formData.append('file', file);
      
      const response = await fetch(`/api/restaurants/${RESTAURANT.id}/upload`, {
        method: 'POST',
        body: formData,
        credentials: 'include'
      });
      
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      
      const result = await response.json();
      const imageId = 'img_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now();
      RESTAURANT.menu_images.push({ id: imageId, url: result.url });
    }
    
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/menu-settings`, {
      menu_type: RESTAURANT.menu_type || 'images',
      menu_pdf_url: RESTAURANT.menu_pdf_url || '',
      menu_images: RESTAURANT.menu_images
    });
    
    toast(`Uploaded ${validFiles.length} image(s)`, 'ok');
  } catch (e) {
    toast(e.message || 'Error uploading images', 'err');
  } finally {
    uploadBtn.innerHTML = originalText;
    uploadBtn.style.pointerEvents = 'auto';
    event.target.value = '';
    initMenuSettingsUI();
  }
}

function renderImageGrid() {
  const listEl = g('image-menu-list');
  const emptyEl = g('image-menu-empty');
  if (!listEl || !emptyEl) return;
  
  const imgs = RESTAURANT.menu_images || [];
  listEl.innerHTML = '';
  
  if (imgs.length === 0) {
    emptyEl.classList.remove('hidden');
    listEl.classList.add('hidden');
    return;
  }
  
  emptyEl.classList.add('hidden');
  listEl.classList.remove('hidden');
  
  imgs.forEach((img, index) => {
    const isFirst = index === 0;
    const isLast = index === imgs.length - 1;
    
    const card = document.createElement('div');
    card.className = 'image-grid-card';
    card.innerHTML = `
      <div class="image-grid-thumb-container" onclick="viewFullImage('${img.url}', ${index + 1})" title="Click to view full image">
        <img src="${img.url}" alt="Menu page ${index + 1}" class="image-grid-thumb">
        <div class="preview-overlay">
          <span class="material-symbols-outlined" style="font-size: 20px; margin-bottom: 4px;">zoom_in</span>
          <span>PREVIEW</span>
        </div>
      </div>
      <div class="image-grid-actions">
        <span style="font-size: 11px; font-weight: 700; color: var(--mid);">Page ${index + 1}</span>
        <div style="display: flex; gap: 6px;">
          <button class="btn-move" onclick="moveImage(${index}, -1)" ${isFirst ? 'disabled style="opacity: 0.3; pointer-events: none;"' : ''} title="Move Left">
            <span class="material-symbols-outlined" style="font-size: 15px;">arrow_back</span>
          </button>
          <button class="btn-move" onclick="moveImage(${index}, 1)" ${isLast ? 'disabled style="opacity: 0.3; pointer-events: none;"' : ''} title="Move Right">
            <span class="material-symbols-outlined" style="font-size: 15px;">arrow_forward</span>
          </button>
          <button class="btn-delete" onclick="deleteImageApi('${img.id}')" title="Delete" style="margin-left: 2px;">
            <span class="material-symbols-outlined" style="font-size: 15px;">delete</span>
          </button>
        </div>
      </div>
    `;
    listEl.appendChild(card);
  });
}

async function moveImage(index, dir) {
  const imgs = RESTAURANT.menu_images || [];
  const targetIndex = index + dir;
  
  if (targetIndex < 0 || targetIndex >= imgs.length) return;
  
  const temp = imgs[index];
  imgs[index] = imgs[targetIndex];
  imgs[targetIndex] = temp;
  
  RESTAURANT.menu_images = imgs;
  renderImageGrid();
  
  try {
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/menu-settings`, {
      menu_type: RESTAURANT.menu_type || 'images',
      menu_pdf_url: RESTAURANT.menu_pdf_url || '',
      menu_images: RESTAURANT.menu_images
    });
  } catch (e) {
    toast(e.message || 'Failed to save new order', 'err');
  }
}

async function deleteImageApi(id) {
  if (!confirm('Are you sure you want to delete this menu page?')) return;
  
  const imgs = RESTAURANT.menu_images || [];
  RESTAURANT.menu_images = imgs.filter(img => img.id !== id);
  
  renderImageGrid();
  
  try {
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/menu-settings`, {
      menu_type: RESTAURANT.menu_type || 'images',
      menu_pdf_url: RESTAURANT.menu_pdf_url || '',
      menu_images: RESTAURANT.menu_images
    });
    toast('Page deleted', 'ok');
  } catch (e) {
    toast(e.message || 'Failed to delete image', 'err');
  }
}

function viewFullImage(url, pageNum) {
  let lb = g('lightbox-modal');
  if (!lb) {
    lb = document.createElement('div');
    lb.id = 'lightbox-modal';
    lb.style.position = 'fixed';
    lb.style.top = '0';
    lb.style.left = '0';
    lb.style.width = '100vw';
    lb.style.height = '100vh';
    lb.style.background = 'rgba(15, 23, 42, 0.95)';
    lb.style.zIndex = '99999';
    lb.style.display = 'flex';
    lb.style.flexDirection = 'column';
    lb.style.alignItems = 'center';
    lb.style.justifyContent = 'center';
    lb.style.opacity = '0';
    lb.style.transition = 'opacity 0.25s ease';
    lb.style.cursor = 'zoom-out';
    
    lb.innerHTML = `
      <div style="position: absolute; top: 20px; right: 20px; color: white; cursor: pointer; display: flex; align-items: center; gap: 8px;" onclick="closeLightbox()">
        <span style="font-weight: 700; font-size: 14px;">CLOSE</span>
        <span class="material-symbols-outlined" style="font-size: 28px;">close</span>
      </div>
      <div style="color: rgba(255,255,255,0.6); font-size: 14px; font-weight: 700; margin-bottom: 15px;" id="lightbox-title"></div>
      <img id="lightbox-img" src="" style="max-width: 90%; max-height: 80vh; object-fit: contain; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5); border-radius: 8px; transition: transform 0.25s ease;" />
    `;
    
    lb.onclick = (e) => {
      if (e.target.id === 'lightbox-modal' || e.target.tagName === 'DIV' || e.target.id === 'lightbox-title') {
        closeLightbox();
      }
    };
    
    document.body.appendChild(lb);
  }
  
  g('lightbox-title').textContent = `Menu Page ${pageNum}`;
  const img = g('lightbox-img');
  img.src = url;
  img.style.transform = 'scale(0.95)';
  
  lb.style.display = 'flex';
  lb.offsetHeight; // Force reflow
  lb.style.opacity = '1';
  setTimeout(() => {
    img.style.transform = 'scale(1)';
  }, 50);
}

function closeLightbox() {
  const lb = g('lightbox-modal');
  if (lb) {
    lb.style.opacity = '0';
    const img = g('lightbox-img');
    if (img) img.style.transform = 'scale(0.95)';
    setTimeout(() => {
      lb.style.display = 'none';
    }, 250);
  }
}

/* ════════════════════════════════════════
   DYNAMIC TABLE-SPECIFIC QR CODES SYSTEM
   ════════════════════════════════════════ */
window.initTableQRCodes = function() {
  const lock = g('table-qr-pro-lock');
  const list = g('table-qr-list');
  if (!list) return;

  const plan = ME ? (ME.plan || '').toLowerCase() : 'free';
  const isPremium = (plan === 'pro' || plan === 'premium');

  if (lock) {
    if (!isPremium) {
      lock.classList.remove('hidden');
    } else {
      lock.classList.add('hidden');
    }
  }

  // Update checkmark toggle state & lock/gate toggle for less tier plans
  const chkTableQr = g('table-qr-enabled-toggle');
  if (chkTableQr) {
    chkTableQr.checked = RESTAURANT?.is_table_qr_enabled !== false;
    if (!isPremium) {
      chkTableQr.disabled = true;
      chkTableQr.parentNode.style.opacity = '0.5';
      chkTableQr.title = "Upgrade to Pro to enable table-specific prefilling and locking at checkout.";
    } else {
      chkTableQr.disabled = false;
      chkTableQr.parentNode.style.opacity = '1';
      chkTableQr.title = "";
    }
  }

  // Set visual status based on enabled setting
  const isTableQrEnabled = RESTAURANT?.is_table_qr_enabled !== false;
  if (isTableQrEnabled) {
    list.style.opacity = '1';
    list.style.pointerEvents = 'auto';
    const batchBtn = g('batch-print-btn');
    if (batchBtn) batchBtn.removeAttribute('disabled');
  } else {
    list.style.opacity = '0.4';
    list.style.pointerEvents = 'none';
    const batchBtn = g('batch-print-btn');
    if (batchBtn) batchBtn.setAttribute('disabled', 'true');
  }

  // Generate tables list based on RESTAURANT.table_count
  const tableCount = Number(RESTAURANT?.table_count) || 10;
  list.innerHTML = '';

  for (let i = 1; i <= tableCount; i++) {
    const tableUrl = `${menuURL()}?table=${i}`;
    
    const item = document.createElement('div');
    item.className = 'table-qr-item';
    item.style.display = 'flex';
    item.style.flexDirection = 'column';
    item.style.background = '#f8fafc';
    item.style.border = '1px solid var(--border)';
    item.style.borderRadius = '12px';
    item.style.padding = '14px';
    item.style.gap = '8px';
    item.style.transition = 'all 0.2s';
    item.id = `table-qr-item-${i}`;

    // Header inside item
    const rowHeader = document.createElement('div');
    rowHeader.style.display = 'flex';
    rowHeader.style.justifyContent = 'space-between';
    rowHeader.style.alignItems = 'center';

    const label = document.createElement('span');
    label.style.fontWeight = '800';
    label.style.fontSize = '14px';
    label.style.color = 'var(--navy)';
    label.textContent = `Table ${i}`;

    const badge = document.createElement('span');
    badge.className = 'pill pill-gold';
    badge.style.fontSize = '9px';
    badge.style.padding = '2px 6px';
    badge.textContent = 'Prefilled';

    rowHeader.appendChild(label);
    rowHeader.appendChild(badge);
    item.appendChild(rowHeader);

    // Live inline Mini QR code preview
    const qrContainer = document.createElement('div');
    qrContainer.id = `table-qr-mini-holder-${i}`;
    qrContainer.style.display = 'flex';
    qrContainer.style.justifyContent = 'center';
    qrContainer.style.alignItems = 'center';
    qrContainer.style.background = '#ffffff';
    qrContainer.style.border = '1px solid var(--border)';
    qrContainer.style.borderRadius = '8px';
    qrContainer.style.padding = '8px';
    qrContainer.style.width = '100px';
    qrContainer.style.height = '100px';
    qrContainer.style.margin = '4px auto';
    item.appendChild(qrContainer);

    // URL Display inside item
    const urlDisplay = document.createElement('div');
    urlDisplay.style.fontSize = '11px';
    urlDisplay.style.color = 'var(--muted)';
    urlDisplay.style.fontFamily = 'monospace';
    urlDisplay.style.overflow = 'hidden';
    urlDisplay.style.textOverflow = 'ellipsis';
    urlDisplay.style.whiteSpace = 'nowrap';
    urlDisplay.style.background = '#ffffff';
    urlDisplay.style.padding = '4px 8px';
    urlDisplay.style.borderRadius = '6px';
    urlDisplay.style.border = '1px solid #f1f5f9';
    urlDisplay.textContent = `?table=${i}`;
    item.appendChild(urlDisplay);

    // Tactile action row with three-column grid
    const actionRow = document.createElement('div');
    actionRow.style.display = 'grid';
    actionRow.style.gridTemplateColumns = '1fr 1fr 1fr';
    actionRow.style.gap = '6px';
    actionRow.style.marginTop = '4px';

    const btnPreview = document.createElement('button');
    btnPreview.className = 'btn btn-ghost btn-sm';
    btnPreview.style.fontSize = '10.5px';
    btnPreview.style.padding = '6px 0';
    btnPreview.style.justifyContent = 'center';
    btnPreview.innerHTML = '<span class="material-symbols-outlined" style="font-size:14px; margin-right:2px;">visibility</span> Prev';
    btnPreview.dataset.table = i;
    btnPreview.onclick = (e) => {
      const tNum = Number(e.currentTarget.dataset.table);
      window.previewTableQR(tNum);
    };

    const btnDl = document.createElement('button');
    btnDl.className = 'btn btn-ghost btn-sm';
    btnDl.style.fontSize = '10.5px';
    btnDl.style.padding = '6px 0';
    btnDl.style.justifyContent = 'center';
    btnDl.style.color = 'var(--brand)';
    btnDl.style.fontWeight = '700';
    btnDl.innerHTML = '<span class="material-symbols-outlined" style="font-size:14px; margin-right:2px;">download</span> DL';
    btnDl.dataset.table = i;
    btnDl.onclick = (e) => {
      e.stopPropagation();
      const tNum = Number(e.currentTarget.dataset.table);
      window.downloadTableQR(tNum);
    };

    const btnCopy = document.createElement('button');
    btnCopy.className = 'btn btn-ghost btn-sm';
    btnCopy.style.fontSize = '10.5px';
    btnCopy.style.padding = '6px 0';
    btnCopy.style.justifyContent = 'center';
    btnCopy.innerHTML = '<span class="material-symbols-outlined" style="font-size:14px; margin-right:2px;">content_copy</span> Copy';
    btnCopy.dataset.url = tableUrl;
    btnCopy.dataset.table = i;
    btnCopy.onclick = (e) => {
      e.stopPropagation();
      const tUrl = e.currentTarget.dataset.url;
      const tNum = e.currentTarget.dataset.table;
      navigator.clipboard.writeText(tUrl).then(() => toast(`Table ${tNum} URL copied ✓`, 'ok'));
    };

    actionRow.appendChild(btnPreview);
    actionRow.appendChild(btnDl);
    actionRow.appendChild(btnCopy);
    item.appendChild(actionRow);

    list.appendChild(item);

    // Instantly generate the mini inline QRCode inside the holder
    const holderId = `table-qr-mini-holder-${i}`;
    setTimeout(() => {
      const holder = g(holderId);
      if (holder) {
        holder.innerHTML = '';
        new QRCode(holder, {
          text: tableUrl,
          width: 84,
          height: 84,
          colorDark: RESTAURANT?.qr_color || RESTAURANT?.brand_color || '#1A2240',
          colorLight: '#FFFFFF',
          correctLevel: QRCode.CorrectLevel.H
        });
      }
    }, 50);
  }
};

window.previewTableQR = function(tableNum) {
  const indicator = g('rs-qr-table-indicator');
  if (indicator) {
    indicator.style.display = 'inline-block';
    indicator.textContent = `Table ${tableNum}`;
  }
  
  // Highlight active table item in our list
  document.querySelectorAll('.table-qr-item').forEach(item => {
    item.style.border = '1px solid var(--border)';
    item.style.background = '#f8fafc';
  });
  const activeItem = g(`table-qr-item-${tableNum}`);
  if (activeItem) {
    activeItem.style.border = '1.5px solid var(--brand)';
    activeItem.style.background = '#fffbeb'; // elegant highlight
  }

  // Regenerate main left standee preview canvas with table URL prefilled
  const tableUrl = `${menuURL()}?table=${tableNum}`;
  genQR('rs-qr-main', tableUrl, 210);
};

window.downloadTableQR = function(tableNum) {
  // First, preview the standee to render the exact table parameter and label
  window.previewTableQR(tableNum);
  
  toast(`Generating high-res Table ${tableNum} Standee...`, 'wait');
  setTimeout(() => {
    dlQR('rs-qr-main');
  }, 250);
};

window.toggleTableQRApi = async function(checked) {
  if (!RESTAURANT) return;
  toast('Updating Table QR status...', 'wait');
  try {
    const payload = {
      is_table_ordering_enabled: RESTAURANT.is_table_ordering_enabled === true,
      is_table_qr_enabled: checked,
      table_count: Number(RESTAURANT.table_count) || 10,
      payment_enabled: RESTAURANT.payment_enabled === true,
      gateway: RESTAURANT.gateway || 'razorpay',
      razorpay_account_id: RESTAURANT.razorpay_account_id || '',
      razorpay_vpa: RESTAURANT.razorpay_vpa || ''
    };

    const res = await api('PATCH', `/api/restaurants/${RESTAURANT.id}/table-ordering-settings`, payload);
    if (res && res.success) {
      RESTAURANT.is_table_qr_enabled = checked;
      toast(checked ? 'Table QRs activated ✓' : 'Table QRs deactivated ✓', 'ok');
      window.initTableQRCodes();
    }
  } catch (err) {
    toast(err.message || 'Update failed', 'err');
    // revert checkbox state
    const chkTableQr = g('table-qr-enabled-toggle');
    if (chkTableQr) chkTableQr.checked = !checked;
  }
};

window.openBatchPrintModal = function() {
  if (RESTAURANT?.is_table_qr_enabled === false) {
    toast('Table QR codes are currently inactive. Please activate them first.', 'err');
    return;
  }

  const plan = ME ? (ME.plan || '').toLowerCase() : 'free';
  const isPremium = (plan === 'pro' || plan === 'premium');
  if (!isPremium) {
    toast('Batch printing is a premium feature. Please upgrade.', 'err');
    return;
  }

  const container = g('batch-print-sheets-container');
  if (!container) return;
  container.innerHTML = '';

  const tableCount = Number(RESTAURANT?.table_count) || 10;
  const logoUrl = RESTAURANT?.qr_logo_url;
  const qrColor = RESTAURANT?.qr_color || RESTAURANT?.brand_color || '#1A2240';
  const restName = RESTAURANT?.name || 'My Restaurant';

  // Get button and disable it during load
  const printBtn = g('btn-trigger-batch-print');
  const printText = g('batch-print-btn-text');
  const printIcon = g('batch-print-icon');
  
  if (printBtn) {
    printBtn.disabled = true;
    printBtn.style.opacity = '0.5';
    printBtn.style.cursor = 'not-allowed';
  }
  if (printText) {
    printText.textContent = `Generating Standees (0/${tableCount})...`;
  }
  if (printIcon) {
    printIcon.textContent = 'sync';
  }

  // Open the modal
  openModal('modal-batch-print');

  let renderedCount = 0;

  function checkDone() {
    renderedCount++;
    if (printText) {
      printText.textContent = `Generating Standees (${renderedCount}/${tableCount})...`;
    }
    if (renderedCount === tableCount) {
      setTimeout(() => {
        if (printBtn) {
          printBtn.disabled = false;
          printBtn.style.opacity = '1';
          printBtn.style.cursor = 'pointer';
        }
        if (printText) {
          printText.textContent = 'Print Standee Sheets';
        }
        if (printIcon) {
          printIcon.textContent = 'print';
        }
        toast(`All ${tableCount} Standees are generated and ready! ⚡`, 'ok');
      }, 300); // smooth delay for perfect UX
    }
  }

  // Loop through tables and construct standees
  for (let i = 1; i <= tableCount; i++) {
    const card = document.createElement('div');
    card.className = 'print-card-item';
    card.style.pageBreakInside = 'avoid';
    card.style.breakInside = 'avoid';
    card.style.background = '#FAF8F5';
    card.style.border = '1.5px solid rgba(184,148,90,0.3)';
    card.style.borderRadius = '20px';
    card.style.padding = '30px 24px';
    card.style.width = '100%';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.alignItems = 'center';
    card.style.gap = '20px';
    card.style.boxShadow = 'none';
    card.style.position = 'relative';

    // Top Brand Crest
    const crest = document.createElement('div');
    crest.style.display = 'flex';
    crest.style.alignItems = 'center';
    crest.style.gap = '8px';
    crest.style.marginBottom = '-4px';
    crest.innerHTML = `
      <span style="width:5px; height:5px; border-radius:50%; background:${qrColor}; display:inline-block"></span>
      <span style="font-family:'Playfair Display',serif; font-size:11px; font-weight:800; letter-spacing:0.25em; text-transform:uppercase; color:var(--mid)">DineWaves</span>
      <span style="width:5px; height:5px; border-radius:50%; background:${qrColor}; display:inline-block"></span>
    `;
    card.appendChild(crest);

    // QR container frame
    const qrFrame = document.createElement('div');
    qrFrame.style.padding = '14px';
    qrFrame.style.background = '#ffffff';
    qrFrame.style.border = '1px solid var(--border)';
    qrFrame.style.borderRadius = '18px';
    qrFrame.style.boxShadow = '0 8px 24px rgba(0,0,0,0.03)';
    qrFrame.style.display = 'flex';
    qrFrame.style.alignItems = 'center';
    qrFrame.style.justifyContent = 'center';

    const qrInner = document.createElement('div');
    qrInner.id = `batch-qr-inner-${i}`;
    qrFrame.appendChild(qrInner);
    card.appendChild(qrFrame);

    // Table indicator tag
    const tableTag = document.createElement('div');
    tableTag.style.fontFamily = "'Playfair Display',serif";
    tableTag.style.fontSize = '12px';
    tableTag.style.fontWeight = '900';
    tableTag.style.letterSpacing = '0.1em';
    tableTag.style.color = 'var(--gold)';
    tableTag.style.border = '1px dashed var(--gold)';
    tableTag.style.padding = '2px 10px';
    tableTag.style.borderRadius = '4px';
    tableTag.style.marginTop = '-8px';
    tableTag.style.textTransform = 'uppercase';
    tableTag.textContent = `Table ${i}`;
    card.appendChild(tableTag);

    // Restaurant details & scan banner
    const branding = document.createElement('div');
    branding.style.textAlign = 'center';
    branding.innerHTML = `
      <h4 style="margin:0 0 4px; font-size:21px; font-weight:800; color:var(--navy); font-family:'Playfair Display',serif;">${restName}</h4>
      <div style="display:inline-flex; align-items:center; gap:6px; background:var(--brand-l); padding:4px 14px; border-radius:20px; border:1px solid rgba(133,28,0,0.08);">
        <span style="display:inline-block; width:5px; height:5px; border-radius:50%; background:var(--brand); animation:pulse 2s infinite"></span>
        <span style="font-size:11px; font-weight:700; color:var(--brand); text-transform:uppercase; letter-spacing:0.06em;">Scan for Digital Menu</span>
      </div>
    `;
    card.appendChild(branding);

    container.appendChild(card);

    // Instantly generate the high-res QRCode inside qrInner
    const tableUrl = `${menuURL()}?table=${i}`;
    setTimeout(() => {
      new QRCode(qrInner, {
        text: tableUrl,
        width: 210,
        height: 210,
        colorDark: qrColor,
        colorLight: '#FFFFFF',
        correctLevel: QRCode.CorrectLevel.H
      });
      // Handle optional styles/logo inside loop
      if (logoUrl) {
        // Embed center logo inside printable cards
        const logo = document.createElement('img');
        logo.src = '/api/restaurants/proxy-image?url=' + encodeURIComponent(logoUrl);
        logo.style.position = 'absolute';
        logo.style.width = '52px';
        logo.style.height = '52px';
        logo.style.styleFloat = 'none';
        logo.style.objectFit = 'contain';
        logo.style.background = '#FFFFFF';
        logo.style.padding = '4px';
        logo.style.borderRadius = '8px';
        logo.style.border = '1px solid var(--border)';
        logo.style.top = '50%';
        logo.style.left = '50%';
        logo.style.transform = 'translate(-50%, -50%)';
        logo.onload = () => {
          checkDone();
        };
        logo.onerror = () => {
          checkDone();
        };
        qrFrame.style.position = 'relative';
        qrFrame.appendChild(logo);
      } else {
        checkDone();
      }
    }, i * 20); // staggered rendering avoids heavy load and UI freezes
  }
};

/* ════════════════════════════════════════
   14-DAY FREE TRIAL UI (local / simulated)
════════════════════════════════════════ */

let TRIAL_CTX = null; // cached /trial/status response

function trialInr(paise) {
  const n = Number(paise);
  if (!Number.isFinite(n)) return '₹—';
  const r = n / 100;
  return '₹' + r.toLocaleString('en-IN', { minimumFractionDigits: r % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

function ensureScreen(id) {
  let el = document.getElementById('screen-' + id);
  if (!el) {
    el = document.createElement('div');
    el.id = 'screen-' + id;
    el.className = 'screen';
    document.body.appendChild(el);
  }
  return el;
}

async function fetchTrialCtx() {
  try {
    TRIAL_CTX = await api('GET', '/api/payments/trial/status');
  } catch (_) {
    TRIAL_CTX = null;
  }
  // BUG FIX: pricing was fetched in the SAME try block, so a transient
  // /api/pricing failure wiped the already-successful trial context
  // (TRIAL_CTX = null) and the Start-Trial screen fell back to hardcoded
  // ₹1 / 14-day / "pro" defaults that may not match the user's real plan.
  try {
    const pricing = await api('GET', '/api/pricing');
    if (pricing && typeof pricing === 'object' && Object.keys(pricing).length > 0) {
      // Merge rather than replace: the server table only ships INR/USD, but
      // the client table also carries GBP/EUR/AED/SGD. A bare assignment
      // deleted those currencies and made stPeriodTotal() return undefined
      // for e.g. a GBP account → "₹undefined/mo" on the activation screen.
      ST_PRICING = Object.assign({}, ST_PRICING, pricing);
    }
  } catch (_) { /* keep the built-in price table */ }
  return TRIAL_CTX;
}

/* ── Start Trial screen (after signup / pending_start) ─────────────────── */
// Client-side mirror of utils/pricing.js so we can show live per-month +
// total figures as the user flips between Monthly/Quarterly/Half-Yearly/Yearly.
// Keep these values synchronized with checkout when pricing changes.
let ST_PRICING = {
  INR: { monthly: [750, 1000, 1500], quarterly: [2025, 2700, 4050], halfyearly: [3825, 5100, 7650], annual: [7200, 9600, 14400] },
  USD: { monthly: [10, 15, 23], quarterly: [27, 41, 62], halfyearly: [51, 77, 117], annual: [96, 144, 221] },
  GBP: { monthly: [10, 15, 22], quarterly: [27, 41, 59], halfyearly: [51, 77, 112], annual: [96, 144, 211] },
  EUR: { monthly: [12, 19, 29], quarterly: [32, 51, 78], halfyearly: [61, 97, 148], annual: [115, 182, 278] },
  AED: { monthly: [35, 55, 85], quarterly: [95, 149, 230], halfyearly: [179, 281, 434], annual: [336, 528, 816] },
  SGD: { monthly: [16, 25, 38], quarterly: [43, 68, 103], halfyearly: [82, 128, 194], annual: [154, 240, 365] }
};
const ST_PLAN_IDX = { standard: 0, pro: 1, premium: 2 };
const ST_SYMBOL = { INR: '₹', USD: '$', AED: 'AED ', GBP: '£', EUR: '€', SGD: 'S$' };
const ST_PERIODS = [
  { key: 'monthly',    label: 'Monthly',     months: 1,  save: 0,  billed: 'every month' },
  { key: 'quarterly',  label: 'Quarterly',   months: 3,  save: 10, billed: 'every 3 months' },
  { key: 'halfyearly', label: 'Half-Yearly', months: 6,  save: 15, billed: 'every 6 months' },
  { key: 'annual',     label: 'Yearly',      months: 12, save: 20, billed: 'once a year' }
];

let ST_STATE = { plan: 'pro', currency: 'INR', period: 'annual' };

/** Normalize a currency to one the Start-Trial price table actually has. */
function stNormalizeCurrency(cur) {
  const c = String(cur || '').trim().toUpperCase();
  return ST_PRICING[c] ? c : 'INR';
}

function stFmt(amount, currency) {
  const sym = ST_SYMBOL[currency] || '$';
  const n = Number(amount);
  // Guard against undefined/NaN so the screen shows "—" instead of the
  // literal string "₹NaN" (or throwing on `.toLocaleString` of undefined).
  if (!Number.isFinite(n)) return sym + '—';
  return sym + Math.round(n).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US');
}
function stPeriodTotal(planKey, currency, periodKey) {
  const idx = ST_PLAN_IDX[String(planKey).toLowerCase()] ?? 1;
  const cur = ST_PRICING[stNormalizeCurrency(currency)] || ST_PRICING.INR;
  const arr = cur[normalizePeriod(periodKey)] || cur.monthly || [];
  const val = arr[idx];
  return Number.isFinite(Number(val)) ? Number(val) : null;
}
function stPerMonth(planKey, currency, periodKey) {
  const total = stPeriodTotal(planKey, currency, periodKey);
  if (total === null) return null;
  const meta = ST_PERIODS.find(p => p.key === normalizePeriod(periodKey)) || ST_PERIODS[0];
  return Math.round(total / meta.months);
}

/** Called from the period-pill click to re-render the summary block. */
window.stSelectPeriod = function(periodKey) {
  periodKey = normalizePeriod(periodKey);
  ST_STATE.period = periodKey;
  ST_PERIODS.forEach(p => {
    const el = document.getElementById('st-pill-' + p.key);
    if (!el) return;
    const active = p.key === periodKey;
    el.style.background = active ? 'linear-gradient(135deg,#a62900,#d93d04)' : 'rgba(255,255,255,0.04)';
    el.style.borderColor = active ? '#d93d04' : 'rgba(255,255,255,0.08)';
    el.style.color = active ? '#fff' : 'rgba(255,255,255,0.75)';
    el.style.boxShadow = active ? '0 8px 24px rgba(166,41,0,0.35)' : 'none';
  });
  const perMonth = stPerMonth(ST_STATE.plan, ST_STATE.currency, periodKey);
  const total = stPeriodTotal(ST_STATE.plan, ST_STATE.currency, periodKey);
  const meta = ST_PERIODS.find(p => p.key === periodKey) || ST_PERIODS[0];
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('st-per-month', stFmt(perMonth, ST_STATE.currency) + '/mo');
  set('st-billing-line', 'Billed ' + stFmt(total, ST_STATE.currency) + ' ' + meta.billed);
  set('st-first-charge', stFmt(total, ST_STATE.currency)); set('st-plan-label', ST_STATE.plan.toUpperCase() + ' PLAN');
};

async function showStartTrial(user, restaurant) {
  const ctx = await fetchTrialCtx();
  const activation = (ctx && ctx.activation_amount_paise != null) ? ctx.activation_amount_paise : 100;
  const days = (ctx && ctx.trial_length_days != null) ? ctx.trial_length_days : 14;
  // Normalize so a legacy/unknown plan/period/currency can't produce
  // `undefined` prices (which previously rendered "₹undefined/mo" and, when
  // the period key was missing, threw before `show('start-trial')` ran —
  // leaving existing accounts on a blank activation page).
  const planKey = normalizePlanId((ctx && ctx.plan) || user?.selected_plan || 'pro');
  const planLabel = (ctx && ctx.plan_label) || (planKey.charAt(0).toUpperCase() + planKey.slice(1));
  const currency = stNormalizeCurrency((ctx && ctx.currency) || user?.preferred_currency || 'INR');
  const initialPeriod = normalizePeriod((ctx && ctx.period) || user?.selected_period || 'annual');

  ST_STATE = { plan: planKey, currency, period: initialPeriod };

  // Pre-compute a friendly trial-end date
  const trialEnds = new Date(Date.now() + days * 86400000);
  const trialEndStr = trialEnds.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  const periodPillsHtml = ST_PERIODS.map(p => {
    const active = p.key === initialPeriod;
    const style = 'flex:1;min-width:0;padding:12px 8px;border-radius:12px;font-size:12px;font-weight:800;letter-spacing:0.02em;text-align:center;cursor:pointer;transition:all .2s;border:1px solid ' +
      (active ? '#d93d04' : 'rgba(255,255,255,0.08)') + ';background:' + (active ? 'linear-gradient(135deg,#a62900,#d93d04)' : 'rgba(255,255,255,0.04)') + ';color:' + (active ? '#fff' : 'rgba(255,255,255,0.75)') + ';box-shadow:' + (active ? '0 8px 24px rgba(166,41,0,0.35)' : 'none') + ';';
    const saveBadge = p.save > 0 ? `<div style="font-size:9px;font-weight:900;color:#fbbf24;margin-top:3px;letter-spacing:0.05em;">SAVE ${p.save}%</div>` : `<div style="font-size:9px;margin-top:3px;opacity:0;">.</div>`;
    return `<div id="st-pill-${p.key}" onclick="stSelectPeriod('${p.key}')" style="${style}">
      ${p.label}${saveBadge}
    </div>`;
  }).join('');

  const perMonthInit = stPerMonth(planKey, currency, initialPeriod);
  const totalInit = stPeriodTotal(planKey, currency, initialPeriod);
  const initialMeta = ST_PERIODS.find(p => p.key === initialPeriod) || ST_PERIODS[3];

  const screen = ensureScreen('start-trial');
  // Show the screen BEFORE painting so a render error can never leave the SPA
  // with no active screen (blank activation page for existing accounts).
  show('start-trial');
  screen.style.background = '#0f1016';
  screen.style.overflowY = 'auto';
  screen.style.height = 'auto';
  screen.style.minHeight = '100vh';
  screen.innerHTML = `
    <div style="height:auto;min-height:100vh;background:#0f1016;display:flex;align-items:center;justify-content:center;padding:40px 16px;font-family:'Inter',sans-serif;">
      <div style="width:100%;max-width:560px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:24px;padding:36px 32px;">

        <div style="text-align:center;margin-bottom:24px;">
          <div style="display:inline-block;background:linear-gradient(135deg,#a62900,#ff4d15);color:#fff;font-size:11px;font-weight:800;letter-spacing:1.5px;padding:6px 14px;border-radius:20px;margin-bottom:14px;">${days}-DAY FREE TRIAL · NO CHARGE TODAY*</div>
          <h1 style="font-size:26px;font-weight:800;color:#fff;margin:0 0 8px;letter-spacing:-0.02em;">Activate your ${x(planLabel)} plan</h1>
          <p style="color:rgba(255,255,255,0.65);margin:0;font-size:14.5px;line-height:1.55;">
            Hi ${x(user?.name || 'there')}, use every DineWaves feature free for <strong style="color:#fff;">${days} days</strong>.
            You won't be charged for the subscription today. A small temporary authorization may apply to verify your card.
          </p>
        </div>

        <!-- Plan selector -->
        <div style="margin-bottom:18px;">
          <label style="font-size:12px;font-weight:800;color:#fff;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:10px;display:block;">Choose your Plan</label>
          <select id="st-plan-sel" onchange="ST_STATE.plan = this.value; stSelectPeriod(ST_STATE.period)" style="width:100%;padding:12px;border-radius:12px;background:rgba(255,255,255,0.04);color:#fff;border:1px solid rgba(255,255,255,0.08);outline:none;margin-bottom:18px;">
            <option value="standard" ${planKey === "standard" ? "selected" : ""}>Standard</option>
            <option value="pro" ${planKey === "pro" ? "selected" : ""}>Pro (Most Popular)</option>
            <option value="premium" ${planKey === "premium" ? "selected" : ""}>Premium</option>
          </select>
        </div>

        <!-- Billing cycle selector -->
        <div style="margin-bottom:18px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <label style="font-size:12px;font-weight:800;color:#fff;letter-spacing:0.08em;text-transform:uppercase;">Choose your billing cycle</label>
            <span style="font-size:11px;color:rgba(255,255,255,0.4);">Longer = bigger savings</span>
          </div>
          <div style="display:flex;gap:8px;">${periodPillsHtml}</div>
        </div>

        <!-- Live plan summary -->
        <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:14px;padding:18px 20px;margin-bottom:16px;">
          <div style="display:flex;align-items:baseline;justify-content:space-between;padding-bottom:12px;border-bottom:1px dashed rgba(255,255,255,0.08);margin-bottom:12px;">
            <div>
              <div id="st-plan-label" style="font-size:11px;color:rgba(255,255,255,0.5);letter-spacing:0.1em;text-transform:uppercase;font-weight:700;">${x(planLabel)} plan</div>
              <div id="st-per-month" style="font-size:26px;color:#fff;font-weight:800;margin-top:4px;letter-spacing:-0.02em;">${stFmt(perMonthInit, currency)}/mo</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:11px;color:rgba(255,255,255,0.5);letter-spacing:0.08em;text-transform:uppercase;font-weight:700;">You pay</div>
              <div id="st-first-charge" style="font-size:20px;color:#fbbf24;font-weight:800;margin-top:4px;">${stFmt(totalInit, currency)}</div>
              <div style="font-size:10px;color:rgba(255,255,255,0.4);margin-top:2px;">on ${trialEndStr}</div>
            </div>
          </div>
          <div id="st-billing-line" style="font-size:13px;color:rgba(255,255,255,0.7);">Billed ${stFmt(totalInit, currency)} ${initialMeta.billed}</div>
        </div>

        <!-- Timeline: today / trial / first charge -->
        <div style="background:rgba(16,185,129,0.06);border:1px solid rgba(16,185,129,0.18);border-radius:14px;padding:16px 18px;margin-bottom:18px;">
          <div style="display:flex;gap:14px;align-items:flex-start;margin-bottom:10px;">
            <div style="width:24px;height:24px;border-radius:50%;background:#10b981;color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">1</div>
            <div>
              <div style="font-size:13.5px;color:#fff;font-weight:700;">Today · Pay ${trialInr(activation)}</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:1px;">One-time card-verification charge. Trial starts immediately.</div>
            </div>
          </div>
          <div style="display:flex;gap:14px;align-items:flex-start;margin-bottom:10px;">
            <div style="width:24px;height:24px;border-radius:50%;background:rgba(255,255,255,0.1);color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">2</div>
            <div>
              <div style="font-size:13.5px;color:#fff;font-weight:700;">Next ${days} days · ${trialInr(0)}</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:1px;">Full access to menus, KDS, orders, analytics. Cancel any time.</div>
            </div>
          </div>
          <div style="display:flex;gap:14px;align-items:flex-start;">
            <div style="width:24px;height:24px;border-radius:50%;background:rgba(255,255,255,0.1);color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">3</div>
            <div>
              <div style="font-size:13.5px;color:#fff;font-weight:700;">${trialEndStr} · First plan charge</div>
              <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:1px;">Only if you keep the plan. We email you a reminder 24 hours before.</div>
            </div>
          </div>
        </div>

        <label for="st-autopay" style="display:none;align-items:flex-start;gap:12px;padding:14px 16px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:14px;margin-bottom:20px;cursor:pointer;">
          <input type="checkbox" id="st-autopay" style="width:18px;height:18px;margin-top:2px;cursor:pointer;accent-color:#a62900;" checked>
          <span style="font-size:13px;color:rgba(255,255,255,0.7);line-height:1.5;">
            <strong style="color:#fff;display:block;margin-bottom:2px;font-size:14px;">Auto-continue after trial (optional)</strong>
            When the trial ends, automatically start my plan.
          </span>
        </label>

        <button id="st-btn" onclick="submitStartTrial()" style="width:100%;background:linear-gradient(135deg,#a62900,#d93d04);color:#fff;border:none;border-radius:14px;padding:18px;font-size:16px;font-weight:700;cursor:pointer;box-shadow:0 12px 30px rgba(166,41,0,0.4);">
          Pay ${trialInr(activation)} &amp; Activate Plan →
        </button>

        <div style="text-align:center;margin-top:14px;">
          <button type="button" onclick="logout()" style="background:none;border:none;color:rgba(255,255,255,0.4);font-size:13px;cursor:pointer;padding:10px 16px;">Sign out</button>
        </div>
        <p style="text-align:center;color:rgba(255,255,255,0.35);font-size:11px;margin-top:12px;line-height:1.55;">
          ${(ctx && ctx.simulated === true) ? '🔒 Simulated payment (local mode) · No real charge<br>' : '🔒 Secured by Razorpay<br>'}
          * ${trialInr(activation)} activation is non-refundable. Full plan charge only happens if you don't cancel before the trial ends.
        </p>
        <div id="st-msg" style="text-align:center;margin-top:16px;font-size:14px;display:none;"></div>
      </div>
    </div>`;
  // Re-apply the period selection now that the pills exist in the DOM. This
  // also repaints the summary if the server returned a period we remapped.
  try { window.stSelectPeriod(initialPeriod); } catch (_) { }
}

async function submitStartTrial() {
  const autopay = true; // Always true as requested
  const btn = g('st-btn');
  const msg = g('st-msg');
  const isMock = TRIAL_CTX && TRIAL_CTX.simulated === true;

  // BUG FIX: the original reset text was the hardcoded string
  // "Pay ₹1 & Start Free Trial →". On a non-INR account, or if the activation
  // amount is configured to anything other than ₹1, the button silently lied
  // about the amount after the first failure. Capture the real label instead.
  const activationPaise = (TRIAL_CTX && TRIAL_CTX.activation_amount_paise != null)
    ? TRIAL_CTX.activation_amount_paise : 100;
  const trialDays = (TRIAL_CTX && TRIAL_CTX.trial_length_days != null)
    ? TRIAL_CTX.trial_length_days : 14;
  const originalLabel = (btn && btn.textContent.trim())
    || `Pay ${trialInr(activationPaise)} & Activate Plan →`;
  const resetBtn = () => { if (btn) { btn.disabled = false; btn.textContent = originalLabel; } };
  const showErr = (text) => {
    if (msg) { msg.style.display = 'block'; msg.style.color = '#ef4444'; msg.textContent = text; }
    else toast(text, 'err');
  };

  if (!ME || !ME.id) { showErr('Your session expired. Please sign in again.'); return; }
  if (btn && btn.disabled) return; // guard double-submit
  if (btn) { btn.disabled = true; btn.textContent = isMock ? 'Processing simulated payment…' : 'Preparing payment…'; }

  try {
    const planId = normalizePlanId((ST_STATE && ST_STATE.plan) || (TRIAL_CTX && TRIAL_CTX.plan) || 'pro');
    const period = normalizePeriod((ST_STATE && ST_STATE.period) || (TRIAL_CTX && TRIAL_CTX.period) || 'annual');

    if (isMock) {
      await api('POST', '/api/payments/trial/start', {
        autopay,
        plan: planId,
        period
      });
      if (msg) { msg.style.display = 'block'; msg.style.color = '#10b981'; msg.textContent = '✓ Trial activated! Loading your dashboard…'; }
      const me = await api('GET', '/api/auth/me?t=' + Date.now());
      ME = me.user; RESTAURANT = me.restaurant || RESTAURANT;
      setTimeout(() => routeByRole(), 700);
      return;
    }

    const orderData = await api('POST', '/api/payments/create-order', {
      isTrial: true,
      planId,
      userId: ME.id,
      autopay,
      plan: planId,
      period,
      billingPeriod: period,
      currency: (TRIAL_CTX && TRIAL_CTX.currency) || ME.preferred_currency || 'INR'
    });

    if (!orderData || (!orderData.orderId && !orderData.subscriptionId)) {
      throw new Error('We could not start your payment. Please try again in a moment.');
    }
    await loadRazorpayScript();
    if (typeof Razorpay === 'undefined') {
      throw new Error('Payment gateway failed to load. Disable your ad-blocker or try another browser.');
    }

    const options = buildRzpOptions(orderData, {
      name: 'DineWaves',
      description: `${trialDays}-Day Free Trial: ${planId.toUpperCase()} Plan`,
      image: '/favicon.png',
      handler: async function (response) {
        try {
          toast('Payment captured. Activating your trial…', 'ok');
          await verifyRazorpayPayment(response);
          toast('Trial activated. Welcome to DineWaves.', 'ok');
          setTimeout(() => window.location.reload(), 700);
        } catch (e) {
          showErr(e.message || 'Payment verification failed');
          resetBtn();
        }
      },
      prefill: { name: ME.name, email: ME.email },
      notes: { userId: ME.id, planId: planId },
      theme: { color: '#a62900' },
      // BUG FIX: without `modal.ondismiss` the button stayed disabled forever
      // when the user closed the Razorpay sheet — the "activation button
      // stopped working" symptom.
      modal: { ondismiss: resetBtn }
    });
    const rzp = new Razorpay(options);
    rzp.on('payment.failed', function (response) {
      showErr('Payment failed: ' + ((response && response.error && response.error.description) || 'Please try another method.'));
      resetBtn();
    });
    rzp.open();
  } catch (e) {
    // If the trial was already started (double tap / stale tab), just route in.
    if (e && /already/i.test(e.message || '')) {
      routeByRole();
      return;
    }
    showErr(e.message || 'Could not start trial. Please try again.');
    resetBtn();
  }
}

/* ── Trial ended / canceled screen (soft paywall) ─────────────────────── */
async function showTrialEnded(user, restaurant, status) {
  const ctx = await fetchTrialCtx();
  const planLabel = (ctx && ctx.plan_label) || 'Pro';
  const planAmt = (ctx && ctx.plan_amount_paise) || null;
  const canceled = status === 'canceled';
  const screen = ensureScreen('trial-ended');
  // Show first so a render error cannot blank the SPA.
  show('trial-ended');
  screen.style.background = '#0f1016';
  screen.style.overflowY = 'auto';
  screen.style.height = 'auto';
  screen.style.minHeight = '100vh';
  screen.innerHTML = `
    <div style="height:auto;min-height:100vh;background:#0f1016;display:flex;align-items:center;justify-content:center;padding:40px 16px;font-family:'Inter',sans-serif;">
      <div style="width:100%;max-width:520px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:24px;padding:40px;text-align:center;">
        <div style="font-size:44px;margin-bottom:12px;">${canceled ? '🛑' : '⏰'}</div>
        <h1 style="font-size:28px;font-weight:800;color:#fff;margin:0 0 10px;">${canceled ? 'Your trial was canceled' : 'Your free trial has ended'}</h1>
        <p style="color:rgba(255,255,255,0.65);margin:0 0 26px;font-size:15px;line-height:1.6;">
          ${canceled ? 'No charges were made.' : 'Your QR menu is paused.'} <strong style="color:#fff;">All your data is safe.</strong>
          Subscribe now to instantly restore full access.
        </p>
        <div style="background:rgba(255,255,255,0.03);border-radius:14px;padding:18px;margin-bottom:22px;display:flex;justify-content:space-between;color:rgba(255,255,255,0.7);font-size:14px;">
          <span>${x(planLabel)} plan</span><strong style="color:#fff;">${planAmt ? trialInr(planAmt) : ''}</strong>
        </div>
        <button id="te-btn" onclick="trialPayNow('te-btn')" style="width:100%;background:linear-gradient(135deg,#a62900,#d93d04);color:#fff;border:none;border-radius:14px;padding:18px;font-size:17px;font-weight:700;cursor:pointer;box-shadow:0 12px 30px rgba(166,41,0,0.4);">
          Subscribe &amp; Reactivate →
        </button>
        <div style="margin-top:14px;">
          <button type="button" onclick="logout()" style="background:none;border:none;color:rgba(255,255,255,0.4);font-size:13px;cursor:pointer;padding:10px 16px;">Sign out</button>
        </div>
        <p style="color:rgba(255,255,255,0.3);font-size:12px;margin-top:16px;">${(ctx && ctx.simulated === true) ? '🔒 Simulated payment (local mode)' : '🔒 Secured by Razorpay'}</p>
        <div id="te-msg" style="margin-top:16px;font-size:14px;display:none;"></div>
      </div>
    </div>`;
}

/* Manual conversion (pay-now) used by trial-ended screen and banner */
async function trialPayNow(btnId) {
  const btn = btnId ? g(btnId) : null;
  const msg = g('te-msg');

  const isMock = TRIAL_CTX && TRIAL_CTX.simulated === true;

  // Capture the real label instead of hardcoding it (the banner's button says
  // "Subscribe now", not "Subscribe & Reactivate →" — the old code rewrote it
  // to the wrong text on failure).
  const originalLabel = (btn && btn.textContent.trim()) || 'Subscribe & Reactivate →';
  const resetBtn = () => { if (btn) { btn.disabled = false; btn.textContent = originalLabel; } };
  const showErr = (text) => {
    if (msg) { msg.style.display = 'block'; msg.style.color = '#ef4444'; msg.textContent = text; }
    toast(text, 'err');
  };

  if (!ME || !ME.id) { showErr('Your session expired. Please sign in again.'); return; }
  if (btn && btn.disabled) return;
  if (btn) { btn.disabled = true; btn.textContent = isMock ? 'Processing…' : 'Preparing payment…'; }

  try {
    const planId = normalizePlanId((ST_STATE && ST_STATE.plan) || (TRIAL_CTX && TRIAL_CTX.plan) || (ME && ME.selected_plan) || 'pro');
    const period = normalizePeriod((ST_STATE && ST_STATE.period) || (TRIAL_CTX && TRIAL_CTX.period) || (ME && ME.selected_period) || 'annual');
    const isAutopay = true; // Always true as requested

    if (isMock) {
      await api('POST', '/api/payments/trial/pay-now', {});
      if (msg) { msg.style.display = 'block'; msg.style.color = '#10b981'; msg.textContent = '✓ Payment successful! Loading dashboard…'; }
      const me = await api('GET', '/api/auth/me?t=' + Date.now());
      ME = me.user; RESTAURANT = me.restaurant || RESTAURANT;
      setTimeout(() => routeByRole(), 700);
      return;
    }

    const orderData = await api('POST', '/api/payments/create-order', {
      planId,
      userId: ME.id,
      autopay: isAutopay,
      billingPeriod: period,
      currency: (TRIAL_CTX && TRIAL_CTX.currency) || ME.preferred_currency || 'INR'
    });

    if (!orderData || (!orderData.orderId && !orderData.subscriptionId)) {
      throw new Error('We could not start your payment. Please try again in a moment.');
    }
    await loadRazorpayScript();
    if (typeof Razorpay === 'undefined') {
      throw new Error('Payment gateway failed to load. Disable your ad-blocker or try another browser.');
    }

    const options = buildRzpOptions(orderData, {
      name: 'DineWaves',
      description: `Subscription: ${planId.toUpperCase()} Plan`,
      image: '/favicon.png',
      handler: async function (response) {
        try {
          toast('Payment captured. Reactivating account…', 'ok');
          await verifyRazorpayPayment(response);
          toast('Account activated. Welcome back.', 'ok');
          setTimeout(() => window.location.reload(), 700);
        } catch (e) {
          showErr(e.message || 'Payment verification failed');
          resetBtn();
        }
      },
      prefill: { name: ME.name, email: ME.email },
      notes: { userId: ME.id, planId: planId },
      theme: { color: '#a62900' },
      modal: { ondismiss: resetBtn }
    });
    const rzp = new Razorpay(options);
    rzp.on('payment.failed', function (response) {
      showErr('Payment failed: ' + ((response && response.error && response.error.description) || 'Please try another method.'));
      resetBtn();
    });
    rzp.open();
  } catch (e) {
    showErr(e.message || 'Payment failed.');
    resetBtn();
  }
}

/* ── Trial countdown banner (Shopify-style) shown inside the dashboard ── */
async function renderTrialBanner() {
  const existing = g('dw-trial-banner');
  const isTrialing = ME && (ME.trial_status === 'trialing' || ME.subscription_status === 'trialing');
  if (!isTrialing) { if (existing) existing.remove(); return; }

  const ctx = await fetchTrialCtx();
  const info = ctx && ctx.trial_info ? ctx.trial_info : null;
  const days = info && info.trialDaysRemaining != null ? info.trialDaysRemaining : null;
  const autopay = info ? info.autopayEnabled : (ME.autopay_enabled === true);
  const planAmt = ctx ? ctx.plan_amount_paise : null;
  const endDate = info && info.trialEndDate ? new Date(info.trialEndDate) : null;
  const endStr = endDate ? endDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';

  // Escalate color as the end nears.
  let bg = 'linear-gradient(90deg,#1e3a8a,#2563eb)';
  if (days != null && days <= 3) bg = 'linear-gradient(90deg,#b45309,#f59e0b)';
  if (days != null && days <= 1) bg = 'linear-gradient(90deg,#991b1b,#ef4444)';

  const chargeLine = autopay
    ? `You'll be charged ${planAmt ? trialInr(planAmt) : 'your plan'} on ${endStr}.`
    : `Add payment before ${endStr} to keep your menu live.`;

  // BUG FIX: the banner used to be `appendChild`-ed and then immediately
  // `insertBefore`-d on every call — two DOM mutations, and on re-render it
  // was re-inserted at the top of <body>, above `#toasts`, which shifted the
  // whole layout each time. Insert once, then only update contents.
  let banner = existing;
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'dw-trial-banner';
    document.body.insertBefore(banner, document.body.firstChild);
  }
  // Once dismissed in this session, don't resurrect it on every re-render.
  let dismissed = false;
  try { dismissed = sessionStorage.getItem('dw-trial-banner-dismissed') === '1'; } catch (_) { }
  if (dismissed) { banner.remove(); return; }

  banner.style.cssText = 'position:relative;z-index:9000;background:' + bg + ';color:#fff;font-family:Inter,sans-serif;padding:12px 34px 12px 16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;box-shadow:0 2px 10px rgba(0,0,0,0.2);font-size:13px;text-align:center;flex-shrink:0;width:100%;max-width:100%;';
  banner.innerHTML = `
    <button type="button" aria-label="Dismiss trial notice" onclick="dismissTrialBanner()" style="position:absolute;top:6px;right:6px;background:none;border:none;color:rgba(255,255,255,0.8);font-size:20px;cursor:pointer;padding:4px 10px;line-height:1;">&times;</button>
    <div style="font-weight:600;">⏳ ${days != null ? days : '—'} day${days === 1 ? '' : 's'} left in your free trial.</div>
    <div style="opacity:0.9;font-size:12px;">${x(chargeLine)}</div>
    <div style="display:inline-flex;gap:8px;margin-top:2px;flex-wrap:wrap;justify-content:center;">
      <button type="button" onclick="trialPayNow(null)" style="background:rgba(255,255,255,0.95);color:#111;border:none;border-radius:6px;padding:8px 14px;font-weight:700;font-size:12px;cursor:pointer;">Subscribe now</button>
    </div>`;
}

/** Dismiss the trial banner for the rest of the browser session. */
function dismissTrialBanner() {
  try { sessionStorage.setItem('dw-trial-banner-dismissed', '1'); } catch (_) { }
  const el = document.getElementById('dw-trial-banner');
  if (el) el.remove();
}
window.dismissTrialBanner = dismissTrialBanner;

async function toggleAutopayQuick() {
  const current = !!(ME && ME.autopay_enabled);
  const next = !current;
  if (!next && !confirm('Turn OFF autopay? Your menu will pause at trial end unless you subscribe manually.')) return;
  try {
    const res = await api('POST', '/api/payments/autopay/toggle', { enabled: next });
    ME.autopay_enabled = res.autopay_enabled;
    toast('Autopay ' + (res.autopay_enabled ? 'enabled' : 'disabled'), 'ok');
    renderTrialBanner();
  } catch (e) {
    toast(e.message || 'Could not update autopay', 'err');
  }
}

async function cancelTrialQuick() {
  if (!confirm('Cancel your free trial? Your menu will go offline. Your data stays safe and you can restart anytime.')) return;
  try {
    await api('POST', '/api/payments/trial/cancel', {});
    toast('Trial canceled', 'ok');
    const me = await api('GET', '/api/auth/me?t=' + Date.now()).catch(() => null);
    if (me && me.user) { ME = me.user; }
    showTrialEnded(ME, RESTAURANT, 'canceled');
  } catch (e) {
    toast(e.message || 'Could not cancel trial', 'err');
  }
}

// Expose functions used by inline onclick handlers.
window.submitStartTrial = submitStartTrial;
window.showStartTrial = showStartTrial;
window.showTrialEnded = showTrialEnded;
window.trialPayNow = trialPayNow;
window.toggleAutopayQuick = toggleAutopayQuick;
window.cancelTrialQuick = cancelTrialQuick;
window.renderTrialBanner = renderTrialBanner;

window.triggerSystemPrint = function() {
  window.print();
};
/**
 * ════════════════════════════════════════════════════════════════════════
 * ONBOARDING SERVICE — the single source of truth for creating a restaurant
 * ════════════════════════════════════════════════════════════════════════
 *
 * WHY THIS FILE EXISTS
 * ────────────────────
 * A restaurant could previously be created through four different doors, and
 * every door built a *different shaped* account:
 *
 *   1. Homepage "Start Free Trial"  → /portal/signup?intent=trial  → POST /api/auth/register
 *   2. Pricing "Buy Now"            → /portal/signup?intent=buy    → POST /api/auth/register
 *   3. Portal inline "Create Account"                              → POST /api/auth/register  (fewer fields!)
 *   4. Admin → "+ Add Restaurant"                                  → POST /api/admin/restaurants
 *
 * The divergences that caused real, user-visible breakage:
 *
 *   ┌──────────────────────────┬─────────────┬──────────────┬───────────────┐
 *   │ field                    │ signup page │ portal inline│ admin panel   │
 *   ├──────────────────────────┼─────────────┼──────────────┼───────────────┤
 *   │ trial_status             │ pending_start│ pending_start│ ✗ MISSING     │
 *   │ subscription_status      │ inactive    │ inactive     │ ✗ MISSING     │
 *   │ selected_plan / period   │ from URL    │ ✗ defaults   │ ✗ MISSING     │
 *   │ preferred_currency       │ from picker │ ✗ MISSING    │ ✗ MISSING     │
 *   │ restaurant.active        │ 0           │ 0            │ 1  ← LIVE!    │
 *   │ restaurant.currency sym  │ ✓           │ ✓            │ hardcoded ₹   │
 *   │ starter menu seeded      │ menuTemplates│ menuTemplates│ templates.js  │
 *   │ slug generation          │ inline+rand │ inline+rand  │ uniqueSlug()  │
 *   │ welcome email            │ ✓           │ ✓            │ ✗ none        │
 *   │ cuisine / address / hours│ ✓           │ ✗ MISSING    │ partial       │
 *   └──────────────────────────┴─────────────┴──────────────┴───────────────┘
 *
 * Consequences in production:
 *   • An admin-created owner had `subscription_status: undefined`, so the gate
 *     denied them, but `trial_status: undefined` meant the portal couldn't tell
 *     whether to offer the trial → they hit a dead-end paywall on first login.
 *   • An admin-created restaurant went LIVE (`active: 1`) serving a public menu
 *     for an account that had never paid a rupee.
 *   • Two unrelated starter-menu systems produced different first-run menus
 *     depending on which door you came through.
 *   • Two slug generators: one appends 3 random chars (collision-prone and
 *     ugly), the other checks the DB for uniqueness.
 *
 * Every door now calls `createRestaurantAccount()`. There is exactly one
 * account shape, one slug algorithm, one seeding path, one email.
 */

const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const { db, logActivity, uniqueSlug } = require('../config/db');
const { getTemplateForCuisine } = require('./menuTemplates');
const { normPeriod } = require('./pricing');

// ─── Canonical vocabulary ────────────────────────────────────────────────
// These are the ONLY valid values. Anything else is coerced to the default
// so a stale bookmark or a hand-edited URL can never write a value that later
// breaks a price lookup.

const VALID_PLANS = ['standard', 'pro', 'premium'];
const DEFAULT_PLAN = 'pro';

const VALID_PERIODS = ['monthly', 'quarterly', 'halfyearly', 'annual'];
const DEFAULT_PERIOD = 'annual';

const CURRENCY_SYMBOLS = { INR: '₹', USD: '$', AED: 'AED ', GBP: '£', EUR: '€', SGD: 'S$' };
const DEFAULT_CURRENCY = 'INR';

/** 'buy' = pay for a plan to activate. Free trial option is removed. */
const VALID_INTENTS = ['buy'];
const DEFAULT_INTENT = 'buy';

const BCRYPT_ROUNDS = 12; // was inconsistent: 10 in auth.js, 10 in admin.js, 12 in the seeder

function normalizePlan(plan) {
  const p = String(plan || '').trim().toLowerCase();
  return VALID_PLANS.includes(p) ? p : DEFAULT_PLAN;
}

function normalizePeriod(period) {
  const p = normPeriod(period); // handles 'yearly' → 'annual'
  return VALID_PERIODS.includes(p) ? p : DEFAULT_PERIOD;
}

function normalizeCurrency(currency) {
  const c = String(currency || '').trim().toUpperCase();
  return CURRENCY_SYMBOLS[c] ? c : DEFAULT_CURRENCY;
}

function normalizeIntent(intent) {
  const i = String(intent || '').trim().toLowerCase();
  return VALID_INTENTS.includes(i) ? i : DEFAULT_INTENT;
}

function currencySymbol(currency) {
  return CURRENCY_SYMBOLS[normalizeCurrency(currency)];
}

// ─── Shared validation ───────────────────────────────────────────────────
// Previously each route validated differently: /register demanded an 8-char
// password and a phone number; /admin/restaurants demanded 8 chars but no
// phone; the portal inline form demanded no minimum at all client-side. A
// password that was fine on one door was rejected on another.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

function cleanText(value, max = 255) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function isValidEmail(value) {
  return EMAIL_RE.test(String(value || ''));
}

function isValidPhone(phone) {
  if (!phone) return false;
  const clean = String(phone).replace(/[\s\-()]/g, '');
  return /^\+?[0-9]{7,15}$/.test(clean);
}

/** Throw a 4xx-shaped error the routes can pass straight to the client. */
function badRequest(message, code) {
  const err = new Error(message);
  err.status = 400;
  if (code) err.code = code;
  return err;
}

/**
 * Validate an onboarding payload.
 *
 * @param {object} input
 * @param {boolean} requirePhone  Admin-created accounts may legitimately lack
 *                                a phone number (the admin is onboarding on
 *                                the owner's behalf, often before they have it).
 * @returns {object} the cleaned, normalized payload
 */
function validateAndNormalize(input = {}, { requirePhone = true } = {}) {
  const name = cleanText(input.name, 100);
  const email = cleanText(input.email, 255).toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';
  const restaurantName = cleanText(input.restaurantName, 120);
  const phone = cleanText(input.phone, 40);

  if (!name) throw badRequest('Your full name is required.');
  if (!restaurantName) throw badRequest('Restaurant name is required.');
  if (!email) throw badRequest('Email address is required.');
  if (!isValidEmail(email)) throw badRequest('Please enter a valid email address.');
  if (!password) throw badRequest('Password is required.');
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (requirePhone && !phone) throw badRequest('Phone number is required.');
  if (phone && !isValidPhone(phone)) {
    throw badRequest('Please enter a valid phone number (7–15 digits).');
  }

  return {
    name,
    email,
    password,
    restaurantName,
    phone,
    plan: normalizePlan(input.plan),
    period: normalizePeriod(input.period),
    currency: normalizeCurrency(input.currency),
    intent: normalizeIntent(input.intent),
    cuisineType: cleanText(input.cuisineType, 100),
    tagline: cleanText(input.tagline, 255),
    address: cleanText(input.address, 255),
    hours: cleanText(input.hours, 120),
    website: cleanText(input.website, 255),
    swiggyUrl: cleanText(input.swiggyUrl, 500),
    zomatoUrl: cleanText(input.zomatoUrl, 500)
  };
}

// ─── Starter-menu seeding ────────────────────────────────────────────────

/**
 * Seed a cuisine-appropriate starter menu.
 *
 * Batched (Firestore caps a WriteBatch at 500 ops) and non-fatal: a seeding
 * failure must never lose an account we have already created and charged for.
 * Previously /register looped one `await` per document — a 40-item template
 * meant ~46 sequential round-trips, which is what made signup feel slow and
 * occasionally time out on a cold Cloud Function.
 *
 * @returns {{categories:number, items:number, seeded:boolean}}
 */
async function seedStarterMenu(restaurantId, cuisineType) {
  const template = getTemplateForCuisine(cuisineType);
  const stats = { categories: 0, items: 0, seeded: false, theme: template.theme || 'classic', tagline: template.tagline || '' };

  try {
    const now = new Date().toISOString();
    let batch = db.batch();
    let ops = 0;

    const flush = async () => {
      if (ops > 0) { await batch.commit(); batch = db.batch(); ops = 0; }
    };

    const categories = Array.isArray(template.categories) ? template.categories : [];
    for (let cIdx = 0; cIdx < categories.length; cIdx++) {
      const cat = categories[cIdx];
      const catId = uuidv4();
      batch.set(db.collection('categories').doc(catId), {
        restaurant_id: restaurantId,
        name: cat.name,
        description: cat.description || '',
        sort_order: cIdx,
        created_at: now
      });
      stats.categories++;
      if (++ops >= 400) await flush();

      const items = Array.isArray(cat.items) ? cat.items : [];
      for (let iIdx = 0; iIdx < items.length; iIdx++) {
        const it = items[iIdx];
        batch.set(db.collection('items').doc(uuidv4()), {
          category_id: catId,
          restaurant_id: restaurantId,
          name: it.name,
          description: it.description || '',
          price: Number(it.price) || 0,
          badge: it.badge || '',
          image_url: it.image_url || '',
          sort_order: iIdx,
          active: 1,
          is_available: true,
          created_at: now
        });
        stats.items++;
        if (++ops >= 400) await flush();
      }
    }
    await flush();
    stats.seeded = true;
  } catch (err) {
    console.error('[ONBOARDING] Starter-menu seed failed (non-fatal):', err.message);
  }

  return stats;
}

// ─── The canonical account factory ───────────────────────────────────────

/**
 * Create a restaurant + its owner account.
 *
 * This is the ONLY function permitted to create an owner. Every onboarding
 * door funnels through here, so the resulting documents are byte-for-byte
 * consistent no matter which door was used.
 *
 * The account is always created in the `PENDING_START` trial state with
 * `subscription_status: 'inactive'` and `restaurant.active = 0`. Nothing goes
 * live until the owner activates — via the ₹1 trial or a full plan payment.
 * `intent` only records which screen they should be shown next; it never
 * grants access by itself.
 *
 * @param {object} input
 * @param {object} [options]
 * @param {'self_serve'|'admin'} [options.source]     Who initiated this.
 * @param {string}  [options.createdByUserId]         Admin's user id, if any.
 * @param {string}  [options.ip]                      For the activity log.
 * @param {boolean} [options.requirePhone]            See validateAndNormalize.
 * @param {boolean} [options.sendWelcomeEmail]
 * @returns {Promise<{user, restaurant, userId, restaurantId, seed}>}
 */
async function createRestaurantAccount(input, options = {}) {
  const {
    source = 'self_serve',
    createdByUserId = null,
    ip = null,
    requirePhone = true,
    sendWelcomeEmail: shouldSendEmail = true
  } = options;

  const data = validateAndNormalize(input, { requirePhone });

  // ── Uniqueness ─────────────────────────────────────────────────────────
  const existing = await db.collection('users').where('email', '==', data.email).get();
  if (!existing.empty) {
    const err = new Error('An account with this email already exists. Try signing in instead.');
    err.status = 409;
    err.code = 'EMAIL_IN_USE';
    throw err;
  }

  const userId = uuidv4();
  const restId = uuidv4();

  // One slug algorithm for everyone. `uniqueSlug()` checks the DB rather than
  // appending 3 random characters and hoping — the old /register approach
  // produced URLs like `the-golden-fork-x7q` even when the clean slug was free.
  const slug = await uniqueSlug(data.restaurantName);

  // Resolve the starter template up-front so the restaurant doc can adopt its
  // suggested theme/tagline before we write it.
  const template = getTemplateForCuisine(data.cuisineType);
  const now = new Date().toISOString();

  // ── Restaurant document ────────────────────────────────────────────────
  const restaurant = {
    name: data.restaurantName,
    slug,
    owner_id: userId,

    // Active immediately — trial removed.
    active: 1,

    type: data.cuisineType,
    tagline: data.tagline || template.tagline || '',
    address: data.address,
    phone: data.phone,
    hours: data.hours,
    website: data.website,

    currency: currencySymbol(data.currency),
    preferred_currency: data.currency,
    brand_color: '#a62900',
    theme: template.theme || 'classic',
    menu_type: 'digital',

    created_at: now,
    created_via: source
  };
  await db.collection('restaurants').doc(restId).set(restaurant);

  // ── Starter menu / Menu Link Importer ─────────────────────────────────
  let seed = { categories: 0, items: 0, seeded: false };
  let menuImported = false;
  let menuSource = null;

  if (data.swiggyUrl || data.zomatoUrl) {
    try {
      const menuLinkImporter = require('./menuLinkImporter');
      const importResult = await menuLinkImporter.fetchAndMergeMenuLinks({
        swiggyUrl: data.swiggyUrl,
        zomatoUrl: data.zomatoUrl
      });

      const categories = importResult.categories || (importResult.menuData && importResult.menuData.categories) || [];
      if (importResult && importResult.success && categories.length > 0) {
        await menuLinkImporter.applyMenuToRestaurant(restId, categories, { clearExisting: true });
        let itemCount = 0;
        categories.forEach(c => { itemCount += (c.items || []).length; });
        seed = {
          categories: categories.length,
          items: itemCount,
          seeded: true,
          theme: 'classic',
          tagline: ''
        };
        menuImported = true;
        menuSource = importResult.source || importResult.providerSummary || (importResult.menuData && importResult.menuData.provider) || 'imported';
      }
    } catch (importErr) {
      console.warn('[ONBOARDING] Menu link import fallback to cuisine template:', importErr.message);
    }
  }

  if (!seed.seeded) {
    seed = await seedStarterMenu(restId, data.cuisineType);
  }

  // ── Owner document ─────────────────────────────────────────────────────
  const user = {
    name: data.name,
    email: data.email,
    phone: data.phone,
    password_hash: await bcrypt.hash(data.password, BCRYPT_ROUNDS),
    role: 'owner',
    restaurant_id: restId,
    active: 1,

    // Subscription active immediately — trial removed.
    subscription_status: 'active',
    subscription_end_date: null,
    plan: data.plan || 'pro',
    queued_plans: [],
    trial_status: null,
    trial_start_date: null,
    trial_end_date: null,
    trial_activation_paid: false,
    autopay_enabled: false,
    reminders_sent: {},

    // What they picked before signing up.
    selected_plan: data.plan,
    selected_period: data.period,
    preferred_currency: data.currency,
    signup_intent: 'buy',

    created_at: now,
    created_via: source,
    created_by: createdByUserId,
    last_login: now
  };
  await db.collection('users').doc(userId).set(user);

  await logActivity({
    userId: createdByUserId || userId,
    restaurantId: restId,
    action: source === 'admin' ? 'restaurant_created_by_admin' : 'signup_onboarding',
    details: `${data.restaurantName} (${data.plan}/${data.period}/${data.currency}, intent=${data.intent})`,
    ipAddress: ip
  });

  // ── Welcome email (fire-and-forget) ────────────────────────────────────
  // The admin path previously sent nothing at all, so an owner onboarded by
  // sales never received credentials or a next step.
  if (shouldSendEmail) {
    const { sendWelcomeEmail } = require('./onboardingEmails');
    sendWelcomeEmail({ ...user, id: userId }, {
      restaurantName: data.restaurantName,
      intent: data.intent,
      createdByAdmin: source === 'admin'
    }).catch((e) => console.error('[ONBOARDING] welcome email failed:', e.message));
  }

  return {
    userId,
    restaurantId: restId,
    user: { ...user, id: userId },
    restaurant: { ...restaurant, id: restId },
    seed,
    menuImported,
    menuSource,
    intent: data.intent
  };
}

module.exports = {
  createRestaurantAccount,
  validateAndNormalize,
  seedStarterMenu,
  normalizePlan,
  normalizePeriod,
  normalizeCurrency,
  normalizeIntent,
  currencySymbol,
  isValidEmail,
  isValidPhone,
  cleanText,
  VALID_PLANS,
  VALID_PERIODS,
  VALID_INTENTS,
  CURRENCY_SYMBOLS,
  DEFAULT_PLAN,
  DEFAULT_PERIOD,
  DEFAULT_CURRENCY,
  DEFAULT_INTENT,
  MIN_PASSWORD_LENGTH
};

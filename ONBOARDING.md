# DineWaves — Onboarding Architecture

**Status:** unified 2026-09-30.  
**Rule:** there is exactly ONE way to create a restaurant account. Every entry
point funnels into [`createRestaurantAccount()`](utils/onboardingService.js:1).
If you add a new signup surface, it must call that function — do not hand-roll
another account shape.

---

## 1. The four doors (and where they now lead)

| # | Entry point | URL it opens | API it calls |
|---|---|---|---|
| 1 | Homepage / city / blog / footer CTAs | `/portal/signup?intent=trial` | `POST /api/auth/register` |
| 2 | Pricing page plan buttons | `/portal/signup?plan=…&period=…&currency=…&intent=…` | `POST /api/auth/register` |
| 3 | Portal "Create Account" link | `/portal/signup` (carries saved selection) | `POST /api/auth/register` |
| 4 | Admin → **+ Add Restaurant** | in-portal modal | `POST /api/admin/restaurants` |

All four now converge:

```
  door 1 ─┐
  door 2 ─┼─► /portal/signup ─► POST /api/auth/register ──┐
  door 3 ─┘                                               ├─► createRestaurantAccount()
  door 4 ─────────────────► POST /api/admin/restaurants ──┘         │
                                                                    ▼
                                              identical user + restaurant documents
                                              identical starter menu
                                              identical welcome email
                                              trial_status = pending_start
                                              restaurant.active = 0
```

---

## 2. The canonical URL contract

Every signup CTA in the product resolves to this exact shape:

```
/portal/signup?plan=<standard|pro|premium>
              &period=<monthly|quarterly|halfyearly|annual>
              &currency=<INR|USD|GBP|EUR|AED|SGD>
              &intent=<trial|buy>
```

* **All params are optional.** Missing or invalid values are coerced to
  `pro` / `annual` / `INR` / `trial`.
* **The URL is the source of truth.** `localStorage` is a fallback only, for
  visitors who arrive at a bare `/portal/signup`. This matters because
  `localStorage` throws in Safari private mode and in in-app webviews —
  relying on it is what previously made the pricing buttons silently dead for
  those users.
* `intent` decides only which screen is shown *after* signup
  (`trial` → Start-Trial, `buy` → paywall). It never grants access.
* `/portal/signup.html` **301s** to `/portal/signup` so the funnel isn't split
  across two URLs in analytics or the search index.

Client helper: [`buildSignupUrl()`](public/portal/app-v2.js:1) in the portal.

---

## 3. What every account looks like

Produced identically by all four doors:

```js
// users/{id}
{
  name, email, phone,
  password_hash,            // bcrypt, 12 rounds
  role: 'owner',
  restaurant_id,
  active: 1,

  subscription_status: 'inactive',
  subscription_end_date: null,
  plan: null,
  queued_plans: [],

  trial_status: 'pending_start',
  trial_start_date: null,
  trial_end_date: null,
  trial_activation_paid: false,
  autopay_enabled: false,
  reminders_sent: {},

  selected_plan,            // 'standard' | 'pro' | 'premium'
  selected_period,          // 'monthly' | 'quarterly' | 'halfyearly' | 'annual'
  preferred_currency,       // 'INR' | 'USD' | 'GBP' | 'EUR' | 'AED' | 'SGD'
  signup_intent,            // 'trial' | 'buy'

  created_at, created_via,  // 'self_serve' | 'admin'
  created_by,               // admin user id, or null
  last_login
}

// restaurants/{id}
{
  name, slug,               // slug via the shared uniqueSlug() in db.js
  owner_id,
  active: 0,                // ← ALWAYS offline until the owner activates
  type, tagline, address, phone, hours, website,
  currency,                 // display symbol, e.g. '₹'
  preferred_currency,       // ISO code
  brand_color: '#a62900',
  theme,                    // suggested by the cuisine template
  created_at, created_via
}
```

Plus a cuisine-appropriate starter menu (categories + items), batched, seeded
from [`utils/menuTemplates.js`](utils/menuTemplates.js:1).

---

## 4. What was broken before (the parity gaps)

| Field / behaviour | signup page | portal inline | admin panel |
|---|---|---|---|
| `trial_status` | `pending_start` | `pending_start` | ❌ **missing** |
| `subscription_status` | `inactive` | `inactive` | ❌ **missing** |
| `selected_plan` / `period` | from URL | ❌ defaults | ❌ **missing** |
| `preferred_currency` | from picker | ❌ missing | ❌ **missing** |
| `restaurant.active` | `0` | `0` | ⚠️ **`1` — went LIVE** |
| Starter menu source | `menuTemplates.js` | `menuTemplates.js` | ⚠️ `templates.js` |
| Slug algorithm | inline + 3 random chars | inline + random | `uniqueSlug()` |
| bcrypt rounds | 10 | 10 | 10 (seeder used 12) |
| Welcome email | ✅ | ✅ | ❌ **none** |
| Cuisine/address/hours | ✅ | ❌ **missing** | partial |
| Min password | 8 (server) | 6 (form) | 6 (form) / 8 (server) |

### Real consequences

1. **Admin-created owners hit a dead end.** With `subscription_status`
   undefined the gate denied them, but with `trial_status` also undefined the
   portal couldn't tell whether to offer the trial — so they landed on a
   renewal paywall with no way to start the trial they were promised.
2. **Unpaid menus went public.** `active: 1` on the admin path published a
   live QR menu for an account that had never paid.
3. **Two different products.** Someone who signed up through the portal's
   inline form got a generic starter menu, no currency preference and no
   selected plan — visibly different from a `/portal/signup` user.
4. **Two starter-menu catalogues.** Signup seeded from `menuTemplates.js`; the
   portal's "apply template" picker served `templates.js`. Same user, two
   incompatible menu structures.
5. **Opposite primary CTAs.** `pricing.html` led with **Buy Now**;
   `index.html` led with **Start Free Trial** — for the same plans.
6. **Broken links.** ~30 "Get Started" buttons pointed at `/portal`, the
   *sign-in* screen, not signup. And `/portal/signup` (without `.html`) had no
   route at all — it fell through to the SPA shell and showed a sign-in box.
7. **Four copies of the post-login routing decision** (`boot()`, `doAuth()`
   success, `doAuth()` catch, `loadRestaurant()`) which disagreed: two honoured
   `signup_intent`, one didn't, one ignored expired/canceled entirely. The same
   account could land on a different screen depending on whether you
   refreshed, signed in, or arrived from signup.

---

## 5. Where the logic lives now

| Concern | Owner |
|---|---|
| Account creation, validation, normalization, seeding | [`utils/onboardingService.js`](utils/onboardingService.js:1) |
| Welcome email (all doors, intent-aware) | [`utils/onboardingEmails.js`](utils/onboardingEmails.js:1) |
| Starter-menu catalogue | [`utils/menuTemplates.js`](utils/menuTemplates.js:1) |
| Slug generation | `uniqueSlug()` in [`db.js`](db.js:433) |
| Self-serve HTTP endpoint | [`routes/auth.js`](routes/auth.js:1) → `POST /register` |
| Admin HTTP endpoint | [`routes/admin.js`](routes/admin.js:1) → `POST /restaurants` |
| Canonical signup page route + 301 | [`server.js`](server.js:189) |
| Post-login screen routing (ONE copy) | `routeInactiveOwner()` in [`public/portal/app-v2.js`](public/portal/app-v2.js:1) |
| Trial status for legacy rows | `resolveTrialStatus()` in [`utils/subscriptionGate.js`](utils/subscriptionGate.js:1) |

---

## 6. Validation rules (client and server must match)

Defined once in [`utils/onboardingService.js`](utils/onboardingService.js:1) and
mirrored by the signup form and the admin modal:

| Field | Rule |
|---|---|
| `name` | required, ≤100 chars |
| `restaurantName` | required, ≤120 chars |
| `email` | required, `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`, lowercased |
| `password` | required, **≥8 chars** |
| `phone` | required for self-serve, optional for admin; 7–15 digits |
| `plan`/`period`/`currency`/`intent` | coerced to the valid set, never rejected |

If you change a rule, change it in `onboardingService.js` **and** in the two
forms, or a field will be accepted on one door and rejected on another.

---

## 7. Adding a fifth door

1. Link to `/portal/signup` with the canonical query params. Done — the
   existing page handles everything.
2. Only if you genuinely need a separate API: call
   `createRestaurantAccount(input, { source: 'your_source' })`. Never write to
   `users` / `restaurants` directly.

---

## 8. Manual test plan (browser — do not script these)

Per `AGENTS.md` §1.1/§2.3, test auth flows in a browser, not from the shell.

1. **Homepage → Start Free Trial** → signup page shows "Start Free Trial →",
   trial-first copy. Complete it → Start-Trial screen.
2. **Pricing → Premium → Buy plan now** → signup page shows "Continue to
   Payment →". Complete it → paywall with **Premium** preselected.
3. **Pricing → currency GBP → Pro → Start Free Trial** → signup's country
   selector reads GBP; after signup the activation screen prices in £.
4. **Portal → Create Account** → lands on `/portal/signup`, not an inline form.
5. **Admin → + Add Restaurant** → create one, then sign in as that owner.
   They must see the **Start-Trial** screen (not a paywall), the restaurant
   must be **inactive**, and a welcome email must appear (check the
   `mock_emails` collection when `MOCK_EMAILS=true`).
6. **`/portal/signup.html`** → 301s to `/portal/signup`, params preserved.
7. **Already signed in → `/portal/signup`** → redirects to `/portal`.
8. **Safari private mode** → the pricing buttons still navigate (this was the
   `localStorage` throw).
9. A restaurant named **`Joe's Diner`** creates cleanly via both doors.

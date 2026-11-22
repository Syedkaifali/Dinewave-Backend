# DineWaves — 14-Day Free Trial (LOCAL-ONLY / Fully Simulated)

## 0. Scope & Constraints (READ FIRST)

This feature is being built and run **entirely locally** using the existing mock stack. **No real external services** are used:

- **Database:** local JSON mock via [`firebase-mock.js`](../firebase-mock.js:1) → `local_db.json` (enabled by `USE_LOCAL_MOCK_DB=true`). No real Firestore.
- **Payments:** **No real Razorpay API calls.** A **simulated payment layer** replaces the gateway. The ₹1 charge and any day-15 charge are mock records written to the local DB.
- **Emails:** **No real SMTP.** Emails are **simulated** — logged to console and stored in a new `mock_emails` collection so you can inspect them in `local_db.json`.
- **Scheduler:** **No Firebase Scheduled Functions / Cloud Scheduler.** Reminders + trial expiry run via an **in-process interval** (started only in local mode) plus a **manual trigger endpoint** for instant testing.

### Confirmed business decisions
1. **₹1 to start the trial** — user pays ₹1 (simulated) to activate. **The ₹1 is NOT refunded.**
2. **Autopay is OPTIONAL** — presented as a checkbox the user must **consciously choose** (explicit consent captured). It is **not** mandatory.
   - Autopay **ON** → on day 15 the plan is auto-charged (simulated) → account becomes `active`.
   - Autopay **OFF** → on day 15 the trial ends → account becomes `expired`; user must pay manually to continue. Reminders push them to pay.
3. **Cancellation** — user can **cancel the trial and/or autopay at any time** from the portal.

---

## 1. Why this fits the existing codebase

- [`isSubscriptionActive()`](../utils/subscriptionGate.js:58) **already accepts a `'trialing'` status** (checked, never set today) — we will finally use it.
- The mock DB already has `pending_orders` and `processed_webhooks` collections in [`firebase-mock.js`](../firebase-mock.js:27) — reused for simulated payments.
- The paywall/gate plumbing across [`server.js`](../server.js:174), [`routes/auth.js`](../routes/auth.js:125), and the portal [`app-v2.js`](../public/portal/app-v2.js:213) is mature and reused.
- `clientSubscriptionPaid()` in the portal already treats `trialing` as paid ([line 66](../public/portal/app-v2.js:66)).
- The existing real Razorpay code in [`routes/payment.js`](../routes/payment.js:1) stays intact but is **bypassed** in local mode by the simulated layer (guarded by a mode flag), so nothing breaks and it can be flipped to real later.

---

## 2. Trial lifecycle (local, simulated)

```mermaid
stateDiagram-v2
    [*] --> pending_start: Sign up
    pending_start --> trialing: Pay Rupee1 simulated
    trialing --> active: Day 15 autopay ON simulated charge
    trialing --> expired: Day 15 autopay OFF
    trialing --> canceled: User cancels
    expired --> active: Manual pay
    active --> canceled: User cancels autopay then lapses
    canceled --> [*]
    active --> [*]
```

### Access-control matrix

| trial_status | Dashboard | Public menu | Notes |
|---|---|---|---|
| `pending_start` | Activation screen only | No | Must pay ₹1 to begin |
| `trialing` | **Full** | **Yes** | Countdown banner; autopay state shown |
| `active` | Full | Yes | Paid |
| `expired` | Soft paywall | Soft "unavailable" | Data preserved; can pay to restore |
| `canceled` | Soft paywall | No | Win-back eligible |

---

## 3. End-to-end flow (simulated)

```mermaid
sequenceDiagram
    participant U as User
    participant P as Portal SPA
    participant API as Express API local
    participant DB as local_db.json
    participant SCH as In-process scheduler

    U->>P: Sign up
    P->>API: POST /api/auth/register
    API->>DB: Create user trial_status=pending_start
    API-->>P: 200 needsTrialStart=true
    P->>U: Show Start Trial screen Pay Rupee1 + autopay checkbox
    U->>P: Confirm Rupee1 choose autopay yes or no
    P->>API: POST /api/payments/trial/start autopay bool plan period
    API->>DB: Record Rupee1 mock payment not refunded
    API->>DB: trial_status=trialing trial_end=+14d autopay_enabled=choice consent_at
    API-->>P: success enter dashboard
    Note over SCH: Interval every N min local only
    SCH->>DB: Find trials near end -> write mock reminder emails
    SCH->>DB: Day 15 autopay ON -> mock charge -> active
    SCH->>DB: Day 15 autopay OFF -> expired
    U->>API: POST /api/payments/trial/cancel anytime
    API->>DB: trial_status=canceled autopay off
```

---

## 4. Data model (added to owner user doc)

| Field | Type | Purpose |
|---|---|---|
| `trial_status` | string | `pending_start` \| `trialing` \| `active` \| `expired` \| `canceled` |
| `trial_start_date` | ISO string | When ₹1 paid / trial began |
| `trial_end_date` | ISO string | trial_start + `TRIAL_LENGTH_DAYS` |
| `autopay_enabled` | boolean | User's explicit choice |
| `autopay_consent_at` | ISO string | Timestamp of consent (only set when opted in) |
| `selected_plan` / `selected_period` | string | Already exist — plan to charge on day 15 |
| `trial_activation_paid` | boolean | ₹1 received (not refunded) |
| `reminders_sent` | map | `{ d7, d11, d13, d14, expired, winback }` idempotency flags |
| `converted_at` | ISO string | When first real (simulated) plan charge succeeded |
| `mock_subscription_id` | string | Local fake id for the autopay "mandate" |

**Sync rule:** during trial set `subscription_status='trialing'` and `subscription_end_date=trial_end_date` so the **existing gate keeps working unchanged**. On conversion set `subscription_status='active'` and extend `subscription_end_date` by the billing period.

New mock collections in [`firebase-mock.js`](../firebase-mock.js:20): add `mock_emails` (and keep using `pending_orders`, `processed_webhooks`). Also add trial fields to the seeded demo owner as needed for testing.

---

## 5. Simulated Payment Layer

Introduce a mode flag: reuse `USE_LOCAL_MOCK_DB` (or add `MOCK_PAYMENTS=true`). When on, payment endpoints **do not touch Razorpay**.

### New endpoints (in [`routes/payment.js`](../routes/payment.js:1) or a new `routes/trial.js`)
- `POST /api/payments/trial/start`
  - Body: `{ autopay: boolean, plan, period }` (autopay must be an explicit boolean — required field, no default, to enforce conscious choice).
  - Writes a mock ₹1 payment record (status `paid`, **not refunded**) into `pending_orders`/a `payments` log.
  - Sets `trial_status='trialing'`, `trial_start_date=now`, `trial_end_date=now+14d`, `autopay_enabled`, `autopay_consent_at` (if true), `trial_activation_paid=true`, `subscription_status='trialing'`, `subscription_end_date=trial_end_date`, restaurant `active:1`.
  - Sends (simulated) trial-welcome email.
- `POST /api/payments/trial/cancel`
  - Sets `trial_status='canceled'`, `autopay_enabled=false`, restaurant `active:0` (menus offline), `subscription_status='inactive'`.
  - Sends (simulated) cancellation email.
- `POST /api/payments/trial/pay-now` (manual conversion, e.g., after expiry or to end trial early)
  - Simulates full plan charge → `active`, extend `subscription_end_date`, `converted_at=now`, send confirmation email.
- `POST /api/payments/autopay/toggle`
  - Lets a trialing/active user turn autopay on/off (records consent timestamp when turning on).

### Frontend replacement for Razorpay checkout
- A lightweight **mock payment modal** ("Simulated Payment — no real money") with:
  - Method toggle (Card / UPI — cosmetic only).
  - **Autopay opt-in checkbox** with clear copy: *"Enable autopay — automatically charge my plan when the trial ends. Optional."* Unchecked by default; the Start button records exactly what the user chose.
  - "Pay ₹1 & Start Trial" button → calls `/api/payments/trial/start`.
- Real Razorpay code paths remain but are guarded so they're only used when not in mock mode.

---

## 6. Subscription gate changes ([`utils/subscriptionGate.js`](../utils/subscriptionGate.js:1))

- Keep `isSubscriptionActive()` honoring `trialing` + valid end date (already does).
- Add `computeTrialInfo(user)` → `{ isTrial, trialDaysRemaining, autopayEnabled, willAutoCharge, chargeDate, planPrice }` for the API/UI.
- `computeSubscriptionStatus()` returns these so the portal banner renders with no extra call.
- `expired`/`canceled` → `needsPayment: true` (soft paywall).

---

## 7. Local Scheduler (no external cron)

A self-contained sweep with **two triggers**:

1. **In-process interval** — started only in the local block of [`server.js`](../server.js:499) (`require.main === module`). Runs every `CRON_INTERVAL_MINUTES` (e.g., 5 min) and calls `runTrialSweep()`.
2. **Manual endpoint** `POST /api/cron/trial-sweep` — protected (super_admin or `X-Cron-Secret`), so you can trigger it instantly while testing.

`runTrialSweep()` (new file `utils/trialSweep.js`), idempotent via `reminders_sent`:
1. Load owners with `trial_status in ['trialing']`.
2. Compute days remaining from `trial_end_date`.
3. Queue (simulated) emails at **day 7 / 11 / 13 / 14** (each guarded by its flag).
4. When `now >= trial_end_date`:
   - `autopay_enabled=true` → simulate plan charge → `active`, extend end date, `converted_at`, confirmation email.
   - `autopay_enabled=false` → `expired`, restaurant `active:0`, send "trial ended — pay to continue" email.
5. Sweep `pending_start` older than 24h → optional "finish activating" nudge.

### Testing helpers (local convenience)
- `TRIAL_LENGTH_DAYS` configurable (set small, e.g., for quick tests).
- Admin-only `POST /api/cron/simulate-advance` to shift a user's `trial_end_date` earlier (fast-forward time) so the full lifecycle can be demoed without waiting 14 days.

---

## 8. Simulated Email Layer

- New helper `utils/mailer.js` `sendEmail({ to, subject, html, meta })`:
  - **Mock mode:** `console.log` a summary **and** append the full email to a `mock_emails` collection in `local_db.json` (so reminders are visible/inspectable).
  - Real mode later: delegate to the existing Nodemailer transporter.
- Refactor existing sends in [`routes/auth.js`](../routes/auth.js:26) and [`routes/payment.js`](../routes/payment.js:314) to go through this helper (keeps one code path).

### Email set (Shopify-style cadence)
| Trigger | Email |
|---|---|
| Trial start (₹1 paid) | Welcome — 14-day trial live + autopay status |
| Day 7 | Halfway — make the most of DineWaves |
| Day 11 | 3 days left (+ charge date if autopay on) |
| Day 13/14 | Trial ends tomorrow (autopay on: "you'll be charged ₹X"; off: "pay to continue") |
| Conversion | Payment received (simulated invoice) |
| Expiry (autopay off) | Trial ended — menus paused, pay to restore |
| Cancellation | Trial canceled confirmation |

---

## 9. Signup / Auth changes ([`routes/auth.js`](../routes/auth.js:197))

- Register creates the user as `trial_status='pending_start'` (not the hard 403 paywall).
- Return `200 { needsTrialStart: true, user, restaurant }` so the portal shows the **Start Trial** screen instead of the payment paywall.
- `sendSessionAuthPayload` / `computeSubscriptionStatus` expose `trial_status` + trial info.

---

## 10. Portal UI ([`public/portal/app-v2.js`](../public/portal/app-v2.js:1), [`signup.html`](../public/portal/signup.html:1))

1. **Start Trial screen** — after register: explains "14 days free, ₹1 to activate (non-refundable), autopay optional", shows the mock payment modal.
2. **Countdown banner** (Shopify-style) — shown when `trialing`: "X days left." If autopay on: "You'll be charged ₹PRICE on DATE." If off: "Add payment before DATE to keep your menu live." Buttons: **Manage autopay**, **Cancel trial**, **Pay now**.
3. **State-aware screens** — `pending_start`, `expired`, `canceled` variants; extend `updateStatusUI()` ([line 213](../public/portal/app-v2.js:213)).
4. **Autopay toggle + Cancel trial** controls wired to the new endpoints.

---

## 11. Admin panel ([`routes/admin.js`](../routes/admin.js:120), [`app-v2.js`](../public/portal/app-v2.js:689))

- Restaurant list payload adds `trial_status`, `trial_end_date`, `autopay_enabled`, days-left.
- Admin table gets a **Trial** column/pill (e.g., "Trial • 6d • Autopay ON").
- Reuse/extend the existing notify action; add optional admin actions: extend trial, comp account, and the `simulate-advance` test tool.

---

## 12. Config / Env (local)

Add to `.env`:
- `USE_LOCAL_MOCK_DB=true` (already supported)
- `MOCK_PAYMENTS=true`
- `MOCK_EMAILS=true`
- `TRIAL_LENGTH_DAYS=14`
- `TRIAL_ACTIVATION_AMOUNT_PAISE=100` (₹1, not refunded)
- `TRIAL_REMINDER_DAYS=7,11,13,14`
- `CRON_INTERVAL_MINUTES=5`
- `CRON_SECRET=local-dev-secret` (for manual sweep endpoint)

No real Razorpay/SMTP/Firebase keys required to run this feature locally.

---

## 13. Edge cases

- **Autopay must be a conscious choice** — `/trial/start` requires an explicit `autopay` boolean; UI records exactly what was selected with a consent timestamp.
- **₹1 not refunded** — recorded as a real (mock) captured payment; no refund step.
- **Idempotency** — sweep + conversion writes guarded by `reminders_sent` / `converted_at` flags.
- **Back-compat** — seeded demo owner has no `trial_status`; treat missing as "not a trial" and fall back to `subscription_status` (demo stays active).
- **Data preserved** on expiry/cancel — only restaurant `active` flips; menus/items untouched.
- **Timezone** — store UTC ISO; compute days-left server-side.

---

## 14. Rollout / build order

1. Mock infra: add `mock_emails` collection + `utils/mailer.js`; add `MOCK_PAYMENTS` guard.
2. Data + gate: trial fields, `computeTrialInfo`, gate handling.
3. Auth: trial-aware register (`pending_start`).
4. Simulated payment endpoints: `trial/start`, `trial/cancel`, `trial/pay-now`, `autopay/toggle`.
5. Scheduler: `utils/trialSweep.js` + in-process interval + manual endpoint + `simulate-advance`.
6. Emails: lifecycle templates through the mailer.
7. Portal UI: Start Trial screen, mock modal, countdown banner, autopay/cancel controls, state screens.
8. Admin: trial column + test tools.
9. QA using the matrix below.

---

## 15. QA test matrix (all local)

| Scenario | Expected |
|---|---|
| Sign up → don't pay ₹1 | Stuck on Start Trial screen; no dashboard |
| Pay ₹1, autopay OFF | `trialing`, 14d access, menus live, welcome email in `mock_emails`, ₹1 recorded (not refunded) |
| Pay ₹1, autopay ON | Same + `autopay_enabled=true`, `autopay_consent_at` set |
| Run sweep near day 7/11/13/14 | Correct reminder emails written once each |
| Reach end, autopay ON | `active`, end date extended, confirmation email, banner clears |
| Reach end, autopay OFF | `expired`, menus offline, "pay to continue" email |
| Pay now after expiry | Back to `active` |
| Cancel during trial | `canceled`, autopay off, no charge, cancel email |
| Toggle autopay on/off | Consent timestamp set/cleared; sweep respects new choice |
| simulate-advance tool | Fast-forwards a trial to demo full lifecycle |
| Demo owner (no trial fields) | Unaffected, stays active |
| Manual sweep run twice | No duplicate emails / no double convert |

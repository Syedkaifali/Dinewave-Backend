/**
 * Central configuration for the 14-day free trial feature.
 *
 * All values are env-driven with local-friendly defaults so the feature runs
 * out-of-the-box in mock mode with zero external services.
 */

const useMockDB = process.env.USE_LOCAL_MOCK_DB === 'true';

function intEnv(name, fallback) {
  const raw = process.env[name];
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Payments are simulated only when EXPLICITLY requested via MOCK_PAYMENTS=true.
 *
 * NOTE: this must stay env-driven. It was previously hardcoded to `false`
 * with the comment "disabled per user request", which silently overrode
 * `MOCK_PAYMENTS=true` in .env — so local runs tried to reach the real
 * Razorpay API and the ₹1 activation button failed with an opaque
 * ORDER_CREATION_FAILED. Set MOCK_PAYMENTS=true in .env for local testing.
 *
 * It deliberately does NOT auto-enable just because USE_LOCAL_MOCK_DB is on,
 * so a mock datastore can still be pointed at a real Razorpay test key.
 */
const MOCK_PAYMENTS = process.env.MOCK_PAYMENTS === 'true';

// Trial length in days (kept small-configurable for fast local testing).
const TRIAL_LENGTH_DAYS = intEnv('TRIAL_LENGTH_DAYS', 14);

// One-time activation charge in paise. ₹1 = 100 paise. NOT refunded.
const TRIAL_ACTIVATION_AMOUNT_PAISE = intEnv('TRIAL_ACTIVATION_AMOUNT_PAISE', 100);

// Reminder day offsets (days elapsed since trial start) that trigger emails.
const TRIAL_REMINDER_DAYS = String(process.env.TRIAL_REMINDER_DAYS || '7,11,13,14')
  .split(',')
  .map((s) => parseInt(s.trim(), 10))
  .filter((n) => Number.isFinite(n));

// How often the in-process local scheduler runs a sweep.
const CRON_INTERVAL_MINUTES = intEnv('CRON_INTERVAL_MINUTES', 5);

// Shared secret to authorize the manual sweep endpoint (local/dev convenience).
const CRON_SECRET = process.env.CRON_SECRET || 'local-dev-secret';

// Trial lifecycle states.
const TRIAL_STATUS = Object.freeze({
  PENDING_START: 'pending_start',
  TRIALING: 'trialing',
  ACTIVE: 'active',
  EXPIRED: 'expired',
  CANCELED: 'canceled'
});

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Compute a trial end date given a start date. */
function computeTrialEnd(startDate = new Date()) {
  const end = new Date(startDate.getTime());
  end.setDate(end.getDate() + TRIAL_LENGTH_DAYS);
  return end;
}

// Fail loudly if someone ships a production build with a default CRON secret.
if (!useMockDB && process.env.NODE_ENV === 'production' && !process.env.CRON_SECRET) {
  console.warn('[TRIAL] CRON_SECRET is not set — the manual sweep endpoint is using a well-known default. Set CRON_SECRET.');
}

module.exports = {
  MOCK_PAYMENTS,
  TRIAL_LENGTH_DAYS,
  TRIAL_ACTIVATION_AMOUNT_PAISE,
  TRIAL_REMINDER_DAYS,
  CRON_INTERVAL_MINUTES,
  CRON_SECRET,
  TRIAL_STATUS,
  MS_PER_DAY,
  computeTrialEnd
};

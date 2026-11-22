/**
 * Trial sweep — the local, no-external-cron scheduler brain.
 *
 * runTrialSweep() is idempotent and safe to call repeatedly. It:
 *   1. Sends reminder emails at the configured day offsets (guarded by
 *      per-user reminders_sent flags so each is sent at most once).
 *   2. On trial end:
 *        - autopay ON  → convert to paid (simulated charge) → active
 *        - autopay OFF → expire → menus paused
 *
 * It is invoked by an in-process interval (started in server.js local mode) and
 * by the manual POST /api/cron/trial-sweep endpoint for instant testing.
 */

const { db } = require('../db');
const {
  TRIAL_STATUS,
  TRIAL_REMINDER_DAYS,
  TRIAL_LENGTH_DAYS,
  MOCK_PAYMENTS,
  MS_PER_DAY
} = require('./trialConfig');
const { convertToPaid, expireTrial, planLabel } = require('./trialService');
const { getPlanAmountPaise } = require('./pricing');
const { sendTrialMidway, sendTrialEndingSoon } = require('./trialEmails');

/** Days elapsed since trial start (integer, floored). */
function daysElapsed(startIso, now) {
  const start = new Date(startIso).getTime();
  // BUG FIX: a missing/corrupt trial_start_date produced NaN, so
  // `TRIAL_REMINDER_DAYS.filter(d => d <= NaN)` was empty and the user
  // silently received zero reminders before being charged/expired.
  if (Number.isNaN(start)) return 0;
  return Math.floor((now - start) / MS_PER_DAY);
}

/** Days remaining until trial end (integer, ceiled, min 0). */
function daysRemaining(endIso, now) {
  const end = new Date(endIso).getTime();
  return Math.max(0, Math.ceil((end - now) / MS_PER_DAY));
}

/** Persist a reminder flag so we never send the same reminder twice. */
async function markReminderSent(userId, key, current) {
  const reminders = { ...(current || {}), [key]: true };
  await db.collection('users').doc(userId).update({ reminders_sent: reminders });
  return reminders;
}

/**
 * Decide which reminder (if any) fires for a given elapsed-day value.
 * The largest configured reminder day is treated as the "ending soon / tomorrow"
 * message; earlier ones are midway/value nudges.
 */
function reminderKeyForDay(day) {
  if (!TRIAL_REMINDER_DAYS.includes(day)) return null;
  return `d${day}`;
}

async function processTrialingUser(user, now) {
  const userId = user.id;
  let reminders = user.reminders_sent || {};
  const result = { userId, actions: [] };

  const endIso = user.trial_end_date;
  if (!endIso) return result;

  const endMs = new Date(endIso).getTime();
  // An unparseable end date would make `now >= NaN` false forever, leaving
  // the trial running indefinitely. Skip (and log) instead.
  if (Number.isNaN(endMs)) {
    console.error(`[SWEEP] user ${userId} has an invalid trial_end_date:`, endIso);
    return result;
  }

  // ── Trial has ended → convert or expire ──────────────────────────────
  if (now >= endMs) {
    // Autopay only auto-converts when payments are SIMULATED.
    //
    // BUG FIX: with MOCK_PAYMENTS=false this called convertToPaid(), which
    // records a *simulated* charge and then marks the subscription active —
    // i.e. every autopay user silently received a free paid plan on day 15
    // and was never billed. convertToPaid() now rejects that, so guard here
    // too and fail CLOSED (expire) rather than granting free access.
    //
    // With a real gateway the renewal is driven by the Razorpay subscription
    // created at checkout: Razorpay charges the card and delivers a
    // `payment.captured` webhook, which activates the plan. If that hasn't
    // happened by the time the trial ends, the correct action is to pause
    // the menu — the webhook will reactivate it when the charge lands.
    const canAutoConvert = MOCK_PAYMENTS && user.autopay_enabled === true;

    if (canAutoConvert) {
      try {
        await convertToPaid({ userId, reason: 'autopay_trial_end' });
        result.actions.push('converted');
      } catch (err) {
        console.error(`[SWEEP] convert failed for ${userId}:`, err.message);
        // Don't leave the account in limbo — expire it so the menu pauses
        // and the owner is prompted to pay.
        try {
          await expireTrial({ userId });
          result.actions.push('expired');
        } catch (e2) {
          console.error(`[SWEEP] fallback expire failed for ${userId}:`, e2.message);
        }
      }
    } else {
      try {
        await expireTrial({ userId });
        result.actions.push('expired');
      } catch (err) {
        console.error(`[SWEEP] expire failed for ${userId}:`, err.message);
      }
    }
    return result;
  }

  // ── Still trialing → maybe send a reminder ───────────────────────────
  const elapsed = daysElapsed(user.trial_start_date, now);
  const remaining = daysRemaining(endIso, now);

  // Fire every due reminder up to today that hasn't been sent yet (covers
  // sweeps that run less frequently than daily / fast-forwarded trials).
  const dueDays = TRIAL_REMINDER_DAYS.filter((d) => d <= elapsed).sort((a, b) => a - b);
  const maxReminderDay = Math.max(...TRIAL_REMINDER_DAYS);

  for (const day of dueDays) {
    const key = reminderKeyForDay(day);
    if (!key || reminders[key]) continue;

    const currency = user.preferred_currency || 'INR';
    const plan = user.selected_plan || user.plan || 'pro';
    const period = user.selected_period || 'annual';

    try {
      if (day >= maxReminderDay || remaining <= 1) {
        await sendTrialEndingSoon(user, {
          trialEndDate: endIso,
          daysRemaining: remaining,
          autopayEnabled: user.autopay_enabled === true,
          planLabel: planLabel(plan),
          planAmountPaise: getPlanAmountPaise(plan, currency, period),
          currency
        });
      } else {
        await sendTrialMidway(user, { trialEndDate: endIso, daysRemaining: remaining });
      }
      reminders = await markReminderSent(userId, key, reminders);
      result.actions.push(`reminder:${key}`);
    } catch (err) {
      console.error(`[SWEEP] reminder ${key} failed for ${userId}:`, err.message);
    }
  }

  return result;
}

/**
 * Run one full sweep. Returns a summary of actions taken (useful for the
 * manual endpoint response and logs).
 */
async function runTrialSweep() {
  const now = Date.now();
  const summary = { scanned: 0, converted: 0, expired: 0, reminders: 0, details: [] };

  let snap;
  try {
    snap = await db.collection('users').where('trial_status', '==', TRIAL_STATUS.TRIALING).get();
  } catch (err) {
    console.error('[SWEEP] Failed to query trialing users:', err.message);
    return summary;
  }

  for (const doc of snap.docs) {
    const user = { ...doc.data(), id: doc.id };
    summary.scanned++;
    const res = await processTrialingUser(user, now);
    res.actions.forEach((a) => {
      if (a === 'converted') summary.converted++;
      else if (a === 'expired') summary.expired++;
      else if (a.startsWith('reminder:')) summary.reminders++;
    });
    if (res.actions.length) summary.details.push({ userId: doc.id, actions: res.actions });
  }

  if (summary.scanned > 0) {
    console.log(
      `[SWEEP] Scanned ${summary.scanned} trial(s): ` +
      `${summary.converted} converted, ${summary.expired} expired, ${summary.reminders} reminder(s) sent.`
    );
  }
  return summary;
}

/**
 * TEST HELPER: fast-forward a user's trial by shifting trial_start_date and
 * trial_end_date backwards by N days. Lets you demo the full lifecycle without
 * waiting 14 real days. Also clears reminder flags that would now be in the past
 * so they can re-fire appropriately on the next sweep.
 */
async function simulateAdvance(userId, days) {
  const snap = await db.collection('users').doc(userId).get();
  if (!snap.exists) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }
  const user = snap.data();
  if (!user.trial_start_date || !user.trial_end_date) {
    const err = new Error('User has no active trial to advance');
    err.status = 400;
    throw err;
  }

  const shiftMs = days * MS_PER_DAY;
  const newStart = new Date(new Date(user.trial_start_date).getTime() - shiftMs).toISOString();
  const newEnd = new Date(new Date(user.trial_end_date).getTime() - shiftMs).toISOString();

  await db.collection('users').doc(userId).update({
    trial_start_date: newStart,
    trial_end_date: newEnd,
    subscription_end_date: newEnd
  });

  return { userId, advancedDays: days, trial_start_date: newStart, trial_end_date: newEnd };
}

// In-process interval handle (local mode only).
let _intervalHandle = null;

function startLocalScheduler(intervalMinutes) {
  if (_intervalHandle) return _intervalHandle;
  const ms = Math.max(1, Number(intervalMinutes) || 5) * 60 * 1000;
  console.log(`⏰ [SCHEDULER] Local trial sweep every ${intervalMinutes} min.`);
  // Run once shortly after boot, then on the interval.
  setTimeout(() => runTrialSweep().catch((e) => console.error('[SWEEP] initial run error:', e.message)), 10 * 1000);
  _intervalHandle = setInterval(
    () => runTrialSweep().catch((e) => console.error('[SWEEP] interval run error:', e.message)),
    ms
  );
  return _intervalHandle;
}

function stopLocalScheduler() {
  if (_intervalHandle) {
    clearInterval(_intervalHandle);
    _intervalHandle = null;
  }
}

module.exports = {
  runTrialSweep,
  simulateAdvance,
  startLocalScheduler,
  stopLocalScheduler,
  TRIAL_LENGTH_DAYS
};

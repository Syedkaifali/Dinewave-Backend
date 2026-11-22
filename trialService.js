/**
 * Core business logic for the 14-day free trial (LOCAL / SIMULATED).
 *
 * This module is the single source of truth for trial state transitions and is
 * shared by the HTTP routes (routes/trial.js) and the scheduler (utils/trialSweep.js).
 *
 * No real payment gateway is used — the ₹1 activation and the day-15 plan charge
 * are recorded as mock "payments" documents in the local DB. Emails are simulated
 * via utils/mailer.js.
 */

const { v4: uuidv4 } = require('uuid');
const { db, admin, logActivity } = require('../db');
const {
  TRIAL_STATUS,
  TRIAL_ACTIVATION_AMOUNT_PAISE,
  computeTrialEnd
} = require('./trialConfig');
const { getPlanAmountPaise, periodMonths, normPeriod } = require('./pricing');
const {
  sendTrialWelcome,
  sendTrialConverted,
  sendTrialExpired,
  sendTrialCanceled
} = require('./trialEmails');

function planLabel(planId) {
  const p = String(planId || 'pro');
  return p.charAt(0).toUpperCase() + p.slice(1);
}

/** Record a simulated payment in the local `payments` collection (never refunded). */
async function recordMockPayment({ userId, kind, amountPaise, currency, planId, meta = {} }) {
  const id = 'mockpay_' + uuidv4();
  const record = {
    id,
    user_id: userId,
    kind, // 'trial_activation' | 'plan_charge'
    amount_paise: amountPaise,
    currency: currency || 'INR',
    plan: planId || null,
    status: 'paid',
    refunded: false, // The ₹1 activation is explicitly NOT refunded.
    simulated: true,
    created_at: new Date().toISOString(),
    ...meta
  };
  try {
    await db.collection('payments').doc(id).set(record);
  } catch (err) {
    console.error('[TRIAL] Failed to record mock payment:', err.message);
  }
  return record;
}

async function getOwner(userId) {
  const snap = await db.collection('users').doc(userId).get();
  if (!snap.exists) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }
  return { ...snap.data(), id: snap.id };
}

/**
 * Start the trial after the ₹1 (simulated) activation.
 * autopay MUST be an explicit boolean — the caller enforces conscious consent.
 */
async function startTrial({ userId, autopay, plan, period, currency, ip } = {}) {
  const user = await getOwner(userId);

  if (user.role !== 'owner') {
    const err = new Error('Only restaurant owners can start a trial');
    err.status = 403;
    throw err;
  }

  // Idempotency: if already trialing/active, don't restart.
  if (user.trial_status === TRIAL_STATUS.TRIALING || user.subscription_status === 'active') {
    return { alreadyActive: true, trial_status: user.trial_status, user };
  }

  const selectedPlan = plan || user.selected_plan || 'pro';
  const selectedPeriod = normPeriod(period || user.selected_period || 'annual');
  const cur = currency || user.preferred_currency || 'INR';

  const now = new Date();
  const trialEnd = computeTrialEnd(now);

  // Record the non-refundable ₹1 activation payment (simulated).
  // await recordMockPayment({
    userId,
    // kind: 'trial_activation',
    // amountPaise: TRIAL_ACTIVATION_AMOUNT_PAISE,
    // currency: cur,
    // planId: selectedPlan,
    // meta: { note: 'Trial activation — non-refundable' }
  // });

  const updates = {
    trial_status: TRIAL_STATUS.TRIALING,
    trial_start_date: now.toISOString(),
    trial_end_date: trialEnd.toISOString(),
    trial_activation_paid: true,
    autopay_enabled: autopay === true,
    autopay_consent_at: autopay === true ? now.toISOString() : null,
    selected_plan: selectedPlan,
    selected_period: selectedPeriod,
    preferred_currency: cur,
    // Keep the existing gate working: it honors 'trialing' + subscription_end_date.
    subscription_status: 'trialing',
    subscription_end_date: trialEnd.toISOString(),
    mock_subscription_id: autopay === true ? 'mocksub_' + uuidv4() : null,
    reminders_sent: {}
  };

  await db.collection('users').doc(userId).update(updates);

  // Bring the restaurant online during the trial.
  if (user.restaurant_id) {
    try {
      await db.collection('restaurants').doc(user.restaurant_id).update({ active: 1 });
    } catch (err) {
      console.error('[TRIAL] Failed to activate restaurant:', err.message);
    }
  }

  const merged = { ...user, ...updates };

  await logActivity({
    userId,
    restaurantId: user.restaurant_id,
    action: 'trial_started',
    details: `Trial started (autopay ${autopay === true ? 'ON' : 'OFF'}, plan ${selectedPlan})`,
    ipAddress: ip
  });

  // Fire-and-forget welcome email.
  let restaurantName = null;
  if (user.restaurant_id) {
    try {
      const rDoc = await db.collection('restaurants').doc(user.restaurant_id).get();
      if (rDoc.exists) restaurantName = rDoc.data().name;
    } catch (_) {}
  }
  sendTrialWelcome(merged, {
    restaurantName,
    trialEndDate: trialEnd.toISOString(),
    autopayEnabled: autopay === true,
    planLabel: planLabel(selectedPlan),
    currency: cur
  }).catch((e) => console.error('[TRIAL] welcome email failed:', e.message));

  return { alreadyActive: false, trial_status: TRIAL_STATUS.TRIALING, user: merged };
}

/**
 * Convert to a paid plan (simulated full charge). Used by:
 *  - day-15 auto-charge (autopay ON) from the scheduler, and
 *  - manual "pay now" from the portal.
 */
async function convertToPaid({ userId, reason = 'manual', ip } = {}) {
  const user = await getOwner(userId);

  const plan = user.selected_plan || user.plan || 'pro';
  const period = normPeriod(user.selected_period || 'annual');
  const currency = user.preferred_currency || 'INR';
  const amountPaise = getPlanAmountPaise(plan, currency, period) || 0;

  // Compute new subscription end from now (or extend existing future end).
  const now = new Date();
  let base = now;
  if (user.subscription_end_date && new Date(user.subscription_end_date) > now && user.subscription_status === 'active') {
    base = new Date(user.subscription_end_date);
  }
  const newEnd = new Date(base.getTime());
  newEnd.setMonth(newEnd.getMonth() + periodMonths(period));

  await recordMockPayment({
    userId,
    kind: 'plan_charge',
    amountPaise,
    currency,
    planId: plan,
    meta: { note: `Plan charge (${reason})` }
  });

  const updates = {
    trial_status: TRIAL_STATUS.ACTIVE,
    subscription_status: 'active',
    plan,
    billing_period: period,
    subscription_end_date: newEnd.toISOString(),
    converted_at: now.toISOString()
  };
  await db.collection('users').doc(userId).update(updates);

  if (user.restaurant_id) {
    try {
      await db.collection('restaurants').doc(user.restaurant_id).update({ active: 1 });
    } catch (_) {}
  }

  await logActivity({
    userId,
    restaurantId: user.restaurant_id,
    action: 'trial_converted',
    details: `Converted to paid ${plan} (${reason})`,
    ipAddress: ip
  });

  const merged = { ...user, ...updates };
  sendTrialConverted(merged, {
    planLabel: planLabel(plan),
    amountPaise,
    currency,
    subscriptionEndDate: newEnd.toISOString()
  }).catch((e) => console.error('[TRIAL] converted email failed:', e.message));

  return { user: merged, amountPaise, subscription_end_date: newEnd.toISOString() };
}

/** Expire a trial (autopay OFF and trial period elapsed). */
async function expireTrial({ userId } = {}) {
  const user = await getOwner(userId);

  const updates = {
    trial_status: TRIAL_STATUS.EXPIRED,
    subscription_status: 'inactive'
  };
  await db.collection('users').doc(userId).update(updates);

  if (user.restaurant_id) {
    try {
      await db.collection('restaurants').doc(user.restaurant_id).update({ active: 0 });
    } catch (_) {}
  }

  await logActivity({
    userId,
    restaurantId: user.restaurant_id,
    action: 'trial_expired',
    details: 'Trial expired (autopay off, not converted)'
  });

  let restaurantName = null;
  if (user.restaurant_id) {
    try {
      const rDoc = await db.collection('restaurants').doc(user.restaurant_id).get();
      if (rDoc.exists) restaurantName = rDoc.data().name;
    } catch (_) {}
  }
  sendTrialExpired({ ...user, ...updates }, { restaurantName })
    .catch((e) => console.error('[TRIAL] expired email failed:', e.message));

  return { user: { ...user, ...updates } };
}

/** Cancel trial/subscription at the user's request. */
async function cancelTrial({ userId, ip } = {}) {
  const user = await getOwner(userId);

  const updates = {
    trial_status: TRIAL_STATUS.CANCELED,
    autopay_enabled: false,
    autopay_consent_at: null,
    mock_subscription_id: null,
    subscription_status: 'inactive'
  };
  await db.collection('users').doc(userId).update(updates);

  if (user.restaurant_id) {
    try {
      await db.collection('restaurants').doc(user.restaurant_id).update({ active: 0 });
    } catch (_) {}
  }

  await logActivity({
    userId,
    restaurantId: user.restaurant_id,
    action: 'trial_canceled',
    details: 'User canceled trial/subscription',
    ipAddress: ip
  });

  let restaurantName = null;
  if (user.restaurant_id) {
    try {
      const rDoc = await db.collection('restaurants').doc(user.restaurant_id).get();
      if (rDoc.exists) restaurantName = rDoc.data().name;
    } catch (_) {}
  }
  sendTrialCanceled({ ...user, ...updates }, { restaurantName })
    .catch((e) => console.error('[TRIAL] canceled email failed:', e.message));

  return { user: { ...user, ...updates } };
}

/** Turn autopay on/off during a trial or active subscription (records consent). */
async function setAutopay({ userId, enabled, ip } = {}) {
  const user = await getOwner(userId);
  const now = new Date();
  const updates = {
    autopay_enabled: enabled === true,
    autopay_consent_at: enabled === true ? now.toISOString() : null,
    mock_subscription_id: enabled === true
      ? (user.mock_subscription_id || 'mocksub_' + uuidv4())
      : null
  };
  await db.collection('users').doc(userId).update(updates);

  await logActivity({
    userId,
    restaurantId: user.restaurant_id,
    action: 'autopay_toggled',
    details: `Autopay turned ${enabled === true ? 'ON' : 'OFF'}`,
    ipAddress: ip
  });

  return { user: { ...user, ...updates } };
}

module.exports = {
  planLabel,
  startTrial,
  convertToPaid,
  expireTrial,
  cancelTrial,
  setAutopay,
  recordMockPayment
};

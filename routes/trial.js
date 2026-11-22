/**
 * Trial + simulated payment endpoints (LOCAL / MOCK).
 *
 *   POST /api/payments/trial/start      → pay ₹1 (simulated, non-refundable) + start 14-day trial
 *   POST /api/payments/trial/cancel     → cancel trial/subscription (autopay off)
 *   POST /api/payments/trial/pay-now    → convert to paid immediately (simulated charge)
 *   POST /api/payments/autopay/toggle   → turn autopay on/off (records consent)
 *   GET  /api/payments/trial/status     → current trial info for the logged-in owner
 *
 * All endpoints require an authenticated session. Autopay is OPTIONAL and must be
 * an explicit boolean chosen by the user — never defaulted on.
 */

const express = require('express');
const router = express.Router();
const { db } = require('../db');
const {
  startTrial,
  cancelTrial,
  convertToPaid,
  setAutopay,
  planLabel
} = require('../utils/trialService');
const { computeTrialInfo } = require('../utils/subscriptionGate');
const {
  TRIAL_ACTIVATION_AMOUNT_PAISE,
  TRIAL_LENGTH_DAYS,
  MOCK_PAYMENTS
} = require('../utils/trialConfig');
const { getPlanAmountPaise, normPeriod } = require('../utils/pricing');

const VALID_PLANS = new Set(['standard', 'pro', 'premium']);

/** Clamp an arbitrary plan id down to one the pricing table actually has. */
function safePlan(planId) {
  const p = String(planId || '').trim().toLowerCase();
  return VALID_PLANS.has(p) ? p : 'pro';
}

/** Load the authenticated owner user, or send an error response. */
async function requireOwner(req, res) {
  if (!req.session || !req.session.userId) {
    res.status(401).json({ error: 'Not authenticated' });
    return null;
  }
  const snap = await db.collection('users').doc(req.session.userId).get();
  if (!snap.exists || !snap.data().active) {
    res.status(403).json({ error: 'Account is inactive' });
    return null;
  }
  const user = { ...snap.data(), id: snap.id };
  if (user.role !== 'owner') {
    res.status(403).json({ error: 'Only restaurant owners can manage a trial' });
    return null;
  }
  return user;
}

/** Re-evaluate the subscription gate on the next request after a state change. */
function invalidateGateSession(req) {
  if (!req.session) return Promise.resolve();
  req.session.subscriptionChecked = false;
  req.session.subscriptionBlocked = false;
  req.session.subscriptionNeedsPayment = false;
  req.session.subscriptionActive = true;
  return new Promise((resolve) => req.session.save(() => resolve()));
}

// ── POST /trial/start ──────────────────────────────────────────────────────
router.post('/trial/start', async (req, res) => {
  return res.status(400).json({
    error: 'Free trial is no longer offered. Please choose a plan to continue.',
    code: 'TRIAL_DISABLED'
  });
});

// ── POST /trial/cancel ─────────────────────────────────────────────────────
router.post('/trial/cancel', async (req, res) => {
  try {
    const user = await requireOwner(req, res);
    if (!user) return;

    const result = await cancelTrial({ userId: user.id, ip: req.ip });
    return res.json({
      success: true,
      trial_status: result.user.trial_status,
      trial_info: computeTrialInfo(result.user)
    });
  } catch (err) {
    console.error('Trial cancel error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Unable to cancel trial.' });
  }
});

// ── POST /trial/pay-now (manual conversion) ────────────────────────────────
router.post('/trial/pay-now', async (req, res) => {
  try {
    const user = await requireOwner(req, res);
    if (!user) return;

    // Same guard as /trial/start — convertToPaid() grants a paid subscription
    // off a simulated charge, so it must never be reachable when real money
    // is supposed to change hands. convertToPaid() enforces this too; the
    // check here returns a clean, actionable error instead of a 500.
    if (!MOCK_PAYMENTS) {
      return res.status(402).json({
        error: 'Please complete checkout to activate your plan.',
        code: 'PAYMENT_REQUIRED'
      });
    }

    const result = await convertToPaid({ userId: user.id, reason: 'manual', ip: req.ip });
    await invalidateGateSession(req);

    return res.json({
      success: true,
      subscription_status: 'active',
      amount_paise: result.amountPaise,
      subscription_end_date: result.subscription_end_date,
      simulated: MOCK_PAYMENTS,
      trial_info: computeTrialInfo(result.user)
    });
  } catch (err) {
    console.error('Trial pay-now error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Unable to complete payment.' });
  }
});

// ── POST /autopay/toggle ───────────────────────────────────────────────────
router.post('/autopay/toggle', async (req, res) => {
  try {
    const user = await requireOwner(req, res);
    if (!user) return;

    const { enabled } = req.body || {};
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: 'Provide "enabled" as true or false.' });
    }

    const result = await setAutopay({ userId: user.id, enabled, ip: req.ip });
    return res.json({
      success: true,
      autopay_enabled: result.user.autopay_enabled === true,
      trial_info: computeTrialInfo(result.user)
    });
  } catch (err) {
    console.error('Autopay toggle error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Unable to update autopay.' });
  }
});

// ── GET /trial/status ──────────────────────────────────────────────────────
router.get('/trial/status', async (req, res) => {
  try {
    const user = await requireOwner(req, res);
    if (!user) return;

    // BUG FIX: these three were returned raw. Legacy accounts commonly hold
    // a plan like `basic`/`enterprise`, a period like `yearly`, or a currency
    // the pricing table has no row for. The portal echoed those straight into
    // its price lookups and rendered "₹undefined/mo" (or threw, blanking the
    // activation screen). Normalize here so the client always gets a usable
    // triple, and so plan_amount_paise is never null.
    const plan = safePlan(user.selected_plan || user.plan);
    const period = normPeriod(user.selected_period || 'annual');
    const currency = String(user.preferred_currency || 'INR').toUpperCase();

    return res.json({
      trial_info: computeTrialInfo(user),
      activation_amount_paise: TRIAL_ACTIVATION_AMOUNT_PAISE,
      trial_length_days: TRIAL_LENGTH_DAYS,
      plan,
      plan_label: planLabel(plan),
      period,
      currency,
      plan_amount_paise: getPlanAmountPaise(plan, currency, period),
      simulated: MOCK_PAYMENTS
    });
  } catch (err) {
    console.error('Trial status error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Unable to load trial status.' });
  }
});

module.exports = router;

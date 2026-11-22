/**
 * Local scheduler control endpoints (no external cron needed).
 *
 *   POST /api/cron/trial-sweep       → run the trial sweep now (reminders + convert/expire)
 *   POST /api/cron/simulate-advance  → fast-forward a user's trial by N days (test tool)
 *
 * Auth: either a logged-in super_admin OR a matching X-Cron-Secret header.
 * This lets you trigger sweeps from a terminal (curl) or from the admin UI.
 */

const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { db } = require('../db');
const { CRON_SECRET } = require('../utils/trialConfig');
const { runTrialSweep, simulateAdvance } = require('../utils/trialSweep');

const useMockDB = process.env.USE_LOCAL_MOCK_DB === 'true';
/** True only for a genuinely local/dev run. */
const IS_LOCAL = useMockDB || process.env.NODE_ENV !== 'production';

/** Timing-safe string compare so the secret can't be recovered byte-by-byte. */
function secretMatches(provided) {
  if (typeof provided !== 'string' || !provided) return false;
  // SECURITY: never accept the built-in placeholder outside local dev —
  // `CRON_SECRET` falls back to the literal 'local-dev-secret', which is in
  // the repo. Without this check anyone could trigger the billing sweep (and,
  // below, shift trial end dates) on production by sending that value.
  if (provided === 'local-dev-secret' && !IS_LOCAL) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(String(CRON_SECRET || ''));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Allow super_admin session OR a valid cron secret header. */
async function authorize(req, res, next) {
  // SECURITY: `req.query.secret` was accepted as an alternative to the
  // header. Query strings are written to access logs, browser history,
  // Referer headers and CDN logs — a shared billing secret must never travel
  // there. Header only.
  if (secretMatches(req.get('X-Cron-Secret'))) return next();

  if (req.session && req.session.userId) {
    try {
      const snap = await db.collection('users').doc(req.session.userId).get();
      if (snap.exists && snap.data().active && snap.data().role === 'super_admin') return next();
    } catch (_) {}
  }
  return res.status(403).json({ error: 'Forbidden' });
}

// ── POST /trial-sweep ──────────────────────────────────────────────────────
router.post('/trial-sweep', authorize, async (req, res) => {
  try {
    const summary = await runTrialSweep();
    res.json({ success: true, summary });
  } catch (err) {
    console.error('Manual trial sweep error:', err);
    res.status(500).json({ error: 'Sweep failed.' });
  }
});

// ── POST /simulate-advance ─────────────────────────────────────────────────
// Body: { userId, days }  — shifts the trial window earlier by `days` days.
//
// SECURITY: this is a TEST TOOL that rewrites billing dates. Shipping it
// live let anyone holding the (repo-default) cron secret instantly expire a
// customer's trial — or, with a negative value, extend a paid subscription
// indefinitely for free. It is now hard-disabled outside local/dev.
router.post('/simulate-advance', authorize, async (req, res) => {
  if (!IS_LOCAL) {
    return res.status(404).json({ error: 'Not Found' });
  }
  try {
    const { userId, days } = req.body || {};
    if (!userId || !Number.isFinite(Number(days))) {
      return res.status(400).json({ error: 'Provide userId and a numeric days value.' });
    }
    const result = await simulateAdvance(userId, Number(days));
    // Immediately run a sweep so the effect (reminders/convert/expire) is visible.
    const summary = await runTrialSweep();
    res.json({ success: true, advanced: result, summary });
  } catch (err) {
    console.error('Simulate advance error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Simulate advance failed.' });
  }
});

module.exports = router;

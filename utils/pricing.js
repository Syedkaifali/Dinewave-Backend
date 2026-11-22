/**
 * Shared plan pricing with Database Support.
 */

const { db } = require('../db');

let REGIONAL_PRICING = {
  INR: {
    monthly: [750, 1000, 1500],
    quarterly: [2025, 2700, 4050],
    halfyearly: [3825, 5100, 7650],
    annual: [7200, 9600, 14400]
  },
  USD: {
    monthly: [10, 15, 23],
    quarterly: [27, 41, 62],
    halfyearly: [51, 77, 117],
    annual: [96, 144, 221]
  }
};

const PLAN_INDEX = { standard: 0, pro: 1, premium: 2 };

function normPeriod(billingPeriod) {
  const p = String(billingPeriod || 'annual').toLowerCase();
  return p === 'yearly' ? 'annual' : p;
}

// Defensive copy of the built-ins so a bad/partial DB document can never
// leave us with an empty price table.
const DEFAULT_PRICING = JSON.parse(JSON.stringify(REGIONAL_PRICING));

// Fetch pricing from DB on startup, update memory
async function loadPricingFromDB() {
  try {
    const doc = await db.collection('config').doc('pricing').get();
    if (doc.exists) {
      const data = doc.data();
      // BUG FIX: a bare assignment let an empty or partially-written
      // `config/pricing` document wipe the in-memory table. Every subsequent
      // getPlan() then returned null → "Invalid plan selected" (HTTP 400) on
      // the activation button, for every user, with no obvious cause.
      // Merge over the defaults instead so missing currencies still resolve.
      if (data && typeof data === 'object' && Object.keys(data).length > 0) {
        REGIONAL_PRICING = Object.assign({}, DEFAULT_PRICING, data);
        console.log('Loaded dynamic pricing from DB');
      } else {
        console.warn('config/pricing exists but is empty — keeping built-in pricing');
      }
    } else {
      await db.collection('config').doc('pricing').set(REGIONAL_PRICING);
      console.log('Seeded default pricing to DB');
    }
  } catch (err) {
    console.error('Failed to load pricing from DB, using defaults', err);
  }
}

function getPlan(planId, currency = 'INR', billingPeriod = 'annual') {
  const idx = PLAN_INDEX[String(planId || '').toLowerCase()];
  if (idx === undefined) return null;

  const cur = String(currency || 'INR').toUpperCase();
  // Resolve the currency row, but keep the ORIGINAL currency code in the
  // response only when we actually have prices for it. Previously an unknown
  // currency silently fell back to the USD price *table* while still being
  // reported as (say) "AED" — so Razorpay was asked to charge 96 AED for a
  // plan priced at 96 USD. Fall back to the code we really used.
  let resolvedCurrency = cur;
  let currPricing = REGIONAL_PRICING[cur];
  if (!currPricing) {
    resolvedCurrency = REGIONAL_PRICING.INR ? 'INR' : 'USD';
    currPricing = REGIONAL_PRICING[resolvedCurrency] || DEFAULT_PRICING.INR;
  }

  const periodPricing = currPricing[normPeriod(billingPeriod)] || currPricing.monthly;
  if (!Array.isArray(periodPricing)) return null;
  const amount = Number(periodPricing[idx]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, currency: resolvedCurrency };
}

function getPlanAmountPaise(planId, currency = 'INR', billingPeriod = 'annual') {
  const plan = getPlan(planId, currency, billingPeriod);
  return plan ? Math.round(plan.amount * 100) : null;
}

function periodMonths(billingPeriod) {
  const p = normPeriod(billingPeriod);
  if (p === 'quarterly') return 3;
  if (p === 'halfyearly') return 6;
  if (p === 'annual') return 12;
  return 1;
}

// Return raw pricing for frontend API
function getAllPricing() {
  return REGIONAL_PRICING;
}

module.exports = {
  // NOTE: exported as a getter. A plain `REGIONAL_PRICING` property captured
  // the value at require() time, so any module that destructured it kept the
  // pre-loadPricingFromDB() defaults forever and could disagree with
  // getPlan() about the price — a real double-charging hazard.
  get REGIONAL_PRICING() { return REGIONAL_PRICING; },
  PLAN_INDEX,
  normPeriod,
  getPlan,
  getPlanAmountPaise,
  periodMonths,
  loadPricingFromDB,
  getAllPricing
};

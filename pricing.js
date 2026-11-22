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

// Fetch pricing from DB on startup, update memory
async function loadPricingFromDB() {
  try {
    const doc = await db.collection('config').doc('pricing').get();
    if (doc.exists) {
      REGIONAL_PRICING = doc.data();
      console.log('Loaded dynamic pricing from DB');
    } else {
      await db.collection('config').doc('pricing').set(REGIONAL_PRICING);
      console.log('Seeded default pricing to DB');
    }
  } catch (err) {
    console.error('Failed to load pricing from DB, using defaults', err);
  }
}

function getPlan(planId, currency = 'INR', billingPeriod = 'annual') {
  const idx = PLAN_INDEX[String(planId).toLowerCase()];
  if (idx === undefined) return null;

  const currPricing = REGIONAL_PRICING[currency] || REGIONAL_PRICING.USD || REGIONAL_PRICING.INR;
  const periodPricing = currPricing[normPeriod(billingPeriod)] || currPricing.monthly;
  const amount = periodPricing[idx];
  return amount ? { amount, currency } : null;
}

function getPlanAmountPaise(planId, currency = 'INR', billingPeriod = 'annual') {
  const plan = getPlan(planId, currency, billingPeriod);
  return plan ? plan.amount * 100 : null;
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
  REGIONAL_PRICING,
  PLAN_INDEX,
  normPeriod,
  getPlan,
  getPlanAmountPaise,
  periodMonths,
  loadPricingFromDB,
  getAllPricing
};

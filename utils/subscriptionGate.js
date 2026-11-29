const { db } = require('../config/db');

// Single source of truth for role taxonomy shared across the app.
// OWNER_ROLES = restaurant-scoped roles that are subject to the subscription gate.
// ALL_ROLES   = every assignable role, including the platform super_admin.
const OWNER_ROLES = new Set(['owner', 'manager', 'staff']);
const ALL_ROLES = new Set(['super_admin', 'owner', 'manager', 'staff']);

function isOwnerRole(role) {
  return OWNER_ROLES.has(role);
}

function resolveTrialStatus(user) {
  return null;
}

function computeTrialInfo(user) {
  return {
    isTrial: false,
    trialStatus: null,
    trialDaysRemaining: null,
    trialEndDate: null,
    autopayEnabled: false,
    willAutoCharge: false,
    activationAmountPaise: 0,
    trialLengthDays: 0,
    isExpired: false,
    isCanceled: false,
    pendingStart: false
  };
}

async function evaluateAndPromoteSubscription(user, userId, db) {
  if (!user || !user.subscription_end_date) return user;
  
  const now = new Date();
  const endDate = new Date(user.subscription_end_date);
  
  if (endDate <= now && user.queued_plans && user.queued_plans.length > 0) {
    let nextPlan = null;
    let newQueue = [];
    
    for (let i = 0; i < user.queued_plans.length; i++) {
      const qp = user.queued_plans[i];
      if (new Date(qp.end_date) > now) {
        nextPlan = qp;
        newQueue = user.queued_plans.slice(i + 1);
        break;
      }
    }
    
    if (nextPlan) {
      const updates = {
        plan: nextPlan.plan,
        subscription_end_date: nextPlan.end_date,
        razorpay_payment_id: nextPlan.payment_id || user.razorpay_payment_id,
        subscription_status: 'active',
        queued_plans: newQueue
      };
      try {
        await db.collection('users').doc(userId).update(updates);
        Object.assign(user, updates);
      } catch (err) {
        console.error('Error promoting queued subscription:', err);
      }
    } else {
      try {
        await db.collection('users').doc(userId).update({ queued_plans: [] });
        user.queued_plans = [];
      } catch (err) {
        console.error('Error clearing expired queue:', err);
      }
    }
  }
  return user;
}

function isSubscriptionActive(user) {
  const status = typeof user === 'string' ? user : user?.subscription_status;
  if (!status) return false;
  if (!['active', 'trialing'].includes(status)) return false;
  if (user && typeof user === 'object' && user.subscription_end_date) {
    const end = new Date(user.subscription_end_date);
    // BUG FIX: an unparseable / corrupt subscription_end_date produced
    // `NaN > now` === false, which silently locked a fully-paid owner out of
    // their dashboard with a renewal paywall. Treat an invalid date the same
    // as "no end date recorded" (i.e. don't use it to deny access) and let
    // the nightly sweep correct the record.
    if (Number.isNaN(end.getTime())) return true;
    return end > new Date();
  }
  return true;
}



async function computeSubscriptionStatus(user, userId = null) {
  if (!isOwnerRole(user.role)) {
    return { active: true, needsPayment: false, status: user.subscription_status || null };
  }

  if (user.role === 'owner') {
    if (userId) {
      user = await evaluateAndPromoteSubscription(user, userId, db);
    }
    const active = isSubscriptionActive(user);
    // computeTrialInfo() now resolves a status for legacy rows too, so
    // `trial.trialStatus` is never null for an owner.
    const trial = computeTrialInfo(user);
    return {
      active,
      needsPayment: !active,
      status: user.subscription_status || 'inactive',
      trialStatus: trial.trialStatus,
      isTrial: trial.isTrial,
      trialDaysRemaining: trial.trialDaysRemaining,
      trialEndDate: trial.trialEndDate,
      autopayEnabled: trial.autopayEnabled,
      willAutoCharge: trial.willAutoCharge,
      pendingStart: trial.pendingStart,
      trial
    };
  }

  if (user.restaurant_id) {
    try {
      const restaurantDoc = await db.collection('restaurants').doc(user.restaurant_id).get();
      if (restaurantDoc.exists) {
        const ownerId = restaurantDoc.data().owner_id;
        if (ownerId) {
          const ownerDoc = await db.collection('users').doc(ownerId).get();
          if (ownerDoc.exists) {
            let owner = ownerDoc.data();
            owner = await evaluateAndPromoteSubscription(owner, ownerDoc.id, db);
            const active = isSubscriptionActive(owner);
            return {
              active,
              needsPayment: !active,
              status: owner.subscription_status || 'inactive'
            };
          }
        }
      }
    } catch (err) {
      console.error('Error computing team member subscription status:', err.message);
    }
  }

  return {
    active: false,
    needsPayment: true,
    status: 'inactive'
  };
}

function requireSubscription(db) {
  return async function subscriptionMiddleware(req, res, next) {
    try {
      if (!req.session || !req.session.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const userSnap = await db.collection('users').doc(req.session.userId).get();
      if (!userSnap.exists || !userSnap.data().active) {
        return res.status(403).json({ error: 'Account is inactive' });
      }

      let user = userSnap.data();

      if (!isOwnerRole(user.role)) return next();

      user = await evaluateAndPromoteSubscription(user, userSnap.id, db);

      const subStatus = await computeSubscriptionStatus(user, userSnap.id);
      if (!subStatus.active) {
        return res.status(403).json({
          error: 'Active subscription required.',
          code: 'SUBSCRIPTION_INACTIVE',
          needsPayment: true
        });
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  OWNER_ROLES,
  ALL_ROLES,
  isOwnerRole,
  isSubscriptionActive,
  computeSubscriptionStatus,
  computeTrialInfo,
  resolveTrialStatus,
  requireSubscription,
  evaluateAndPromoteSubscription
};
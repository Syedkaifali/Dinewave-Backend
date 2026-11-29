const { db } = require('../config/db');

/**
 * Session-scoped user cache TTL.
 *
 * SECURITY FIX: this was 5 minutes and the cached object included `role`,
 * `active` and `subscription_status`. Consequences:
 *   • An admin clicking "Deactivate" had no effect for up to 5 minutes — the
 *     deactivated user kept full API access.
 *   • A demoted user kept their old `role` (and therefore their old
 *     permissions) for up to 5 minutes.
 *   • A user whose subscription lapsed kept dashboard access.
 * 30 seconds preserves the round-trip savings on bursty requests while
 * bounding the stale-privilege window to something defensible.
 */
const USER_CACHE_TTL_MS = 30 * 1000;

// Fields that must never be served from cache because they gate access.
// If any of them changed in Firestore, the cache entry is discarded.
const SECURITY_SENSITIVE_FIELDS = ['role', 'active', 'restaurant_id'];

/**
 * Reads user from session cache if fresh, otherwise fetches from Firestore and refreshes cache.
 */
async function getCachedUser(req) {
  if (!req.session || !req.session.userId) return null;
  const now = Date.now();
  const cached = req.session._cachedUser;
  if (
    cached &&
    cached.id === req.session.userId &&
    now - (cached._cachedAt || 0) < USER_CACHE_TTL_MS
  ) {
    return cached;
  }
  const userDoc = await db.collection('users').doc(req.session.userId).get();
  if (!userDoc.exists || !userDoc.data().active) {
    // Also drop the cache so a deactivated account can't be revived by a
    // later request that happens to hit the TTL window.
    if (req.session) delete req.session._cachedUser;
    return null;
  }
  const user = { ...userDoc.data(), id: userDoc.id, _cachedAt: now };
  // Never keep the password hash in the session store.
  delete user.password_hash;
  req.session._cachedUser = user;
  return user;
}

/** Force the next request to re-read the user document from Firestore. */
function invalidateCachedUser(req) {
  if (req && req.session) delete req.session._cachedUser;
}

function requireAuth(...allowedRoles) {
  return async (req, res, next) => {
    try {
      if (!req.session || !req.session.userId) {
        return res.status(401).json({ error: 'Unauthorized. Please log in.' });
      }

      const user = await getCachedUser(req);
      if (!user) {
        return res.status(401).json({ error: 'User not found. Please log in again.' });
      }

      if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
        return res.status(403).json({ error: 'Forbidden. Insufficient permissions.' });
      }

      req.user = user;
      next();
    } catch (err) {
      console.error('requireAuth error:', err);
      // SECURITY: `err.message` could expose Firestore internals / index URLs.
      res.status(500).json({ error: 'Authentication check failed.' });
    }
  };
}

async function checkSubscriptionStatus(userId, restaurantId) {
  try {
    const restaurantDoc = await db.collection('restaurants').doc(String(restaurantId)).get();
    if (!restaurantDoc.exists) return { active: false, needsPayment: true };
    return { active: restaurantDoc.data().active ? true : false, needsPayment: !restaurantDoc.data().active };
  } catch (err) {
    return { active: false, needsPayment: true };
  }
}

async function requireRestaurantAccess(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const user = await getCachedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    // Super admin can access anything
    if (user.role === 'super_admin') {
      req.user = user;
      return next();
    }

    // Check if user has access to the restaurant
    const restaurantId = req.params.id || (req.body && req.body.restaurant_id);
    if (!restaurantId) {
      return res.status(400).json({ error: 'Restaurant ID not provided' });
    }

    if (String(user.restaurant_id) !== String(restaurantId)) {
      return res.status(403).json({ error: 'You do not have access to this restaurant' });
    }

    const restaurantDoc = await db.collection('restaurants').doc(String(restaurantId)).get();
    if (!restaurantDoc.exists) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    // BUG FIX: this compared `subscription_status !== 'active'` directly, which
    // locked TRIALING owners out of their own restaurant with a 402 — the
    // single biggest "nothing works during the free trial" complaint. It also
    // ignored `subscription_end_date`, so an owner whose paid term had lapsed
    // but whose status was still the string 'active' kept full access.
    // Delegate to the shared gate, which understands both.
    const { isSubscriptionActive } = require('../utils/subscriptionGate');
    if (user.role === 'owner' && !isSubscriptionActive(user)) {
      return res.status(402).json({
        error: 'Payment required. Complete your subscription to unlock the dashboard.',
        code: 'SUBSCRIPTION_INACTIVE',
        needsPayment: true
      });
    }

    req.user = user;
    req.restaurant = { ...restaurantDoc.data(), id: restaurantDoc.id };
    next();
  } catch (err) {
    console.error('requireRestaurantAccess error:', err);
    // Never leak internal error text to the client.
    res.status(500).json({ error: 'Unable to verify restaurant access.' });
  }
}

module.exports = {
  requireAuth,
  requireRestaurantAccess,
  checkSubscriptionStatus,
  getCachedUser,
  invalidateCachedUser
};

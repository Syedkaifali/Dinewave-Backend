const express = require('express');
const bcrypt = require('bcrypt');
const { db, logActivity } = require('../config/db');
const { computeSubscriptionStatus, isOwnerRole } = require('../utils/subscriptionGate');
// Single source of truth for creating a restaurant + owner. Shared with
// routes/admin.js so every onboarding door produces an identical account.
const { createRestaurantAccount } = require('../utils/onboardingService');

const router = express.Router();

// NOTE: the inline `sendWelcomeEmail()` and the duplicated validation /
// slug / seeding logic that used to live here have moved into
// utils/onboardingService.js + utils/onboardingEmails.js. They were a
// near-copy of the admin route's logic and the two had already drifted
// apart (different password rounds, different slug algorithm, different
// starter-menu source, and the admin path sent no email at all).

const SUBSCRIPTION_PAYWALL_MESSAGE =
  'Active subscription required to use the dashboard.';

function restaurantPayloadForAuth(restaurant, user, subscriptionStatus) {
  if (!restaurant) return null;
  if (subscriptionStatus.needsPayment === true && isOwnerRole(user.role)) {
    return {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      active: restaurant.active,
      currency: restaurant.currency,
      preferred_currency: restaurant.preferred_currency,
      brand_color: restaurant.brand_color,
      theme: restaurant.theme
    };
  }
  return restaurant;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || null,
    role: user.role,
    subscription_status: user.subscription_status || 'inactive',
    subscription_end_date: user.subscription_end_date || null,
    plan: user.plan || null,
    queued_plans: user.queued_plans || [],
    selected_plan: user.selected_plan || 'pro',
    selected_period: user.selected_period || 'annual',
    preferred_currency: user.preferred_currency || 'INR'
  };
}

function syncSubscriptionSession(req, subscriptionStatus) {
  if (!req.session) return;
  req.session.subscriptionNeedsPayment = !!subscriptionStatus.needsPayment;
  req.session.subscriptionActive = subscriptionStatus.active === true;
}

/**
 * THE FIX: this function returns 403 when needsPayment is true.
 * It must be called from every auth response — login, register, /me.
 */
function sendSessionAuthPayload(req, res, user, restaurant, subscriptionStatus) {
  const restaurantOut = restaurantPayloadForAuth(restaurant, user, subscriptionStatus);
  const publicUserOut = publicUser(user);
  const body = {
    user: publicUserOut,
    restaurant: restaurantOut,
    subscriptionStatus
  };
  syncSubscriptionSession(req, subscriptionStatus);
  if (subscriptionStatus.needsPayment === true) {
    return res.status(403).json({
      ...body,
      error: SUBSCRIPTION_PAYWALL_MESSAGE,
      code: 'SUBSCRIPTION_INACTIVE',
      needsPayment: true,
      needsTrialStart: false,
      trialStatus: null
    });
  }
  return res.json(body);
}

// ── POST /api/auth/login ──────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const snap = await db.collection('users').where('email', '==', email.trim().toLowerCase()).get();
    if (snap.empty) return res.status(401).json({ error: 'Invalid email or password' });

    const userDoc = snap.docs[0];
    const user = { ...userDoc.data(), id: userDoc.id };

    if (!user.active) return res.status(401).json({ error: 'Account is inactive' });

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) return res.status(401).json({ error: 'Invalid email or password' });

    await db.collection('users').doc(user.id).update({ last_login: new Date().toISOString() });

    req.session.regenerate(async (sessionErr) => {
      if (sessionErr) return res.status(500).json({ error: sessionErr.message });

      req.session.userId = user.id;

      let restaurant = null;
      if (user.restaurant_id) {
        const rDoc = await db.collection('restaurants').doc(user.restaurant_id).get();
        if (rDoc.exists) restaurant = { ...rDoc.data(), id: rDoc.id };
      }

      await logActivity({
        userId: user.id, restaurantId: user.restaurant_id,
        action: 'login', details: 'User logged in', ipAddress: req.ip
      });

      const subscriptionStatus = await computeSubscriptionStatus(user, user.id);

      req.session.save((saveErr) => {
        if (saveErr) return res.status(500).json({ error: saveErr.message });
        // ✅ THE FIX: call sendSessionAuthPayload, not res.json()
        // This returns 403 when subscription is inactive
        sendSessionAuthPayload(req, res, user, restaurant, subscriptionStatus);
      });
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

router.post('/validate-menu-link', async (req, res) => {
  try {
    const { url, swiggyUrl, zomatoUrl } = req.body || {};
    const menuLinkImporter = require('../utils/menuLinkImporter');

    if (swiggyUrl && zomatoUrl) {
      const merged = await menuLinkImporter.fetchAndMergeMenuLinks({ swiggyUrl, zomatoUrl });
      if (merged && merged.success) {
        const categories = merged.categories || (merged.menuData && merged.menuData.categories) || [];
        let itemCount = 0;
        categories.forEach(c => { itemCount += (c.items || []).length; });
        return res.json({
          valid: true,
          provider: 'swiggy+zomato',
          categoriesCount: categories.length,
          itemsCount: itemCount,
          sampleCategories: categories.slice(0, 3)
        });
      }
    }

    const targetUrl = url || swiggyUrl || zomatoUrl;
    if (!targetUrl || typeof targetUrl !== 'string' || !targetUrl.trim()) {
      return res.status(400).json({ valid: false, error: 'URL is required', message: 'Please provide a Swiggy or Zomato restaurant link.' });
    }
    const result = await menuLinkImporter.validateMenuLink(targetUrl.trim());
    return res.json(result);
  } catch (err) {
    return res.status(200).json({ valid: false, error: err.message, message: 'Could not validate the link. You can still continue.' });
  }
});

// ── POST /api/auth/register ───────────────────────────────────────────────
//
// SELF-SERVE ONBOARDING (doors 1–3: homepage trial CTA, pricing Buy Now, and
// the portal's inline Create Account form).
//
// All account-shaping logic now lives in utils/onboardingService.js so this
// route and the admin route produce byte-for-byte identical documents. This
// handler is only responsible for: spam check → delegate → establish session.
router.post('/register', async (req, res) => {
  try {
    if (req.body.honeypot) {
      // Silently succeed-looking failure for bots.
      return res.status(400).json({ error: 'Registration failed due to spam protection' });
    }

    const result = await createRestaurantAccount(
      {
        name: req.body.name,
        email: req.body.email,
        password: req.body.password,
        restaurantName: req.body.restaurantName,
        phone: req.body.phone,
        currency: req.body.currency,
        plan: req.body.plan,
        period: req.body.period,
        intent: req.body.intent,
        cuisineType: req.body.cuisineType,
        tagline: req.body.tagline,
        address: req.body.address,
        hours: req.body.hours,
        website: req.body.website,
        swiggyUrl: req.body.swiggyUrl,
        zomatoUrl: req.body.zomatoUrl
      },
      { source: 'self_serve', ip: req.ip, requirePhone: true, sendWelcomeEmail: true }
    );

    req.session.regenerate((err) => {
      if (err) {
        console.error('Register session error:', err);
        return res.status(500).json({ error: 'Account created, but sign-in failed. Please log in.' });
      }
      req.session.userId = result.userId;
      req.session.save(() => {
        const subscriptionStatus = {
          active: true,
          needsPayment: false,
          needsTrialStart: false
        };
        syncSubscriptionSession(req, subscriptionStatus);
        return res.status(200).json({
          user: publicUser(result.user),
          restaurant: result.restaurant,
          subscriptionStatus,
          needsTrialStart: false,
          menuImported: result.menuImported || false,
          menuSource: result.menuSource || null,
          intent: result.intent
        });
      });
    });
  } catch (err) {
    // The service throws 4xx-shaped errors with user-safe messages.
    if (err.status && err.status < 500) {
      return res.status(err.status).json({ error: err.message, code: err.code || null });
    }
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────
router.get('/me', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const userDoc = await db.collection('users').doc(req.session.userId).get();
    if (!userDoc.exists) return res.status(401).json({ error: 'User not found' });
    const user = { ...userDoc.data(), id: userDoc.id };

    let restaurant = null;
    if (user.restaurant_id) {
      const rDoc = await db.collection('restaurants').doc(user.restaurant_id).get();
      if (rDoc.exists) restaurant = { ...rDoc.data(), id: rDoc.id };
    }

    const subscriptionStatus = await computeSubscriptionStatus(user, user.id);
    return sendSessionAuthPayload(req, res, user, restaurant, subscriptionStatus);
  } catch (err) {
    console.error('Auth /me error:', err);
    res.status(500).json({ error: 'Unable to load account.' });
  }
});

// ── POST /api/auth/logout ─────────────────────────────────────────────────
const useMockDB = process.env.USE_LOCAL_MOCK_DB === 'true';
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      return res.status(500).json({ error: 'Unable to log out. Please try again.' });
    }
    // Cookie must be cleared with the SAME attributes it was set with, otherwise
    // some browsers keep it. Mirrors the session cookie config in server.js.
    res.clearCookie('__session', {
      httpOnly: true,
      path: '/',
      secure: !useMockDB,
      sameSite: 'lax'
    });
    res.json({ success: true });
  });
});

module.exports = router;
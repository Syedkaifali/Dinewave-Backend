const express = require('express');
const bcrypt = require('bcrypt');
const nodemailer = require('nodemailer');
const { v4: uuidv4 } = require('uuid');
const { runQuery, runQueryOne, runUpdate, logActivity, db } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { ALL_ROLES } = require('../utils/subscriptionGate');
// Shared with routes/auth.js — one account shape for every onboarding door.
const { createRestaurantAccount } = require('../utils/onboardingService');

const router = express.Router();

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.hostinger.com',
  port: parseInt(process.env.EMAIL_PORT, 10) || 465,
  secure: process.env.EMAIL_SECURE !== 'false',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Use the shared role taxonomy so admin-created users can only be assigned roles
// that the rest of the app actually recognizes (avoids drift with subscriptionGate).
const ROLE_VALUES = ALL_ROLES;

function cleanText(value, max = 255) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
/**
 * Escape a value before interpolating it into an HTML email body.
 *
 * SECURITY FIX: the "notify remaining subscription" mail interpolated
 * `owner.name` and `rest.name` raw. Both are attacker-controlled (a signup
 * picks their own name / restaurant name), so a value like
 * `<img src=x onerror=...>` or an injected <a href> was delivered inside an
 * email that appears to come from DineWaves Billing — a ready-made phishing
 * vector against our own customers.
 */
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
function validatePassword(value) {
  return typeof value === 'string' && value.length >= 8;
}
// NOTE: the local `slugify()` / `uniqueSlug()` pair that used to live here has
// been removed. Slug generation is now owned by utils/onboardingService.js
// (which uses the shared `uniqueSlug` from db.js), so every onboarding door
// produces slugs by the same algorithm. Three separate implementations
// previously existed and disagreed on punctuation handling.

// ── Auth middleware ──────────────────────────────────────────────
// requireAuth() returns the guard middleware synchronously; mount it directly so the
// super_admin check can never be silently dropped by a wrapper refactor.
router.use(requireAuth('super_admin'));

// ── GET /stats ───────────────────────────────────────────────────
router.get('/stats', async (req, res) => {
  try {
    const [restsSnap, usersSnap, itemsSnap, actSnap, paymentsSnap] = await Promise.all([
      db.collection('restaurants').get(),
      db.collection('users').get(),
      db.collection('items').get(),
      db.collection('activity_log').orderBy('created_at', 'desc').limit(20).get(),
      db.collection('pending_orders').where('status', '==', 'paid').get()
    ]);

    const userMap = {}, restMap = {};
    usersSnap.docs.forEach(d => { userMap[d.id] = d.data(); });
    restsSnap.docs.forEach(d => { restMap[d.id] = d.data(); });

    let totalEarnings = 0;
    paymentsSnap.docs.forEach(doc => {
      const p = doc.data();
      totalEarnings += (p.amount || 0) / 100;
    });

    const recentActivity = actSnap.docs.map(doc => {
      const d = doc.data();
      let ts = 0;
      if (d.created_at?.toMillis) {
        ts = d.created_at.toMillis() / 1000;
      } else if (typeof d.created_at === 'string') {
        ts = Math.floor(new Date(d.created_at).getTime() / 1000);
      } else if (typeof d.created_at === 'number') {
        ts = d.created_at;
      }

      return {
        id: doc.id, action: d.action, details: d.details,
        created_at: ts,
        user_name: d.user_id  ? (userMap[d.user_id]?.name  || null) : null,
        rest_name: d.restaurant_id ? (restMap[d.restaurant_id]?.name || null) : null,
      };
    });

    res.json({
      totalRestaurants: restsSnap.size,
      activeRestaurants: restsSnap.docs.filter(d => d.data().active).length,
      totalUsers: usersSnap.size,
      totalItems: itemsSnap.size,
      totalEarnings,
      recentActivity
    });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── GET /restaurants ─────────────────────────────────────────────
router.get('/restaurants', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    const [restsSnap, usersSnap, catsSnap, itemsSnap] = await Promise.all([
      db.collection('restaurants').orderBy('created_at', 'desc').get(),
      db.collection('users').get(),
      db.collection('categories').get(),
      db.collection('items').get()
    ]);

    const userMap = {};
    usersSnap.docs.forEach(d => { userMap[d.id] = d.data(); });

    const catCount = {}, itemCount = {};
    catsSnap.docs.forEach(d => { const r = d.data().restaurant_id; catCount[r] = (catCount[r] || 0) + 1; });
    itemsSnap.docs.forEach(d => { const r = d.data().restaurant_id; itemCount[r] = (itemCount[r] || 0) + 1; });

    const allRestaurants = restsSnap.docs.map(doc => {
      const r = { ...doc.data(), id: doc.id };
      const owner = r.owner_id ? userMap[r.owner_id] : null;
      return {
        ...r,
        owner_name:  owner?.name  || null,
        owner_email: owner?.email || null,
        owner_plan:  owner?.plan  || null,
        owner_subscription_status: owner?.subscription_status || null,
        owner_subscription_end_date: owner?.subscription_end_date || null,
        // Trial visibility for the admin dashboard
        owner_trial_status: owner?.trial_status || null,
        owner_trial_end_date: owner?.trial_end_date || null,
        owner_autopay_enabled: owner?.autopay_enabled === true,
        owner_id_ref: r.owner_id || null,
        cat_count:   catCount[doc.id]  || 0,
        item_count:  itemCount[doc.id] || 0,
      };
    });

    const total = allRestaurants.length;
    const start = (page - 1) * limit;
    const restaurants = allRestaurants.slice(start, start + limit);

    res.json({ restaurants, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── POST /restaurants ────────────────────────────────────────────
//
// ADMIN-ASSISTED ONBOARDING (door 4).
//
// This now delegates to the SAME utils/onboardingService.createRestaurantAccount()
// used by self-serve signup, so an admin-created account is indistinguishable
// from one the owner created themselves. Previously this route hand-rolled its
// own document shape and drifted badly:
//
//   • no subscription_status / trial_status / selected_plan / preferred_currency
//     → the owner hit a dead-end paywall with no way to start their trial;
//   • restaurant.active = 1 → a public menu went live for an unpaid account;
//   • seeded from templates.js (4 templates) instead of utils/menuTemplates.js
//     (the cuisine-aware set used everywhere else);
//   • bcrypt rounds 10 vs 12;
//   • no welcome email, so the owner never learned the account existed.
//
// Note the field names: the admin form posts `owner_email` / `owner_password` /
// `owner_name` / `name` (restaurant). We map them onto the canonical contract.
router.post('/restaurants', async (req, res) => {
  try {
    const result = await createRestaurantAccount(
      {
        name: cleanText(req.body.owner_name, 100) || cleanText(req.body.name, 100),
        email: req.body.owner_email,
        password: req.body.owner_password,
        restaurantName: req.body.name,
        phone: req.body.phone,
        // The admin form's "Cuisine type" field is `type`; `template` is the
        // legacy dropdown. Either can drive the starter menu.
        cuisineType: req.body.type || req.body.template,
        tagline: req.body.tagline,
        address: req.body.address,
        hours: req.body.hours,
        website: req.body.website,
        // Admins onboard on the owner's behalf; default them to the standard
        // trial journey unless explicitly told otherwise.
        plan: req.body.plan,
        period: req.body.period,
        currency: req.body.currency,
        swiggyUrl: req.body.swiggyUrl || req.body.swiggy_url,
        zomatoUrl: req.body.zomatoUrl || req.body.zomato_url,
        intent: req.body.intent || 'buy'
      },
      {
        source: 'admin',
        createdByUserId: req.user.id,
        ip: req.ip,
        // An admin often onboards before the owner's phone number is known.
        requirePhone: false,
        sendWelcomeEmail: true
      }
    );

    res.json({
      id: result.restaurantId,
      slug: result.restaurant.slug,
      ownerId: result.userId,
      seeded: result.seed
    });
  } catch (err) {
    if (err.status && err.status < 500) {
      return res.status(err.status).json({ error: err.message, code: err.code || null });
    }
    console.error('[admin] create restaurant:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── PUT /restaurants/:id ─────────────────────────────────────────
router.put('/restaurants/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, type, tagline, address, phone, hours, website } = req.body;
    const restName = cleanText(name, 100);
    if (!restName) return res.status(400).json({ error: 'Restaurant name required' });

    // BUG FIX: `update()` on a non-existent doc rejects with a raw Firestore
    // NOT_FOUND that was echoed to the client as a 500. Return a clean 404.
    const ref = db.collection('restaurants').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Restaurant not found' });

    await ref.update({
      name: restName, type: cleanText(type, 100), tagline: cleanText(tagline, 255),
      address: cleanText(address, 255), phone: cleanText(phone, 40),
      hours: cleanText(hours, 120), website: cleanText(website, 255),
    });

    await logActivity({ userId: req.user.id, restaurantId: id, action: 'restaurant_updated', details: restName, ipAddress: req.ip });
    res.json({ success: true });
  } catch (err) {
    console.error('Update restaurant error:', err);
    res.status(500).json({ error: 'Unable to update restaurant.' });
  }
});

// ── PATCH /restaurants/:id/status ────────────────────────────────
router.patch('/restaurants/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await db.collection('restaurants').doc(id).get();
    if (!doc.exists) return res.status(404).json({ error: 'Restaurant not found' });
    const newActive = doc.data().active ? 0 : 1;
    await db.collection('restaurants').doc(id).update({ active: newActive });
    await logActivity({ userId: req.user.id, restaurantId: id, action: 'restaurant_status_changed', details: String(newActive), ipAddress: req.ip });
    res.json({ success: true, active: newActive });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── DELETE /restaurants/:id ──────────────────────────────────────
router.delete('/restaurants/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const restDoc = await db.collection('restaurants').doc(id).get();
    if (!restDoc.exists) return res.status(404).json({ error: 'Restaurant not found' });

    /**
     * Delete every document in `col` whose `field` equals this restaurant id.
     *
     * BUG FIX 1 — batch size: Firestore hard-caps a WriteBatch at 500
     * operations. A restaurant with more than 500 menu items threw
     * "Transaction too big", aborting the delete half-way and leaving
     * orphaned items/categories behind. Now chunked at 400.
     *
     * BUG FIX 2 — super_admin wipe: `deleteCol('users', 'restaurant_id')`
     * deleted EVERY user pointing at this restaurant. If a super_admin had
     * ever been (mis)assigned a restaurant_id, deleting that restaurant
     * silently deleted the platform administrator account. Super admins are
     * now always excluded.
     */
    const deleteCol = async (col, field, skip = () => false) => {
      const snap = await db.collection(col).where(field, '==', id).get();
      const docs = snap.docs.filter(d => !skip(d));
      for (let i = 0; i < docs.length; i += 400) {
        const batch = db.batch();
        docs.slice(i, i + 400).forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
      return docs.length;
    };

    await deleteCol('items', 'restaurant_id');
    await deleteCol('categories', 'restaurant_id');
    // Also clean up the restaurant's operational data so a re-created
    // restaurant can't inherit a previous tenant's orders/customers.
    await deleteCol('orders', 'restaurant_id');
    await deleteCol('users', 'restaurant_id', (d) => d.data().role === 'super_admin');

    await db.collection('restaurants').doc(id).delete();
    await logActivity({
      userId: req.user.id, restaurantId: id, action: 'restaurant_deleted',
      details: restDoc.data().name || id, ipAddress: req.ip
    });
    res.json({ success: true });
  } catch (err) {
    console.error('Delete restaurant error:', err);
    res.status(500).json({ error: 'Unable to delete restaurant.' });
  }
});

// ── POST /restaurants/:id/notify-remaining ────────────────────────
router.post('/restaurants/:id/notify-remaining', async (req, res) => {
  try {
    const { id } = req.params;
    const restDoc = await db.collection('restaurants').doc(id).get();
    if (!restDoc.exists) return res.status(404).json({ error: 'Restaurant not found' });
    const rest = restDoc.data();

    if (!rest.owner_id) {
      return res.status(400).json({ error: 'This restaurant does not have a registered owner user account.' });
    }

    const ownerDoc = await db.collection('users').doc(rest.owner_id).get();
    if (!ownerDoc.exists) return res.status(404).json({ error: 'Owner user account not found' });
    const owner = ownerDoc.data();

    // Calculate days remaining
    let daysRemaining = 0;
    let isActive = false;
    let subscriptionText = '';

    if (owner.subscription_status === 'active' && owner.subscription_end_date) {
      const end = new Date(owner.subscription_end_date);
      const now = new Date();
      const diffTime = end - now;
      daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
      isActive = true;
      subscriptionText = `${daysRemaining} days remaining`;
    } else {
      subscriptionText = 'Expired / Inactive';
    }

    // Send the gorgeously styled status/reminder email.
    // Strip CR/LF from the subject — a restaurant name containing a newline
    // would otherwise allow SMTP header injection (extra Bcc/Reply-To).
    const safeRestName = String(rest.name || 'your restaurant').replace(/[\r\n]+/g, ' ').slice(0, 120);
    const subject = isActive
      ? `Subscription Status Update for ${safeRestName} 🗓️ [Ref: #${Date.now().toString(36).toUpperCase()}]`
      : `Action Required: Renew subscription for ${safeRestName} 🍽️ [Ref: #${Date.now().toString(36).toUpperCase()}]`;

    const htmlContent = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #eef2f6; border-radius: 12px; background-color: #ffffff; box-shadow: 0 4px 15px rgba(0,0,0,0.03);">
        <div style="text-align: center; margin-bottom: 20px;">
          <h1 style="color: #1a3dbb; font-family: 'Playfair Display', serif; margin: 0; font-size: 28px;">DineWaves</h1>
          <p style="color: #64748b; font-size: 14px; margin: 5px 0 0 0;">Interactive Guest Experiences</p>
        </div>
        
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;">
        
        <h2 style="color: #0f172a; margin-top: 0;">Subscription Status Update</h2>
        <p style="color: #334155; line-height: 1.6;">Hello ${escapeHtml(owner.name) || 'Partner'},</p>
        <p style="color: #334155; line-height: 1.6;">This is an official update regarding your DineWaves subscription for <strong>${escapeHtml(rest.name)}</strong>.</p>
        
        <div style="background-color: #f8fafc; border-left: 4px solid ${isActive ? '#10b981' : '#ef4444'}; padding: 18px; border-radius: 6px; margin: 25px 0;">
          <h3 style="margin: 0 0 10px 0; color: #1e293b; font-size: 16px;">Current Status:</h3>
          <p style="margin: 0 0 8px 0; font-size: 15px; color: #334155;">
            Subscription State: <strong style="color: ${isActive ? '#10b981' : '#ef4444'}; text-transform: uppercase;">${escapeHtml(owner.subscription_status) || 'Inactive'}</strong>
          </p>
          <p style="margin: 0; font-size: 15px; color: #334155;">
            Remaining Duration: <strong>${escapeHtml(subscriptionText)}</strong>
          </p>
          ${owner.subscription_end_date ? `<p style="margin: 8px 0 0 0; font-size: 13px; color: #64748b;">Expires on: ${new Date(owner.subscription_end_date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p>` : ''}
        </div>

        ${!isActive ? `
        <div style="background-color: #fff5f5; border: 1px solid #fed7d7; padding: 15px; border-radius: 6px; margin: 20px 0; color: #c53030; font-size: 14px; line-height: 1.5;">
          <strong>Important:</strong> Your digital QR menus are currently restricted. Please renew your subscription plan to restore full service immediately.
        </div>
        ` : ''}
        
        <div style="margin: 30px 0; text-align: center;">
          <a href="https://www.dinewaves.com/portal" style="background: #1a3dbb; color: #ffffff; padding: 14px 30px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block; box-shadow: 0 4px 10px rgba(26, 61, 187, 0.2);">
            Manage Workspace & Billing →
          </a>
        </div>
        
        <p style="color: #475569; line-height: 1.6;">If you have any questions or require custom support for your billing, feel free to reply directly to this email or reach us at <a href="mailto:connect@dinewaves.com" style="color: #1a3dbb; text-decoration: none; font-weight: 500;">connect@dinewaves.com</a>.</p>
        
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 25px 0;">
        
        <div style="text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.5;">
          <p style="margin: 0 0 5px 0;">© ${new Date().getFullYear()} DineWaves. All rights reserved.</p>
          <p style="margin: 0;">Keeping dining interactive and seamless.</p>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: '"DineWaves Billing" <connect@dinewaves.com>',
      to: owner.email,
      bcc: 'connect@dinewaves.com',
      subject,
      html: htmlContent
    });

    await logActivity({
      userId: req.user.id,
      restaurantId: id,
      action: 'admin_notified_remaining_subscription',
      details: `Notified ${owner.email} of remaining duration: ${subscriptionText}`,
      ipAddress: req.ip
    });

    res.json({ success: true, daysRemaining, isActive });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── GET /users ───────────────────────────────────────────────────
router.get('/users', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    const [usersSnap, restsSnap] = await Promise.all([
      db.collection('users').get(),
      db.collection('restaurants').get()
    ]);
    const restMap = {};
    restsSnap.docs.forEach(d => { restMap[d.id] = d.data().name; });

    const allUsers = usersSnap.docs.map(doc => {
      const { password_hash, ...safe } = { ...doc.data(), id: doc.id };
      return { ...safe, restaurant_name: safe.restaurant_id ? (restMap[safe.restaurant_id] || null) : null };
    }).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

    const total = allUsers.length;
    const start = (page - 1) * limit;
    const users = allUsers.slice(start, start + limit);

    res.json({ users, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── POST /users ──────────────────────────────────────────────────
router.post('/users', async (req, res) => {
  try {
    const { name, email, password, role, restaurant_id } = req.body;
    const userEmail = cleanText(email, 255).toLowerCase();
    const userRole = cleanText(role, 30) || 'owner';

    if (!userEmail || !password) return res.status(400).json({ error: 'Email and password required' });
    if (!isEmail(userEmail)) return res.status(400).json({ error: 'Valid email required' });
    if (!validatePassword(password)) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    if (!ROLE_VALUES.has(userRole)) return res.status(400).json({ error: 'Invalid role' });
    if (userRole !== 'super_admin' && !restaurant_id) return res.status(400).json({ error: 'Restaurant required for owner/staff' });

    const existing = await db.collection('users').where('email', '==', userEmail).get();
    if (!existing.empty) return res.status(400).json({ error: 'Email already in use' });

    const userId = uuidv4();
    await db.collection('users').doc(userId).set({
      name: cleanText(name, 100), email: userEmail,
      password_hash: await bcrypt.hash(password, 10),
      role: userRole,
      restaurant_id: userRole === 'super_admin' ? null : restaurant_id,
      active: 1, created_at: new Date().toISOString()
    });

    await logActivity({ userId: req.user.id, restaurantId: restaurant_id || null, action: 'user_created', details: userEmail, ipAddress: req.ip });
    res.json({ id: userId });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── PATCH /users/:id/status ──────────────────────────────────────
router.patch('/users/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await db.collection('users').doc(id).get();
    if (!doc.exists) return res.status(404).json({ error: 'User not found' });
    const u = doc.data();
    if (u.role === 'super_admin') return res.status(400).json({ error: 'Super admin cannot be deactivated' });
    const active = u.active ? 0 : 1;
    await db.collection('users').doc(id).update({ active });
    await logActivity({ userId: req.user.id, restaurantId: u.restaurant_id, action: 'user_status_changed', details: u.email, ipAddress: req.ip });
    res.json({ success: true, active });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── PUT/PATCH /users/:id/password ────────────────────────────────
async function resetPassword(req, res) {
  try {
    const { id } = req.params;
    const { password } = req.body;
    if (!validatePassword(password)) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    const doc = await db.collection('users').doc(id).get();
    if (!doc.exists) return res.status(404).json({ error: 'User not found' });
    await db.collection('users').doc(id).update({ password_hash: await bcrypt.hash(password, 10) });
    await logActivity({ userId: req.user.id, restaurantId: doc.data().restaurant_id, action: 'user_password_reset', details: doc.data().email, ipAddress: req.ip });
    res.json({ success: true });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
}
router.put('/users/:id/password', resetPassword);
router.patch('/users/:id/password', resetPassword);

// ── DELETE /users/:id ────────────────────────────────────────────
router.delete('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await db.collection('users').doc(id).get();
    if (!doc.exists) return res.status(404).json({ error: 'User not found' });
    if (doc.data().role === 'super_admin') return res.status(400).json({ error: 'Super admin cannot be deleted' });
    await db.collection('users').doc(id).delete();
    await logActivity({ userId: req.user.id, restaurantId: doc.data().restaurant_id, action: 'user_deleted', details: doc.data().email, ipAddress: req.ip });
    res.json({ success: true });
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── GET /activity ────────────────────────────────────────────────
router.get('/activity', async (req, res) => {
  try {
    const [actSnap, usersSnap, restsSnap] = await Promise.all([
      db.collection('activity_log').orderBy('created_at', 'desc').limit(100).get(),
      db.collection('users').get(),
      db.collection('restaurants').get()
    ]);
    const userMap = {}, restMap = {};
    usersSnap.docs.forEach(d => { userMap[d.id] = d.data(); });
    restsSnap.docs.forEach(d => { restMap[d.id] = d.data(); });

    const activity = actSnap.docs.map(doc => {
      const d = doc.data();
      let ts = 0;
      if (d.created_at?.toMillis) {
        ts = d.created_at.toMillis() / 1000;
      } else if (typeof d.created_at === 'string') {
        ts = Math.floor(new Date(d.created_at).getTime() / 1000);
      } else if (typeof d.created_at === 'number') {
        ts = d.created_at;
      }

      return {
        id: doc.id, action: d.action, details: d.details, created_at: ts,
        user_name: d.user_id ? (userMap[d.user_id]?.name || null) : null,
        email:     d.user_id ? (userMap[d.user_id]?.email || null) : null,
        rest_name: d.restaurant_id ? (restMap[d.restaurant_id]?.name || null) : null,
        ip:        d.ip_address || null
      };
    });

    res.json(activity);
  } catch (err) {
    console.error('[admin]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;

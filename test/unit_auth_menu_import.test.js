/**
 * Unit Test Suite: Auth Menu Link Validation & Registration Seeding
 *
 * Requirements Tested:
 * 1. POST /api/auth/validate-menu-link:
 *    - Valid Swiggy link (mock://swiggy)
 *    - Valid Zomato link (mock://zomato)
 *    - Valid dual links (mock://swiggy and mock://zomato)
 *    - Broken link (mock://broken-link.com)
 *    - Unrecognized domain (https://unsupported.com/menu)
 *    - Empty body / missing URL
 * 2. POST /api/auth/register:
 *    - Register with swiggyUrl ('mock://swiggy')
 *    - Register with zomatoUrl ('mock://zomato')
 *    - Register with both links
 *    - Register with broken link (mock://broken-link.com) -> Non-blocking fallback
 *    - Register with no links -> Non-blocking fallback
 *
 * Strict Compliance:
 * - AGENTS.md §1: Zero credentials on CLI, zero outbound network calls, local mock DB.
 * - Uses native node:test, node:assert/strict, and native fetch against loopback ephemeral server.
 */

process.env.NODE_ENV = 'test';
process.env.USE_LOCAL_MOCK_DB = 'true';
process.env.MOCK_PAYMENTS = 'true';
process.env.MOCK_EMAILS = 'true';
process.env.SESSION_SECRET = 'unit-test-secret-auth-menu-import';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const { v4: uuidv4 } = require('uuid');

const { db, initializeDatabase } = require('../config/db');
const authRoutes = require('../routes/auth');

let server;
let baseUrl;

describe('Unit: Auth Menu Link Validation & Registration Seeding', () => {
  before(async () => {
    await initializeDatabase();

    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: true }));
    app.use(cookieParser());
    app.use(
      session({
        name: '__unit_session',
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: true,
        cookie: { httpOnly: true, path: '/', secure: false, sameSite: 'lax', maxAge: 86400000 }
      })
    );

    app.use('/api/auth', authRoutes);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 1. POST /api/auth/validate-menu-link
  // ──────────────────────────────────────────────────────────────────────────

  describe('POST /api/auth/validate-menu-link', () => {
    test('1. Valid Swiggy link (mock://swiggy) -> 200, valid: true, provider: swiggy', async () => {
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'mock://swiggy' })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, true);
      assert.equal(data.provider, 'swiggy');
      assert.ok(data.restaurantName);
      assert.ok(typeof data.categoriesCount === 'number' && data.categoriesCount >= 3);
      assert.ok(typeof data.itemsCount === 'number' && data.itemsCount >= 9);
      assert.ok(Array.isArray(data.sampleCategories));
      assert.ok(data.sampleCategories.length > 0);
      assert.ok(data.sampleCategories[0].name);
      assert.ok(data.sampleCategories[0].count > 0);
      assert.ok(Array.isArray(data.sampleCategories[0].samples));
    });

    test('2. Valid Zomato link (mock://zomato) -> 200, valid: true, provider: zomato', async () => {
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'mock://zomato' })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, true);
      assert.equal(data.provider, 'zomato');
      assert.ok(data.restaurantName);
      assert.ok(typeof data.categoriesCount === 'number' && data.categoriesCount >= 3);
      assert.ok(typeof data.itemsCount === 'number' && data.itemsCount >= 9);
      assert.ok(Array.isArray(data.sampleCategories));
      assert.ok(data.sampleCategories.length > 0);
    });

    test('3. Valid dual links (mock://swiggy and mock://zomato) -> 200, valid: true, provider: swiggy+zomato', async () => {
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          swiggyUrl: 'mock://swiggy',
          zomatoUrl: 'mock://zomato'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, true);
      assert.equal(data.provider, 'swiggy+zomato');
      assert.ok(typeof data.categoriesCount === 'number' && data.categoriesCount >= 6);
      assert.ok(typeof data.itemsCount === 'number' && data.itemsCount >= 18);
      assert.ok(Array.isArray(data.sampleCategories));
      assert.ok(data.sampleCategories.length > 0);
    });

    test('4. Broken link (mock://broken-link.com) -> 200, valid: false', async () => {
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'mock://broken-link.com' })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, false);
      assert.ok(data.error);
    });

    test('5. Unrecognized domain (https://unsupported.com/menu) -> 200, valid: false', async () => {
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://unsupported.com/menu' })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, false);
      assert.match(data.error, /Unrecognized URL/i);
    });

    test('6. Empty body / missing URL -> 400, valid: false, error: URL is required', async () => {
      const emptyRes = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });

      assert.equal(emptyRes.status, 400);
      const emptyData = await emptyRes.json();
      assert.equal(emptyData.valid, false);
      assert.equal(emptyData.error, 'URL is required');

      const blankUrlRes = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: '   ' })
      });

      assert.equal(blankUrlRes.status, 400);
      const blankData = await blankUrlRes.json();
      assert.equal(blankData.valid, false);
      assert.equal(blankData.error, 'URL is required');
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 2. POST /api/auth/register
  // ──────────────────────────────────────────────────────────────────────────

  describe('POST /api/auth/register', () => {
    test('7. Register with swiggyUrl: mock://swiggy -> 200, menuImported: true, menu_type: digital, seeds items in DB', async () => {
      const email = `unit_swiggy_${Date.now()}_${uuidv4().slice(0, 5)}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Unit Swiggy Owner',
          email,
          password: 'Password123!',
          restaurantName: 'Unit Swiggy Diner',
          phone: '+919876543201',
          cuisineType: 'italian',
          swiggyUrl: 'mock://swiggy'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.ok(data.restaurant?.id);
      assert.equal(data.menuImported, true);
      assert.equal(data.menuSource, 'swiggy');
      assert.equal(data.restaurant.menu_type, 'digital');
      assert.equal(data.needsTrialStart, false);
      assert.equal(data.subscriptionStatus?.active, true);

      // Verify Database records
      const restDoc = await db.collection('restaurants').doc(data.restaurant.id).get();
      assert.equal(restDoc.exists, true);
      assert.equal(restDoc.data().menu_type, 'digital');

      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size >= 3);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size >= 9);
      itemsSnap.docs.forEach((doc) => {
        const item = doc.data();
        assert.equal(item.active, 1);
        assert.equal(item.is_available, true);
        assert.ok(Number(item.price) > 0);
      });
    });

    test('8. Register with zomatoUrl: mock://zomato -> 200, menuImported: true, menu_type: digital, seeds items in DB', async () => {
      const email = `unit_zomato_${Date.now()}_${uuidv4().slice(0, 5)}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Unit Zomato Owner',
          email,
          password: 'Password123!',
          restaurantName: 'Unit Zomato Kitchen',
          phone: '+919876543202',
          cuisineType: 'north-indian',
          zomatoUrl: 'mock://zomato'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.ok(data.restaurant?.id);
      assert.equal(data.menuImported, true);
      assert.equal(data.menuSource, 'zomato');
      assert.equal(data.restaurant.menu_type, 'digital');

      // Verify Database records
      const restDoc = await db.collection('restaurants').doc(data.restaurant.id).get();
      assert.equal(restDoc.data().menu_type, 'digital');

      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size >= 3);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size >= 9);
    });

    test('9. Register with both links -> 200, menuImported: true, menuSource: swiggy+zomato, seeds merged items in DB', async () => {
      const email = `unit_dual_${Date.now()}_${uuidv4().slice(0, 5)}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Unit Dual Owner',
          email,
          password: 'Password123!',
          restaurantName: 'Unit Dual Bistro',
          phone: '+919876543203',
          cuisineType: 'continental',
          swiggyUrl: 'mock://swiggy',
          zomatoUrl: 'mock://zomato'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.ok(data.restaurant?.id);
      assert.equal(data.menuImported, true);
      assert.equal(data.menuSource, 'swiggy+zomato');
      assert.equal(data.restaurant.menu_type, 'digital');

      // Verify Database records have merged catalog
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size >= 6, `Expected >= 6 categories, got ${catsSnap.size}`);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size >= 18, `Expected >= 18 items, got ${itemsSnap.size}`);
    });

    test('10. Register with broken link (mock://broken-link.com) -> 200, menuImported: false, fallback cuisine template seeded in DB (NON-BLOCKING FALLBACK)', async () => {
      const email = `unit_broken_${Date.now()}_${uuidv4().slice(0, 5)}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Unit Broken Link Owner',
          email,
          password: 'Password123!',
          restaurantName: 'Unit Resilient Cafe',
          phone: '+919876543204',
          cuisineType: 'cafe & coffee',
          swiggyUrl: 'mock://broken-link.com'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.ok(data.restaurant?.id);
      assert.equal(data.menuImported, false);
      assert.equal(data.menuSource, null);
      assert.equal(data.needsTrialStart, false);
      assert.equal(data.subscriptionStatus?.active, true);

      // Verify fallback template was seeded in DB
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size > 0);
      const catNames = catsSnap.docs.map(d => d.data().name);
      assert.ok(catNames.includes('Espresso & Brews') || catNames.length >= 2);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size > 0);
      itemsSnap.docs.forEach((doc) => {
        const item = doc.data();
        assert.equal(item.active, 1);
        assert.equal(item.is_available, true);
      });
    });

    test('11. Register with no links -> 200, menuImported: false, fallback cuisine template seeded in DB', async () => {
      const email = `unit_nolink_${Date.now()}_${uuidv4().slice(0, 5)}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Unit Standard Owner',
          email,
          password: 'Password123!',
          restaurantName: 'Unit Classic Trattoria',
          phone: '+919876543205',
          cuisineType: 'italian'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.ok(data.restaurant?.id);
      assert.equal(data.menuImported, false);
      assert.equal(data.menuSource, null);

      // Verify default Italian cuisine template seeded in DB
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size > 0);
      const catNames = catsSnap.docs.map(d => d.data().name);
      assert.ok(catNames.includes('Antipasti & Starters') || catNames.length >= 2);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size > 0);
      itemsSnap.docs.forEach((doc) => {
        const item = doc.data();
        assert.equal(item.active, 1);
        assert.equal(item.is_available, true);
      });
    });
  });
});

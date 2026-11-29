process.env.NODE_ENV = 'test';
process.env.USE_LOCAL_MOCK_DB = 'true';
process.env.MOCK_PAYMENTS = 'true';
process.env.MOCK_EMAILS = 'true';
process.env.SESSION_SECRET = 'unit-test-secret-demo-menu-import';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const { v4: uuidv4 } = require('uuid');

const { db, initializeDatabase } = require('../config/db');
const adminRoutes = require('../routes/admin');
const samplePreviewsRouter = require('../routes/samplePreviews');
const menuRoutes = require('../routes/menu');

let server, baseUrl;
const TEST_ADMIN_ID = 'unit-test-super-admin-id';

function authHeaders(role = 'super_admin') {
  return {
    'Content-Type': 'application/json',
    'x-test-role': role,
    'x-test-admin-auth': 'true'
  };
}

before(async () => {
  await initializeDatabase();
  await db.collection('users').doc(TEST_ADMIN_ID).set({
    name: 'Unit Super Admin',
    email: 'admin@unit-test.local',
    role: 'super_admin',
    active: 1,
    created_at: new Date().toISOString()
  });

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(session({
    name: '__unit_session',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: true,
    cookie: { httpOnly: true, path: '/', secure: false, sameSite: 'lax', maxAge: 86400000 }
  }));

  // Auth injection middleware for testing
  app.use((req, res, next) => {
    if (req.headers['x-test-admin-auth'] === 'true' || req.headers['x-test-role'] === 'super_admin') {
      req.session.userId = TEST_ADMIN_ID;
      req.session._cachedUser = {
        id: TEST_ADMIN_ID,
        name: 'Unit Super Admin',
        email: 'admin@unit-test.local',
        role: 'super_admin',
        active: 1
      };
    }
    next();
  });

  app.use('/api/admin', adminRoutes);
  app.use('/api/sample-previews', samplePreviewsRouter);
  app.use('/sample', menuRoutes);

  await new Promise(resolve => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

describe('Suite 1: Admin Demo Restaurant Menu Seeding (POST /api/admin/restaurants)', () => {
  test('Test 1.1: Single Swiggy link (mock://swiggy) seeds digital menu in DB', async () => {
    const payload = {
      name: 'Unit Swiggy Trattoria',
      type: 'Italian',
      owner_name: 'Unit Owner',
      owner_email: `swiggy_unit_${Date.now()}@test.local`,
      owner_password: 'Password123!',
      swiggyUrl: 'mock://swiggy'
    };

    const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.id, 'Restaurant id must be returned');
    assert.ok(data.slug, 'Restaurant slug must be returned');

    // Verify restaurant document
    const restDoc = await db.collection('restaurants').doc(data.id).get();
    assert.equal(restDoc.exists, true);
    assert.equal(restDoc.data().menu_type, 'digital');

    // Verify categories & items seeded
    const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.id).get();
    assert.ok(catsSnap.size >= 3, `Expected at least 3 categories, got ${catsSnap.size}`);

    const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).get();
    assert.ok(itemsSnap.size >= 9, `Expected at least 9 items, got ${itemsSnap.size}`);

    itemsSnap.docs.forEach(doc => {
      const item = doc.data();
      assert.equal(item.is_available, true);
      assert.equal(item.active, 1);
      assert.ok(typeof item.price === 'number' && item.price > 0);
    });
  });

  test('Test 1.2: Single Zomato link (mock://zomato) seeds digital menu in DB', async () => {
    const payload = {
      name: 'Unit Zomato Darbar',
      type: 'North Indian',
      owner_name: 'Zomato Owner',
      owner_email: `zomato_unit_${Date.now()}@test.local`,
      owner_password: 'Password123!',
      zomatoUrl: 'mock://zomato'
    };

    const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.id);
    assert.ok(data.slug);

    const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.id).get();
    assert.ok(catsSnap.size >= 3);

    const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).get();
    assert.ok(itemsSnap.size >= 9);
  });

  test('Test 1.3: Dual links (mock://swiggy + mock://zomato) merges categories and deduplicates items', async () => {
    const payload = {
      name: 'Unit Dual Feast',
      type: 'Multi-Cuisine',
      owner_name: 'Dual Owner',
      owner_email: `dual_unit_${Date.now()}@test.local`,
      owner_password: 'Password123!',
      swiggyUrl: 'mock://swiggy',
      zomatoUrl: 'mock://zomato'
    };

    const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.id);

    const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.id).get();
    assert.ok(catsSnap.size >= 6, `Expected at least 6 merged categories, got ${catsSnap.size}`);

    const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).get();
    assert.ok(itemsSnap.size >= 18, `Expected at least 18 items, got ${itemsSnap.size}`);

    // Verify deduplication within categories
    const itemsByCat = {};
    itemsSnap.docs.forEach(doc => {
      const item = doc.data();
      if (!itemsByCat[item.category_id]) itemsByCat[item.category_id] = new Set();
      const normName = item.name.toLowerCase().trim();
      assert.equal(itemsByCat[item.category_id].has(normName), false, `Duplicate item name found: ${item.name}`);
      itemsByCat[item.category_id].add(normName);
    });
  });

  test('Test 1.4: Invalid / broken link (mock://broken-link.com) gracefully falls back to template', async () => {
    const payload = {
      name: 'Unit Fallback Cafe',
      type: 'Cafe',
      owner_name: 'Fallback Owner',
      owner_email: `fallback_unit_${Date.now()}@test.local`,
      owner_password: 'Password123!',
      swiggyUrl: 'mock://broken-link.com/menu',
      template: 'cafe'
    };

    const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 200, 'Must fall back gracefully with HTTP 200');
    const data = await res.json();
    assert.ok(data.id);

    const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).get();
    assert.ok(itemsSnap.size > 0, 'Items should be seeded from cafe template');
  });

  test('Test 1.5: Missing required fields (email / password / name) returns 400', async () => {
    const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        type: 'Cafe',
        owner_name: 'No Name'
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.error);
  });
});

describe('Suite 2: Outreach Sample Studio Preview Creation (POST /api/sample-previews)', () => {
  test('Test 2.1: Single Swiggy link creates sample preview document with imported categories', async () => {
    const payload = {
      restaurantName: 'Unit Sample Cafe',
      venue: 'cafe',
      theme: 'classic',
      brandColor: '#a62900',
      tagline: 'Crafted coffee daily',
      swiggyUrl: 'mock://swiggy'
    };

    const res = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.token);
    assert.ok(data.url);
    assert.ok(data.expires_at);

    // Verify DB persistence
    const docSnap = await db.collection('sample_previews').doc(data.token).get();
    assert.equal(docSnap.exists, true);
    const docData = docSnap.data();
    assert.equal(docData.restaurant_name, 'Unit Sample Cafe');
    assert.equal(docData.active, true);
    assert.ok(Array.isArray(docData.categories));
    assert.ok(docData.categories.length >= 3);
  });

  test('Test 2.2: Single Zomato link creates sample preview document with imported categories', async () => {
    const payload = {
      restaurantName: 'Unit Sample Grill',
      venue: 'restaurant',
      theme: 'rustic',
      brandColor: '#a62900',
      zomatoUrl: 'mock://zomato'
    };

    const res = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    const docSnap = await db.collection('sample_previews').doc(data.token).get();
    assert.ok(docSnap.data().categories.length >= 3);
  });

  test('Test 2.3: Dual links creates sample preview document with merged & deduplicated categories', async () => {
    const payload = {
      restaurantName: 'Unit Sample Dual',
      venue: 'restaurant',
      theme: 'dark',
      brandColor: '#a62900',
      swiggyUrl: 'mock://swiggy',
      zomatoUrl: 'mock://zomato'
    };

    const res = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    const docSnap = await db.collection('sample_previews').doc(data.token).get();
    assert.ok(docSnap.data().categories.length >= 6);
  });

  test('Test 2.4: Broken link gracefully creates sample preview without throwing error', async () => {
    const payload = {
      restaurantName: 'Unit Broken Link Sample',
      venue: 'hotel',
      theme: 'grand-hotel',
      brandColor: '#a62900',
      swiggyUrl: 'mock://broken-link.com'
    };

    const res = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.token);

    const docSnap = await db.collection('sample_previews').doc(data.token).get();
    assert.equal(docSnap.exists, true);
  });

  test('Test 2.5: Creation generates 7-day expiration timestamp', async () => {
    const payload = {
      restaurantName: 'Unit 7 Day Sample',
      venue: 'casual',
      theme: 'classic',
      brandColor: '#a62900'
    };

    const res = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    const docSnap = await db.collection('sample_previews').doc(data.token).get();
    const docData = docSnap.data();

    const createdAt = new Date(docData.created_at).getTime();
    const expiresAt = new Date(docData.expires_at).getTime();
    const diffDays = Math.round((expiresAt - createdAt) / (1000 * 60 * 60 * 24));
    assert.equal(diffDays, 7);
  });

  test('Test 2.6: Input validation: Invalid theme, venue, or brand color returns 400', async () => {
    const res = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        restaurantName: 'Invalid Venue Cafe',
        venue: 'invalid_venue_xyz',
        theme: 'classic',
        brandColor: '#a62900'
      })
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.error, 'Invalid sample details.');
  });
});

describe('Suite 3: Sample Preview Rendering (GET /sample/:token)', () => {
  test('Test 3.1: Render sample preview with imported categories outputs restaurant name and menu items', async () => {
    const createRes = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        restaurantName: 'Render Test Grill Unit',
        venue: 'bar',
        theme: 'rustic',
        brandColor: '#a62900',
        zomatoUrl: 'mock://zomato.com/delhi/render-grill'
      })
    });

    assert.equal(createRes.status, 201);
    const createData = await createRes.json();

    const renderRes = await fetch(`${baseUrl}/sample/${createData.token}`);
    assert.equal(renderRes.status, 200);
    const contentType = renderRes.headers.get('content-type') || '';
    assert.ok(contentType.includes('text/html'));

    const html = await renderRes.text();
    assert.ok(html.includes('Render Test Grill Unit'));
    assert.ok(html.includes('Tandoori Starters'));
  });

  test('Test 3.2: Render sample preview without imported categories falls back to homepage preview template', async () => {
    const createRes = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        restaurantName: 'Render Template Cafe',
        venue: 'cafe',
        theme: 'classic',
        brandColor: '#a62900'
      })
    });

    assert.equal(createRes.status, 201);
    const createData = await createRes.json();

    const renderRes = await fetch(`${baseUrl}/sample/${createData.token}`);
    assert.equal(renderRes.status, 200);
    const html = await renderRes.text();
    assert.ok(html.includes('Render Template Cafe'));
    assert.ok(html.includes('Vanilla Cold Brew') || html.includes('Coffee & Cold'));
  });

  test('Test 3.3: Invalid or non-existent token returns 404', async () => {
    const res = await fetch(`${baseUrl}/sample/non_existent_token_1234567890abcdef`);
    assert.equal(res.status, 404);
  });

  test('Test 3.4: Expired or inactive sample preview returns 410', async () => {
    const expiredToken = uuidv4().replace(/-/g, '') + 'xyz123';
    await db.collection('sample_previews').doc(expiredToken).set({
      restaurant_name: 'Expired Lounge',
      venue: 'restaurant',
      theme: 'classic',
      brand_color: '#a62900',
      active: true,
      created_by: TEST_ADMIN_ID,
      created_at: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
      expires_at: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    });

    const res = await fetch(`${baseUrl}/sample/${expiredToken}`);
    assert.equal(res.status, 410);
    const html = await res.text();
    assert.ok(html.includes('This sample has expired'));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 4: Add Restaurant Modal Reset & Lifecycle (#modal-add-rest)
// ─────────────────────────────────────────────────────────────────────────────

describe('Suite 4: Add Restaurant Modal Reset & Lifecycle (#modal-add-rest)', () => {
  const PORTAL_HTML_PATH = path.resolve(__dirname, '../public/portal/index.html');
  const APP_V2_PATH = path.resolve(__dirname, '../public/portal/app-v2.js');

  class SyntheticElement {
    constructor(id = '', tag = 'div') {
      this.id = id;
      this.tagName = tag.toUpperCase();
      this.value = '';
      this.textContent = '';
      this.style = {};
      this.classList = {
        _classes: new Set(),
        add: (c) => this.classList._classes.add(c),
        remove: (c) => this.classList._classes.delete(c),
        contains: (c) => this.classList._classes.has(c)
      };
      this.listeners = {};
    }
    addEventListener(ev, cb) {
      if (!this.listeners[ev]) this.listeners[ev] = [];
      this.listeners[ev].push(cb);
    }
    dispatchEvent(ev) {
      const type = typeof ev === 'string' ? ev : ev.type;
      const list = this.listeners[type] || [];
      for (const cb of list) {
        cb(ev);
      }
    }
    click() {
      this.dispatchEvent({ type: 'click', target: this });
    }
    remove() {}
  }

  function createPortalSandbox(customFetch = async () => ({ ok: true, json: async () => ({}) })) {
    const elements = new Map();
    const overlays = [];

    function getElement(id, tag = 'div') {
      if (!elements.has(id)) {
        const el = new SyntheticElement(id, tag);
        elements.set(id, el);
      }
      return elements.get(id);
    }

    const modalAddRest = getElement('modal-add-rest', 'div');
    modalAddRest.classList.add('overlay');
    overlays.push(modalAddRest);

    const sandbox = {
      window: {},
      document: {
        getElementById: (id) => getElement(id),
        querySelectorAll: (sel) => {
          if (sel === '.overlay') return overlays;
          return [];
        },
        addEventListener: () => {},
        createElement: (tag) => new SyntheticElement('', tag),
        body: { appendChild: () => {} },
        readyState: 'complete'
      },
      sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      location: { href: 'http://localhost/portal', pathname: '/portal', search: '', hash: '' },
      URL,
      URLSearchParams,
      setTimeout,
      clearTimeout,
      console: { log: () => {}, warn: () => {}, error: () => {} },
      fetch: (...args) => customFetch(...args)
    };
    sandbox.window = sandbox;

    const appV2Content = fs.readFileSync(APP_V2_PATH, 'utf8');
    vm.runInContext(appV2Content, vm.createContext(sandbox));

    return { sandbox, getElement };
  }

  test('Test 4.1: Static HTML Contract: #modal-add-rest contains all fields, badges, feedback, and Cancel button', () => {
    const html = fs.readFileSync(PORTAL_HTML_PATH, 'utf8');
    assert.ok(html.includes('id="modal-add-rest"'), 'Modal container must exist');
    assert.ok(html.includes('id="nr-zomato-url"'), 'nr-zomato-url input must exist');
    assert.ok(html.includes('id="nr-swiggy-url"'), 'nr-swiggy-url input must exist');
    assert.ok(html.includes('id="nr-zomato-badge"'), 'nr-zomato-badge must exist');
    assert.ok(html.includes('id="nr-swiggy-badge"'), 'nr-swiggy-badge must exist');
    assert.ok(html.includes('id="nr-zomato-feedback"'), 'nr-zomato-feedback must exist');
    assert.ok(html.includes('id="nr-swiggy-feedback"'), 'nr-swiggy-feedback must exist');
    assert.ok(html.includes('id="nr-err"'), 'nr-err container must exist');

    // Cancel button
    const cancelMatch = html.match(/<button[^>]*onclick=["']([^"']*)["'][^>]*>\s*Cancel\s*<\/button>/i);
    assert.ok(cancelMatch, 'Cancel button must exist with onclick handler');
    assert.ok(cancelMatch[1].includes('closeModal') || cancelMatch[1].includes('resetAddRestaurantModal'),
      'Cancel button onclick must call closeModal or resetAddRestaurantModal');
  });

  test('Test 4.2: resetAddRestaurantModal() resets all 11 inputs, badges, feedback, errors, and cancels pending timers', () => {
    const { sandbox, getElement } = createPortalSandbox();

    // Populate all 11 input fields
    const fields = ['nr-name', 'nr-type', 'nr-template', 'nr-tagline', 'nr-address', 'nr-phone', 'nr-oname', 'nr-oemail', 'nr-opass', 'nr-zomato-url', 'nr-swiggy-url'];
    fields.forEach(id => { getElement(id).value = 'dirty_value_' + id; });

    // Populate badges and feedback
    ['nr-zomato-badge', 'nr-swiggy-badge', 'nr-zomato-feedback', 'nr-swiggy-feedback'].forEach(id => {
      const el = getElement(id);
      el.style.display = 'block';
      el.textContent = 'Active feedback / badge';
    });

    // Populate error
    const err = getElement('nr-err');
    err.textContent = 'Validation error message';
    err.classList.remove('hidden');

    // Register active timers
    let zomatoTimerFired = false;
    let swiggyTimerFired = false;
    sandbox.linkValidationTimers['nr-zomato-url'] = setTimeout(() => { zomatoTimerFired = true; }, 500);
    sandbox.linkValidationTimers['nr-swiggy-url'] = setTimeout(() => { swiggyTimerFired = true; }, 500);

    // Call reset
    sandbox.resetAddRestaurantModal();

    // Verify all 11 fields cleared
    fields.forEach(id => {
      assert.equal(getElement(id).value, '', `Field ${id} must be reset to empty string`);
    });

    // Verify badges and feedback hidden and emptied
    ['nr-zomato-badge', 'nr-swiggy-badge', 'nr-zomato-feedback', 'nr-swiggy-feedback'].forEach(id => {
      const el = getElement(id);
      assert.equal(el.style.display, 'none', `Element ${id} display must be none`);
      assert.equal(el.textContent, '', `Element ${id} textContent must be empty`);
    });

    // Verify error cleared and hidden
    assert.equal(err.textContent, '');
    assert.ok(err.classList.contains('hidden'));

    // Wait and verify timers did not fire
    return new Promise(resolve => {
      setTimeout(() => {
        assert.equal(zomatoTimerFired, false, 'zomato debounce timer must have been canceled');
        assert.equal(swiggyTimerFired, false, 'swiggy debounce timer must have been canceled');
        resolve();
      }, 600);
    });
  });

  test('Test 4.3: closeModal("modal-add-rest") resets input values, badges, and removes .open class', () => {
    const { sandbox, getElement } = createPortalSandbox();

    const modal = getElement('modal-add-rest');
    modal.classList.add('open');

    getElement('nr-name').value = 'Stale Restaurant';
    getElement('nr-zomato-url').value = 'https://www.zomato.com/stale-session';
    const badge = getElement('nr-zomato-badge');
    badge.style.display = 'inline-block';
    badge.textContent = '✓ 30 items';

    sandbox.closeModal('modal-add-rest');

    assert.equal(modal.classList.contains('open'), false, 'Modal .open class must be removed');
    assert.equal(getElement('nr-name').value, '');
    assert.equal(getElement('nr-zomato-url').value, '');
    assert.equal(badge.style.display, 'none');
    assert.equal(badge.textContent, '');
  });

  test('Test 4.4: openModal("modal-add-rest") clears stale inputs, badges, and opens modal cleanly', () => {
    const { sandbox, getElement } = createPortalSandbox();

    const modal = getElement('modal-add-rest');
    assert.equal(modal.classList.contains('open'), false);

    // Stale state from a prior interaction
    getElement('nr-swiggy-url').value = 'https://www.swiggy.com/restaurants/stale-link';
    const badge = getElement('nr-swiggy-badge');
    badge.style.display = 'inline-block';
    badge.textContent = '⚠️ Check link';
    const feedback = getElement('nr-swiggy-feedback');
    feedback.style.display = 'block';
    feedback.textContent = 'Stale error feedback';

    sandbox.openModal('modal-add-rest');

    assert.ok(modal.classList.contains('open'), 'Modal .open class must be added');
    assert.equal(getElement('nr-swiggy-url').value, '');
    assert.equal(badge.style.display, 'none');
    assert.equal(badge.textContent, '');
    assert.equal(feedback.style.display, 'none');
    assert.equal(feedback.textContent, '');
  });

  test('Test 4.5: Cancel button and backdrop click trigger modal reset and close', () => {
    const { sandbox, getElement } = createPortalSandbox();

    const modal = getElement('modal-add-rest');
    modal.classList.add('open');
    getElement('nr-name').value = 'Cancel Test Bistro';
    getElement('nr-zomato-url').value = 'https://www.zomato.com/canceled';

    // Simulate clicking overlay backdrop directly
    modal.dispatchEvent({ type: 'click', target: modal });

    assert.equal(modal.classList.contains('open'), false, 'Modal should close on backdrop click');
    assert.equal(getElement('nr-name').value, '', 'Input should be cleared');
    assert.equal(getElement('nr-zomato-url').value, '', 'URL input should be cleared');
  });

  test('Test 4.6: Debounce timer cancellation on modal close prevents deferred validation from firing', async () => {
    let validateFetchCalled = false;
    const { sandbox, getElement } = createPortalSandbox(async (url) => {
      if (url.includes('/api/auth/validate-menu-link')) {
        validateFetchCalled = true;
        return { ok: true, json: async () => ({ valid: true, itemsCount: 20 }) };
      }
      return { ok: true, json: async () => ({}) };
    });

    sandbox.attachMenuLinkValidation('nr-zomato-url', 'nr-zomato-badge', 'nr-zomato-feedback');

    const input = getElement('nr-zomato-url');
    input.value = 'https://www.zomato.com/test-debounce';
    input.dispatchEvent({ type: 'input' });

    assert.ok(sandbox.linkValidationTimers['nr-zomato-url'], 'Debounce timer should be scheduled');

    // Close modal before debounce (600ms) expires
    sandbox.closeModal('modal-add-rest');

    await new Promise(r => setTimeout(r, 700));

    assert.equal(validateFetchCalled, false, 'Validation fetch must not be triggered after modal close');
    assert.equal(getElement('nr-zomato-badge').style.display, 'none');
  });

  test('Test 4.7: In-flight validation callbacks do not update badges or feedback when modal is closed (race condition guard)', async () => {
    let resolveValidation;
    const validationPromise = new Promise(r => { resolveValidation = r; });

    const { sandbox, getElement } = createPortalSandbox(async (url) => {
      if (url.includes('/api/auth/validate-menu-link')) {
        return validationPromise;
      }
      return { ok: true, json: async () => ({}) };
    });

    const input = getElement('nr-zomato-url');
    input.value = 'https://www.zomato.com/in-flight-test';

    // Start in-flight validation
    const valPromise = sandbox.validateMenuLinkInput('nr-zomato-url', 'nr-zomato-badge', 'nr-zomato-feedback');
    const badge = getElement('nr-zomato-badge');
    assert.equal(badge.textContent, 'Validating…');

    // While request is in-flight, admin cancels / closes the modal
    sandbox.closeModal('modal-add-rest');
    assert.equal(input.value, '');
    assert.equal(badge.style.display, 'none');

    // Response finally arrives 100ms later with valid data
    resolveValidation({
      ok: true,
      json: async () => ({ valid: true, itemsCount: 99, provider: 'zomato', restaurantName: 'Late Arrival' })
    });

    await valPromise;

    // Verify badge and feedback were NOT resurrected
    assert.equal(badge.style.display, 'none', 'Badge must remain hidden');
    assert.equal(badge.textContent, '', 'Badge text must remain empty');
    const feedback = getElement('nr-zomato-feedback');
    assert.equal(feedback.style.display, 'none', 'Feedback must remain hidden');
    assert.equal(feedback.textContent, '', 'Feedback text must remain empty');
  });

  test('Test 4.8: createRestaurant() resets modal fields and badges upon successful submission', async () => {
    const { sandbox, getElement } = createPortalSandbox(async (url, opts) => {
      if (url === '/api/admin/restaurants' && opts?.method === 'POST') {
        return {
          ok: true,
          json: async () => ({ id: 'new-rest-123', slug: 'new-rest', name: 'New Rest' })
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    // Populate required fields
    getElement('nr-name').value = 'New Rest';
    getElement('nr-type').value = 'Fine Dining';
    getElement('nr-oname').value = 'Owner';
    getElement('nr-oemail').value = 'owner@example.com';
    getElement('nr-opass').value = 'Secret123';
    getElement('nr-zomato-url').value = 'mock://zomato';
    const badge = getElement('nr-zomato-badge');
    badge.style.display = 'inline-block';
    badge.textContent = '✓ Valid';

    // Ensure loadAdmin dummy exists
    sandbox.loadAdmin = () => {};
    sandbox.toast = () => {};

    await sandbox.createRestaurant();

    assert.equal(getElement('nr-name').value, '', 'nr-name must be reset');
    assert.equal(getElement('nr-zomato-url').value, '', 'nr-zomato-url must be reset');
    assert.equal(badge.style.display, 'none', 'Badge must be hidden');
    assert.equal(badge.textContent, '', 'Badge text must be cleared');
  });
});

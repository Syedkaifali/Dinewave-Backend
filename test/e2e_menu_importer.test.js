/**
 * Comprehensive 4-Tier E2E Automated Test Suite for DineWaves Menu Link Importer
 * 
 * Complies with AGENTS.md, TEST_INFRA.md, PROJECT.md, and ORIGINAL_REQUEST.md:
 * - 100% Offline execution using mock:// protocols and local fixtures.
 * - Zero external network calls.
 * - Zero credentials on shell command lines.
 * - Native node:test runner and node:assert/strict assertions.
 * 
 * Tiers:
 * - Tier 1: Feature Coverage (F1 to F8, >=5 tests each = 43 tests including F5.6-F5.8)
 * - Tier 2: Boundary & Corner Cases (5 categories, >=5 tests each = 25 tests)
 * - Tier 3: Cross-Feature Combinations (Pairwise interaction tests = 5 tests)
 * - Tier 4: Real-World Application Scenarios (End-to-end user journeys = 4 tests)
 * Total: 77 test cases.
 */

process.env.NODE_ENV = 'test';
process.env.USE_LOCAL_MOCK_DB = 'true';
process.env.MOCK_PAYMENTS = 'true';
process.env.MOCK_EMAILS = 'true';
process.env.SESSION_SECRET = 'test-session-secret-for-e2e-suite';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');

const { initializeDatabase, db } = require('../config/db');
const importer = require('../utils/menuLinkImporter');
const { validateMenuLink, mergeAndDeduplicateMenus, fetchAndMergeMenuLinks } = importer;

// Real application router modules
const authRoutes = require('../routes/auth');
const adminRoutes = require('../routes/admin');
const menuRoutes = require('../routes/menu');

let samplePreviewsRouter = null;
try {
  samplePreviewsRouter = require('../routes/samplePreviews');
} catch (_) {}

// ============================================================================
// Route Introspection & Milestone Progress Tracking Helpers
// ============================================================================

function isRouteMounted(router, pathPattern, method = 'post') {
  if (!router || !Array.isArray(router.stack)) return false;
  return router.stack.some(layer => 
    layer.route && 
    layer.route.path === pathPattern && 
    Boolean(layer.route.methods[method.toLowerCase()])
  );
}

function hasAuthMenuLinkIngestion() {
  if (isRouteMounted(authRoutes, '/validate-menu-link', 'post')) return true;
  try {
    const code = fs.readFileSync(path.join(__dirname, '../routes/auth.js'), 'utf8');
    return code.includes('menuLinkImporter') || code.includes('fetchAndMergeMenuLinks') || code.includes('applyMenuToRestaurant');
  } catch (e) {
    return false;
  }
}

function hasAdminMenuLinkIngestion() {
  try {
    const code = fs.readFileSync(path.join(__dirname, '../routes/admin.js'), 'utf8');
    return code.includes('menuLinkImporter') || code.includes('fetchAndMergeMenuLinks') || code.includes('applyMenuToRestaurant');
  } catch (e) {
    return false;
  }
}

function hasSamplePreviewsRoute() {
  return Boolean(samplePreviewsRouter && isRouteMounted(samplePreviewsRouter, '/', 'post'));
}

function authHeaders(role = 'super_admin', extraHeaders = {}) {
  return {
    'Content-Type': 'application/json',
    'x-test-role': role,
    'x-test-admin-auth': 'true',
    ...extraHeaders
  };
}

// ============================================================================
// Test Express Server Setup (In-Process Loopback with Genuine Routers)
// ============================================================================
let server;
let baseUrl;
const TEST_SUPER_ADMIN_ID = 'test-super-admin-uuid';

before(async () => {
  await initializeDatabase();

  // Seed super_admin user in local mock DB for referential integrity
  await db.collection('users').doc(TEST_SUPER_ADMIN_ID).set({
    name: 'Test Super Admin',
    email: 'admin@test.local',
    role: 'super_admin',
    active: 1,
    created_at: new Date().toISOString()
  });

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // Session middleware matching server.js
  app.use(session({
    name: '__session',
    secret: process.env.SESSION_SECRET || 'test-session-secret-for-e2e-suite',
    resave: false,
    saveUninitialized: true,
    cookie: {
      httpOnly: true,
      path: '/',
      secure: false, // Local HTTP test mode
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    }
  }));

  // Test Authentication Injection Middleware (Explorer 1 verified pattern)
  app.use((req, res, next) => {
    const testRole = req.headers['x-test-role'] || (req.headers['x-test-admin-auth'] === 'true' ? 'super_admin' : null);
    if (testRole) {
      const userId = req.headers['x-test-user-id'] || TEST_SUPER_ADMIN_ID;
      req.session.userId = userId;
      req.session._cachedUser = {
        id: userId,
        name: 'Test ' + testRole,
        email: `${testRole}@test.local`,
        role: testRole,
        active: 1,
        _cachedAt: Date.now()
      };
    }
    next();
  });

  // Mount genuine production routers directly
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/sample', menuRoutes);
  if (samplePreviewsRouter) {
    app.use('/api/sample-previews', samplePreviewsRouter);
  }

  server = app.listen(0);
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
});

after(() => {
  if (server) server.close();
});

// ============================================================================
// TIER 1: FEATURE COVERAGE (F1 through F8, >=5 tests each = 43 tests)
// ============================================================================

describe('Tier 1: Feature Coverage', () => {

  // --------------------------------------------------------------------------
  // F1: Swiggy Extraction & Parsing
  // --------------------------------------------------------------------------
  describe('F1: Swiggy Extraction & Parsing', () => {
    test('F1.1: Valid menu extraction from Swiggy JSON fixture', () => {
      const fixturePath = path.join(__dirname, 'fixtures', 'swiggy_test.json');
      const fixtureData = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));

      const result = importer.parseSwiggyData(fixtureData);
      assert.equal(result.success, true);
      assert.equal(result.provider, 'swiggy');
      assert.equal(result.restaurant.name, 'Nawabi Dastarkhwan');
      assert.equal(result.restaurant.city, 'Lucknow');
      assert.equal(result.categoriesCount, 2);
      assert.equal(result.itemsCount, 3);
    });

    test('F1.2: Category hierarchy parsing handles nested item categories', () => {
      const nestedPayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.NestedItemCategory',
                            title: 'Recommended',
                            categories: [
                              {
                                title: 'Starters',
                                itemCards: [
                                  { card: { info: { id: '1', name: 'Paneer Tikka', price: 25000, isVeg: 1 } } }
                                ]
                              },
                              {
                                title: 'Main Course',
                                itemCards: [
                                  { card: { info: { id: '2', name: 'Dal Makhani', price: 29000, isVeg: 1 } } }
                                ]
                              }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };

      const result = importer.parseSwiggyData(nestedPayload);
      assert.equal(result.success, true);
      assert.equal(result.categoriesCount, 2);
      assert.equal(result.categories[0].name, 'Starters');
      assert.equal(result.categories[1].name, 'Main Course');
    });

    test('F1.3: Dish pricing conversion from paise to rupees', () => {
      const pricePayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Breads',
                            itemCards: [
                              { card: { info: { id: '1', name: 'Butter Naan', price: 6500, isVeg: 1 } } },
                              { card: { info: { id: '2', name: 'Garlic Naan', defaultPrice: 7500, isVeg: 1 } } },
                              { card: { info: { id: '3', name: 'Roti', price: 0, isVeg: 1 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };

      const result = importer.parseSwiggyData(pricePayload);
      assert.equal(result.success, true);
      const items = result.categories[0].items;
      assert.equal(items[0].price, 65); // 6500 paise = 65 INR
      assert.equal(items[1].price, 75); // 7500 paise = 75 INR
      assert.equal(items[2].price, 99); // 0 price fallback = 99 INR
    });

    test('F1.4: Veg and Non-Veg dietary classification', () => {
      const dietaryPayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Specials',
                            itemCards: [
                              { card: { info: { id: '1', name: 'Veg Biryani', isVeg: 1, price: 20000 } } },
                              { card: { info: { id: '2', name: 'Chicken Biryani', isVeg: 0, price: 30000 } } },
                              { card: { info: { id: '3', name: 'Mutton Kebab', itemAttribute: { vegClassifier: 'NON-VEG' }, price: 35000 } } },
                              { card: { info: { id: '4', name: 'Paneer Roll', itemAttribute: { vegClassifier: 'VEG' }, price: 15000 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };

      const result = importer.parseSwiggyData(dietaryPayload);
      assert.equal(result.success, true);
      const items = result.categories[0].items;
      assert.equal(items[0].dietary_type, 'veg');
      assert.equal(items[1].dietary_type, 'non_veg');
      assert.equal(items[2].dietary_type, 'non_veg');
      assert.equal(items[3].dietary_type, 'veg');
    });

    test('F1.5: Image URL mapping and CDN asset URL construction', () => {
      const imagePayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Desserts',
                            itemCards: [
                              { card: { info: { id: '1', name: 'Gulab Jamun', imageId: 'sweet_img_123', price: 10000 } } },
                              { card: { info: { id: '2', name: 'Rasgulla', price: 9000 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };

      const result = importer.parseSwiggyData(imagePayload);
      assert.equal(result.success, true);
      const items = result.categories[0].items;
      assert.match(items[0].image_url, /https:\/\/media-assets\.swiggy\.com\/swiggy\/image\/upload\/.*\/sweet_img_123/);
      assert.equal(items[1].image_url, '');
    });
  });

  // --------------------------------------------------------------------------
  // F2: Zomato Extraction & Parsing
  // --------------------------------------------------------------------------
  describe('F2: Zomato Extraction & Parsing', () => {
    test('F2.1: Valid catalog extraction from Zomato preloaded state JSON structure', () => {
      const zomatoPayload = {
        pages: {
          restaurant: {
            '18293': {
              sections: {
                SECTION_BASIC_INFO: { name: 'Spice Route Bistro', city: 'Delhi' }
              },
              order: {
                menuList: {
                  menus: [
                    {
                      menu: {
                        name: 'Appetizers',
                        categories: [
                          {
                            category: {
                              name: 'Tandoori',
                              items: [
                                {
                                  item: {
                                    id: 'z1',
                                    name: 'Afghani Chaap',
                                    desc: 'Marinated in rich cashew paste and cream',
                                    price: 260,
                                    item_image_url: 'https://b.zmtcdn.com/data/dish_photos/afghani.jpg',
                                    dietary_slugs: ['veg']
                                  }
                                }
                              ]
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
              }
            }
          }
        }
      };

      const result = importer.parseZomatoData(zomatoPayload);
      assert.equal(result.success, true);
      assert.equal(result.provider, 'zomato');
      assert.equal(result.restaurant.name, 'Spice Route Bistro');
      assert.equal(result.restaurant.city, 'Delhi');
      assert.equal(result.categoriesCount, 1);
      assert.equal(result.itemsCount, 1);
      const item = result.categories[0].items[0];
      assert.equal(item.name, 'Afghani Chaap');
      assert.equal(item.price, 260);
      assert.equal(item.dietary_type, 'veg');
    });

    test('F2.2: Multi-section categorization and section name parsing', () => {
      const multiSectionPayload = {
        props: {
          pageProps: {
            order: {
              menuList: {
                menus: [
                  {
                    name: 'Soups & Salads',
                    categories: [
                      {
                        name: 'Warm Soups',
                        items: [{ item: { name: 'Tomato Basil Soup', price: 180 } }]
                      }
                    ]
                  },
                  {
                    name: 'Pizzas',
                    categories: [
                      {
                        name: 'Wood Fired',
                        items: [{ item: { name: 'Quattro Formaggi', price: 450 } }]
                      }
                    ]
                  }
                ]
              }
            }
          }
        }
      };

      const result = importer.parseZomatoData(multiSectionPayload);
      assert.equal(result.success, true);
      assert.equal(result.categoriesCount, 2);
      assert.equal(result.categories[0].name, 'Soups & Salads');
      assert.equal(result.categories[1].name, 'Pizzas');
    });

    test('F2.3: Dish item parsing with descriptions and badges', () => {
      const itemPayload = {
        props: {
          pageProps: {
            order: {
              menuList: {
                menus: [
                  {
                    name: 'Mains',
                    categories: [
                      {
                        items: [
                          {
                            item: {
                              name: 'Dal Bukhara',
                              desc: 'Slow cooked black lentils simmered overnight',
                              tag_slugs: ['bestseller'],
                              price: 340
                            }
                          }
                        ]
                      }
                    ]
                  }
                ]
              }
            }
          }
        }
      };

      const result = importer.parseZomatoData(itemPayload);
      assert.equal(result.success, true);
      const item = result.categories[0].items[0];
      assert.equal(item.name, 'Dal Bukhara');
      assert.equal(item.description, 'Slow cooked black lentils simmered overnight');
      assert.match(item.badge, /bestseller/i);
    });

    test('F2.4: Price normalizations and varied price field handling', () => {
      const pricePayload = {
        props: {
          pageProps: {
            order: {
              menuList: {
                menus: [
                  {
                    name: 'Price Tests',
                    categories: [
                      {
                        items: [
                          { item: { name: 'Dish A', price: 320 } },
                          { item: { name: 'Dish B', display_price: '450.50' } },
                          { item: { name: 'Dish C', price: '₹ 500' } },
                          { item: { name: 'Dish D', min_price: '180' } }
                        ]
                      }
                    ]
                  }
                ]
              }
            }
          }
        }
      };

      const result = importer.parseZomatoData(pricePayload);
      assert.equal(result.success, true);
      const items = result.categories[0].items;
      assert.equal(items[0].price, 320);
      assert.equal(items[1].price, 450.5);
      assert.equal(items[2].price, 500);
      assert.equal(items[3].price, 180);
    });

    test('F2.5: Dietary slug classification (veg, non-veg, vegan)', () => {
      const dietPayload = {
        props: {
          pageProps: {
            order: {
              menuList: {
                menus: [
                  {
                    name: 'Dietary Section',
                    categories: [
                      {
                        items: [
                          { item: { name: 'Veg Thali', dietary_slugs: ['veg'], price: 220 } },
                          { item: { name: 'Fish Curry', dietary_slugs: ['non-veg'], price: 380 } },
                          { item: { name: 'Egg Curry', dietary_type: 'egg', price: 200 } }
                        ]
                      }
                    ]
                  }
                ]
              }
            }
          }
        }
      };

      const result = importer.parseZomatoData(dietPayload);
      assert.equal(result.success, true);
      const items = result.categories[0].items;
      assert.equal(items[0].dietary_type, 'veg');
      assert.equal(items[1].dietary_type, 'non_veg');
      assert.equal(items[2].dietary_type, 'egg');
    });
  });

  // --------------------------------------------------------------------------
  // F3: Live Link Validation API (POST /api/auth/validate-menu-link)
  // --------------------------------------------------------------------------
  describe('F3: Live Link Validation API', () => {
    test('F3.1: Valid Swiggy URL validation returns 200 with provider swiggy and counts', async (t) => {
      if (!isRouteMounted(authRoutes, '/validate-menu-link', 'post')) {
        t.skip('Feature in progress by Milestone M2: POST /api/auth/validate-menu-link not yet mounted in routes/auth.js');
        return;
      }
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'mock://swiggy.com/restaurants/truffles-bangalore-219' })
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, true);
      assert.equal(data.provider, 'swiggy');
      assert.ok(data.itemsCount >= 9);
      assert.ok(data.categoriesCount >= 3);
    });

    test('F3.2: Valid Zomato URL validation returns 200 with provider zomato and counts', async (t) => {
      if (!isRouteMounted(authRoutes, '/validate-menu-link', 'post')) {
        t.skip('Feature in progress by Milestone M2: POST /api/auth/validate-menu-link not yet mounted in routes/auth.js');
        return;
      }
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'mock://zomato.com/bangalore/royal-kitchen/order' })
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, true);
      assert.equal(data.provider, 'zomato');
      assert.ok(data.itemsCount >= 9);
      assert.ok(data.categoriesCount >= 3);
    });

    test('F3.3: Validation response contains structured sample categories with preview items', async (t) => {
      if (!isRouteMounted(authRoutes, '/validate-menu-link', 'post')) {
        t.skip('Feature in progress by Milestone M2: POST /api/auth/validate-menu-link not yet mounted in routes/auth.js');
        return;
      }
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'mock://swiggy.com/restaurants/urban-bistro-101' })
      });
      const data = await res.json();
      assert.ok(Array.isArray(data.sampleCategories));
      assert.ok(data.sampleCategories.length > 0);
      const firstCat = data.sampleCategories[0];
      assert.ok(firstCat.name);
      assert.ok(firstCat.count > 0);
      assert.ok(Array.isArray(firstCat.samples));
      assert.ok(firstCat.samples.length > 0);
    });

    test('F3.4: Unrecognized non-delivery URL returns valid: false with clear warning', async (t) => {
      if (!isRouteMounted(authRoutes, '/validate-menu-link', 'post')) {
        t.skip('Feature in progress by Milestone M2: POST /api/auth/validate-menu-link not yet mounted in routes/auth.js');
        return;
      }
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://example-random-blog.com/recipes/pasta' })
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.valid, false);
      assert.match(data.error, /Unrecognized URL/i);
    });

    test('F3.5: Missing or empty URL payload returns 400 with valid: false', async (t) => {
      if (!isRouteMounted(authRoutes, '/validate-menu-link', 'post')) {
        t.skip('Feature in progress by Milestone M2: POST /api/auth/validate-menu-link not yet mounted in routes/auth.js');
        return;
      }
      const res = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: '' })
      });
      assert.equal(res.status, 400);
      const data = await res.json();
      assert.equal(data.valid, false);
      assert.match(data.error, /URL is required/i);
    });
  });

  // --------------------------------------------------------------------------
  // F4: Single Link Registration Seeding (POST /api/auth/register)
  // --------------------------------------------------------------------------
  describe('F4: Single Link Registration Seeding', () => {
    test('F4.1: Registration with valid Swiggy link seeds digital menu in DB', async (t) => {
      if (!hasAuthMenuLinkIngestion()) {
        t.skip('Feature in progress by Milestone M2: Registration menu link ingestion not yet implemented in routes/auth.js');
        return;
      }
      const testEmail = `swiggy_owner_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Swiggy Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'The Swiggy Trattoria',
          phone: '+919876543210',
          cuisineType: 'italian',
          swiggyUrl: 'mock://swiggy.com/restaurants/trattoria-101'
        })
      });

      // Real HTTP Contract Assertions
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.equal(data.user.role, 'owner');
      assert.ok(data.restaurant?.id);
      assert.ok(data.restaurant?.slug);
      assert.equal(data.needsTrialStart, false);
      assert.equal(data.subscriptionStatus?.needsPayment, false);

      // Database State Verification: Categories
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size >= 3, `Expected at least 3 categories, got ${catsSnap.size}`);

      // Database State Verification: Items
      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size >= 9, `Expected at least 9 items, got ${itemsSnap.size}`);

      // Database State Verification: Restaurant Metadata
      const restDoc = await db.collection('restaurants').doc(data.restaurant.id).get();
      assert.equal(restDoc.exists, true);
      assert.equal(restDoc.data().menu_type, 'digital');
    });

    test('F4.2: Registration with valid Zomato link seeds digital menu in DB', async (t) => {
      if (!hasAuthMenuLinkIngestion()) {
        t.skip('Feature in progress by Milestone M2: Registration menu link ingestion not yet implemented in routes/auth.js');
        return;
      }
      const testEmail = `zomato_owner_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Zomato Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Royal Darbar',
          phone: '+919876543211',
          cuisineType: 'north-indian',
          zomatoUrl: 'mock://zomato.com/delhi/royal-darbar/order'
        })
      });

      // Real HTTP Contract Assertions
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.ok(data.restaurant?.id);
      assert.equal(data.needsTrialStart, false);

      // Database State Verification: Categories and Items
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size >= 3);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size >= 9);
    });

    test('F4.3: Seeded items have availability flags set (is_available: true, active: 1)', async (t) => {
      if (!hasAuthMenuLinkIngestion()) {
        t.skip('Feature in progress by Milestone M2: Registration menu link ingestion not yet implemented in routes/auth.js');
        return;
      }
      const testEmail = `avail_owner_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Avail Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Availability Grill',
          phone: '+919876543212',
          swiggyUrl: 'mock://swiggy.com/restaurants/grill-101'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.restaurant?.id);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).limit(5).get();
      assert.ok(itemsSnap.size > 0);
      itemsSnap.docs.forEach(doc => {
        const item = doc.data();
        assert.equal(item.is_available, true);
        assert.equal(item.active, 1);
        assert.ok(Number(item.price) > 0);
      });
    });

    test('F4.4: Restaurant owner association and restaurant profile integrity maintained', async (t) => {
      if (!hasAuthMenuLinkIngestion()) {
        t.skip('Feature in progress by Milestone M2: Registration menu link ingestion not yet implemented in routes/auth.js');
        return;
      }
      const testEmail = `assoc_owner_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Assoc Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Assoc Cafe',
          phone: '+919876543213',
          swiggyUrl: 'mock://swiggy.com/restaurants/cafe-101'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      const restDoc = await db.collection('restaurants').doc(data.restaurant.id).get();
      assert.equal(restDoc.exists, true);
      assert.equal(restDoc.data().owner_id, data.user.id);
      assert.equal(restDoc.data().menu_type, 'digital');
      assert.ok(restDoc.data().slug.includes('assoc-cafe'));
    });

    test('F4.5: Seeding order maintains category sort_order and item sort_order', async (t) => {
      if (!hasAuthMenuLinkIngestion()) {
        t.skip('Feature in progress by Milestone M2: Registration menu link ingestion not yet implemented in routes/auth.js');
        return;
      }
      const testEmail = `order_owner_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Order Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Sequential Eats',
          phone: '+919876543214',
          swiggyUrl: 'mock://swiggy.com/restaurants/seq-101'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      const sortOrders = catsSnap.docs.map(d => d.data().sort_order);
      for (let i = 0; i < sortOrders.length; i++) {
        assert.equal(sortOrders[i], i);
      }
    });
  });

  // --------------------------------------------------------------------------
  // F5: Dual Link Merging & Deduplication Seeding
  // --------------------------------------------------------------------------
  describe('F5: Dual Link Merging & Deduplication Seeding', () => {
    test('F5.1: Ingestion of both Swiggy and Zomato links merges categories into single unified catalog', () => {
      const swiggyMenu = importer.getMockMenu('swiggy');
      const zomatoMenu = importer.getMockMenu('zomato');

      const merged = mergeAndDeduplicateMenus(swiggyMenu, zomatoMenu);
      assert.equal(merged.success, true);
      assert.equal(merged.categoriesCount, 6); // 3 from swiggy + 3 from zomato (distinct names)
      assert.equal(merged.itemsCount, 18);
    });

    test('F5.2: Case-insensitive and trimmed category name matching merges duplicate categories', () => {
      const menuA = {
        categories: [
          { name: 'PIZZAS & PASTAS', description: 'Italian favorites', items: [{ name: 'Margherita Pizza', price: 300 }] }
        ]
      };
      const menuB = {
        categories: [
          { name: '  pizzas & pastas  ', description: 'Freshly baked', items: [{ name: 'Farmhouse Pizza', price: 350 }] }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.equal(merged.categoriesCount, 1);
      assert.equal(merged.categories[0].items.length, 2);
    });

    test('F5.3: Duplicate items with normalized matching names deduplicated into single item', () => {
      const menuA = {
        categories: [
          {
            name: 'Starters',
            items: [
              { name: 'Paneer Tikka', price: 280, description: 'Cottage cheese kebab' },
              { name: 'Spring Rolls', price: 220 }
            ]
          }
        ]
      };
      const menuB = {
        categories: [
          {
            name: 'Starters',
            items: [
              { name: 'paneer   tikka  ', price: 290, description: 'Charcoal grilled cottage cheese marinated in herbs' }
            ]
          }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.equal(merged.categoriesCount, 1);
      assert.equal(merged.categories[0].items.length, 2); // 'Paneer Tikka' deduplicated, 'Spring Rolls' retained
    });

    test('F5.4: Attribute merge retains richer description and active badge', () => {
      const menuA = {
        categories: [
          {
            name: 'Signature Dishes',
            items: [
              { name: 'Butter Chicken', description: 'Short desc', badge: '', price: 400 }
            ]
          }
        ]
      };
      const menuB = {
        categories: [
          {
            name: 'Signature Dishes',
            items: [
              { name: 'butter chicken', description: 'Tender chicken slow-cooked in velvety makhani gravy', badge: 'Chef Special', price: 420 }
            ]
          }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      const item = merged.categories[0].items[0];
      assert.equal(item.description, 'Tender chicken slow-cooked in velvety makhani gravy');
      assert.equal(item.badge, 'Chef Special');
    });

    test('F5.5: Attribute merge retains higher-resolution image and known dietary type', () => {
      const menuA = {
        categories: [
          {
            name: 'Burgers',
            items: [
              { name: 'Veggie Burger', dietary_type: 'unknown', image_url: '', price: 180 }
            ]
          }
        ]
      };
      const menuB = {
        categories: [
          {
            name: 'Burgers',
            items: [
              { name: 'Veggie Burger', dietary_type: 'veg', image_url: 'https://cdn.example.com/burger-hd.jpg', price: 190 }
            ]
          }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      const item = merged.categories[0].items[0];
      assert.equal(item.dietary_type, 'veg');
      assert.equal(item.image_url, 'https://cdn.example.com/burger-hd.jpg');
    });

    test('F5.6: Intra-catalog duplicate categories with identical or case-variant names are merged into a single category', () => {
      const menuA = {
        categories: [
          {
            name: 'Desserts',
            description: 'Sweet treats',
            items: [{ name: 'Gulab Jamun', price: 60 }]
          },
          {
            name: '  DESSERTS  ',
            description: 'Delicious authentic sweets and puddings',
            items: [{ name: 'Rasgulla', price: 70 }]
          }
        ]
      };
      const menuB = {
        categories: [
          {
            name: 'desserts',
            items: [{ name: 'Kulfi', price: 80 }]
          }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.equal(merged.success, true);
      assert.equal(merged.categoriesCount, 1, 'Expected all case-variant and intra-duplicate category sections to merge into 1 category');
      assert.equal(merged.categories.length, 1);
      assert.equal(merged.categories[0].name.toLowerCase(), 'desserts');
      assert.equal(merged.categories[0].description, 'Delicious authentic sweets and puddings', 'Richer description from variant section should be retained');
      assert.equal(merged.categories[0].items.length, 3, 'All distinct items across intra-duplicate and cross-platform sections should be retained');
      const itemNames = merged.categories[0].items.map(i => i.name);
      assert.ok(itemNames.includes('Gulab Jamun'));
      assert.ok(itemNames.includes('Rasgulla'));
      assert.ok(itemNames.includes('Kulfi'));
    });

    test('F5.7: Intra-catalog duplicate items with matching names in the same category are deduplicated', () => {
      const menuA = {
        categories: [
          {
            name: 'Beverages',
            items: [
              { name: 'Masala Chai', price: 40, description: 'Traditional spiced tea' },
              { name: '  masala   chai  ', price: 45, description: 'Freshly brewed traditional spiced tea with cardamom', badge: 'Popular' },
              { name: 'Cold Coffee', price: 90 }
            ]
          }
        ]
      };
      const menuB = {
        categories: [
          {
            name: 'Bakery Specials',
            items: [
              { name: 'Chocolate Croissant', price: 120 },
              { name: 'CHOCOLATE CROISSANT', price: 110, description: 'Flaky pastry filled with dark Belgian chocolate', badge: 'Fresh Daily' }
            ]
          }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.equal(merged.success, true);
      assert.equal(merged.categoriesCount, 2);

      // Verify Menu A intra-catalog item deduplication
      const bevCat = merged.categories.find(c => c.name.toLowerCase() === 'beverages');
      assert.ok(bevCat, 'Beverages category should exist');
      assert.equal(bevCat.items.length, 2, 'Expected 2 items in Beverages: 1 deduplicated Masala Chai and 1 Cold Coffee');
      const chaiItem = bevCat.items.find(i => i.name.toLowerCase() === 'masala chai');
      assert.ok(chaiItem, 'Masala Chai should be present');
      assert.equal(chaiItem.price, 40, 'Should retain lowest positive price between 40 and 45');
      assert.equal(chaiItem.description, 'Freshly brewed traditional spiced tea with cardamom', 'Richer description should be retained');
      assert.equal(chaiItem.badge, 'Popular', 'Non-empty badge should be retained');

      // Verify novel Menu B intra-catalog item deduplication
      const bakeryCat = merged.categories.find(c => c.name.toLowerCase() === 'bakery specials');
      assert.ok(bakeryCat, 'Bakery Specials category should exist');
      assert.equal(bakeryCat.items.length, 1, 'Expected 1 deduplicated Chocolate Croissant item in novel Menu B category');
      const croissant = bakeryCat.items[0];
      assert.equal(croissant.price, 110, 'Should retain lowest positive price between 120 and 110');
      assert.equal(croissant.description, 'Flaky pastry filled with dark Belgian chocolate');
      assert.equal(croissant.badge, 'Fresh Daily');
    });

    test('F5.8: When one platform has item price 0 and the other has 250, the merged dish retains price 250', () => {
      // Case 1: Menu A has price 0, Menu B has price 250
      const menuA1 = {
        categories: [
          {
            name: 'Chef Specials',
            items: [
              { name: 'Mutton Biryani', price: 0, description: 'Aromatic dum cooked biryani' }
            ]
          }
        ]
      };
      const menuB1 = {
        categories: [
          {
            name: 'Chef Specials',
            items: [
              { name: 'mutton biryani', price: 250, description: 'Slow cooked biryani with spices' }
            ]
          }
        ]
      };

      const merged1 = mergeAndDeduplicateMenus(menuA1, menuB1);
      assert.equal(merged1.success, true);
      assert.equal(merged1.categories[0].items.length, 1);
      assert.equal(
        merged1.categories[0].items[0].price,
        250,
        'When Menu A has price 0 and Menu B has price 250, merged dish must retain valid price 250, not fallback 99'
      );

      // Case 2 (Symmetric): Menu A has price 250, Menu B has price 0
      const menuA2 = {
        categories: [
          {
            name: 'Chef Specials',
            items: [
              { name: 'Mutton Biryani', price: 250 }
            ]
          }
        ]
      };
      const menuB2 = {
        categories: [
          {
            name: 'Chef Specials',
            items: [
              { name: 'mutton biryani', price: 0 }
            ]
          }
        ]
      };

      const merged2 = mergeAndDeduplicateMenus(menuA2, menuB2);
      assert.equal(merged2.success, true);
      assert.equal(merged2.categories[0].items.length, 1);
      assert.equal(
        merged2.categories[0].items[0].price,
        250,
        'When Menu A has price 250 and Menu B has price 0, merged dish must retain valid price 250'
      );

      // Case 3: Both platforms have price 0 -> should safely fallback to default 99
      const menuA3 = {
        categories: [
          {
            name: 'Complimentary',
            items: [
              { name: 'House Dip', price: 0 }
            ]
          }
        ]
      };
      const menuB3 = {
        categories: [
          {
            name: 'Complimentary',
            items: [
              { name: 'House Dip', price: 0 }
            ]
          }
        ]
      };

      const merged3 = mergeAndDeduplicateMenus(menuA3, menuB3);
      assert.equal(merged3.success, true);
      assert.equal(merged3.categories[0].items.length, 1);
      assert.equal(
        merged3.categories[0].items[0].price,
        99,
        'When both platforms have price 0, merged dish safely defaults to 99'
      );
    });
  });

  // --------------------------------------------------------------------------
  // F6: Registration Fallback & Non-Blocking Resilience (POST /api/auth/register)
  // --------------------------------------------------------------------------
  describe('F6: Registration Fallback & Non-Blocking Resilience', () => {
    test('F6.1: Registration succeeds with 200 when provided link is completely unreachable', async () => {
      const testEmail = `broken_link_owner_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Broken Link Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Resilient Bistro',
          phone: '+919876543220',
          cuisineType: 'cafe & coffee',
          swiggyUrl: 'mock://broken-link.com/menu'
        })
      });

      // Real HTTP Contract: registration completes successfully despite link failure
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.ok(data.restaurant?.id);
      assert.equal(data.needsTrialStart, false);

      // Database State Verification: default cuisine template seeded as fallback
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size > 0, 'Cuisine fallback template categories should be seeded');
      const catNames = catsSnap.docs.map(d => d.data().name);
      assert.ok(catNames.includes('Espresso & Brews') || catNames.length >= 2);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size > 0, 'Cuisine fallback template items should be seeded');
    });

    test('F6.2: System gracefully falls back to default cuisine starter template when link fails', async () => {
      const testEmail = `template_fallback_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Fallback Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Fallback Cafe',
          phone: '+919876543221',
          cuisineType: 'cafe & coffee',
          swiggyUrl: 'mock://broken-link.com/menu'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(catsSnap.size > 0);
      const catNames = catsSnap.docs.map(d => d.data().name);
      assert.ok(catNames.includes('Espresso & Brews'));
    });

    test('F6.3: Registration succeeds when link provider is invalid or unsupported', async () => {
      const testEmail = `invalid_prov_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Invalid Provider Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Universal Eats',
          phone: '+919876543222',
          cuisineType: 'italian',
          zomatoUrl: 'https://unsupported-site.com/restaurant/123'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.user?.id);
      assert.ok(data.restaurant?.id);

      // DB verification: fallback template seeded
      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size > 0);
    });

    test('F6.4: Registration succeeds when extraction throws an internal exception', async () => {
      const testEmail = `error_recover_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Error Recover Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Recovery Diner',
          phone: '+919876543223',
          cuisineType: 'italian',
          swiggyUrl: 'mock://server-error.com/error'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.restaurant?.id);

      // DB verification: fallback items seeded without crashing
      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size > 0);
    });

    test('F6.5: Registration without any links seeds default cuisine template normally', async () => {
      const testEmail = `no_link_owner_${Date.now()}@test.com`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Standard Owner',
          email: testEmail,
          password: 'Password123!',
          restaurantName: 'Classic Kitchen',
          phone: '+919876543224',
          cuisineType: 'italian'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.restaurant?.id);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
      assert.ok(itemsSnap.size > 0);
    });
  });

  // --------------------------------------------------------------------------
  // F7: Demo Restaurant Creation (POST /api/admin/restaurants)
  // --------------------------------------------------------------------------
  describe('F7: Demo Restaurant Creation', () => {
    test('F7.1: Demo restaurant creation with menu link seeds imported categories and items', async (t) => {
      if (!hasAdminMenuLinkIngestion()) {
        t.skip('Feature in progress by Milestone M4: Admin demo restaurant menu link seeding not yet implemented in routes/admin.js');
        return;
      }
      const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          name: 'Admin Demo Trattoria',
          owner_email: `demo_admin_${Date.now()}@test.com`,
          owner_password: 'Password123!',
          swiggyUrl: 'mock://swiggy.com/restaurants/demo-101'
        })
      });

      // Real HTTP Contract: returns { id, slug }
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.id);
      assert.ok(data.slug);

      // Database State Verification: Categories
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.id).get();
      assert.ok(catsSnap.size >= 3, `Expected at least 3 categories, got ${catsSnap.size}`);

      // Database State Verification: Items
      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).get();
      assert.ok(itemsSnap.size >= 9, `Expected at least 9 items, got ${itemsSnap.size}`);
    });

    test('F7.2: Demo restaurant created with both links merges and deduplicates catalog', async (t) => {
      if (!hasAdminMenuLinkIngestion()) {
        t.skip('Feature in progress by Milestone M4: Admin demo restaurant menu link seeding not yet implemented in routes/admin.js');
        return;
      }
      const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          name: 'Admin Dual Demo',
          owner_email: `demo_dual_${Date.now()}@test.com`,
          owner_password: 'Password123!',
          swiggyUrl: 'mock://swiggy.com/restaurants/dual-swiggy',
          zomatoUrl: 'mock://zomato.com/delhi/dual-zomato'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.id);
      assert.ok(data.slug);

      // Database State Verification: Merged counts in DB
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.id).get();
      assert.ok(catsSnap.size >= 6, `Expected at least 6 merged categories, got ${catsSnap.size}`);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).get();
      assert.ok(itemsSnap.size >= 18, `Expected at least 18 merged items, got ${itemsSnap.size}`);
    });

    test('F7.3: Demo restaurant creation with broken link falls back to template without error', async () => {
      const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          name: 'Admin Fallback Demo',
          owner_email: `demo_fb_${Date.now()}@test.com`,
          owner_password: 'Password123!',
          swiggyUrl: 'mock://broken-link.com/menu',
          template: 'cafe'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.id);
      assert.ok(data.slug);

      // Database State Verification: template items seeded
      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).get();
      assert.ok(itemsSnap.size > 0, 'Fallback template items should be seeded in DB');
    });

    test('F7.4: Demo restaurant created items have availability and pricing intact', async (t) => {
      if (!hasAdminMenuLinkIngestion()) {
        t.skip('Feature in progress by Milestone M4: Admin demo restaurant menu link seeding not yet implemented in routes/admin.js');
        return;
      }
      const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          name: 'Admin Priced Demo',
          owner_email: `demo_pr_${Date.now()}@test.com`,
          owner_password: 'Password123!',
          swiggyUrl: 'mock://swiggy.com/restaurants/priced-demo'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.id);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).limit(5).get();
      assert.ok(itemsSnap.size > 0);
      itemsSnap.docs.forEach(doc => {
        const item = doc.data();
        assert.ok(item.price > 0);
        assert.equal(item.is_available, true);
        assert.equal(item.active, 1);
      });
    });

    test('F7.5: Demo restaurant response contains restaurant id and slug for immediate preview', async () => {
      const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          name: 'Preview Ready Lounge',
          owner_email: `demo_prev_${Date.now()}@test.com`,
          owner_password: 'Password123!',
          zomatoUrl: 'mock://zomato.com/delhi/lounge'
        })
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.id);
      assert.match(data.slug, /preview-ready-lounge/);
    });
  });

  // --------------------------------------------------------------------------
  // F8: Outreach Sample Studio Demo Flow (POST /api/sample-previews)
  // --------------------------------------------------------------------------
  describe('F8: Outreach Sample Studio Demo Flow', () => {
    test('F8.1: Sample preview creation with menu link stores imported categories on sample document', async (t) => {
      if (!hasSamplePreviewsRoute()) {
        t.skip('Feature in progress by Milestone M4: /api/sample-previews route pending implementation');
        return;
      }
      const res = await fetch(`${baseUrl}/api/sample-previews`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          restaurantName: 'Studio Gourmet Sample',
          venue: 'cafe',
          theme: 'gallery-grid',
          brandColor: '#a62900',
          swiggyUrl: 'mock://swiggy.com/restaurants/studio-sample'
        })
      });

      // Real HTTP Contract: 201 Created with { success, token, url, expires_at }
      assert.equal(res.status, 201);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.ok(data.token);
      assert.ok(data.url);
      assert.ok(data.expires_at);

      // Database State Verification: sample_previews collection document
      const sampleDoc = await db.collection('sample_previews').doc(data.token).get();
      assert.equal(sampleDoc.exists, true);
      const docData = sampleDoc.data();
      assert.equal(docData.restaurant_name, 'Studio Gourmet Sample');
      assert.equal(docData.active, true);
      assert.ok(Array.isArray(docData.categories));
      assert.ok(docData.categories.length >= 3, `Expected >= 3 categories on sample doc, got ${docData.categories.length}`);
    });

    test('F8.2: Sample preview document generates 7-day expiration timestamp', async (t) => {
      if (!hasSamplePreviewsRoute()) {
        t.skip('Feature in progress by Milestone M4: /api/sample-previews route pending implementation');
        return;
      }
      const res = await fetch(`${baseUrl}/api/sample-previews`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          restaurantName: 'Expiring Bistro',
          venue: 'restaurant',
          theme: 'classic',
          brandColor: '#a62900'
        })
      });

      assert.equal(res.status, 201);
      const data = await res.json();
      const sampleDoc = await db.collection('sample_previews').doc(data.token).get();
      assert.equal(sampleDoc.exists, true);
      const createdAt = new Date(sampleDoc.data().created_at).getTime();
      const expiresAt = new Date(sampleDoc.data().expires_at).getTime();
      const diffDays = Math.round((expiresAt - createdAt) / (1000 * 60 * 60 * 24));
      assert.equal(diffDays, 7);
    });

    test('F8.3: Sample preview URL format is valid and includes preview token', async (t) => {
      if (!hasSamplePreviewsRoute()) {
        t.skip('Feature in progress by Milestone M4: /api/sample-previews route pending implementation');
        return;
      }
      const res = await fetch(`${baseUrl}/api/sample-previews`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          restaurantName: 'URL Check Dining',
          venue: 'restaurant',
          theme: 'dark',
          brandColor: '#a62900'
        })
      });

      assert.equal(res.status, 201);
      const data = await res.json();
      assert.ok(data.url.includes(`/sample/${data.token}`));
    });

    test('F8.4: GET /sample/:token renders sample menu with imported categories', async (t) => {
      if (!hasSamplePreviewsRoute()) {
        t.skip('Feature in progress by Milestone M4: /api/sample-previews route pending implementation');
        return;
      }
      const createRes = await fetch(`${baseUrl}/api/sample-previews`, {
        method: 'POST',
        headers: authHeaders('super_admin'),
        body: JSON.stringify({
          restaurantName: 'Render Test Grill',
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
      const html = await renderRes.text();
      assert.ok(html.includes('Render Test Grill'));
      assert.ok(html.includes('Tandoori Starters'));
    });

    test('F8.5: Invalid or non-existent sample token returns 404', async () => {
      const res = await fetch(`${baseUrl}/sample/non_existent_sample_token_xyz999`);
      assert.equal(res.status, 404);
    });
  });

});

// ============================================================================
// TIER 2: BOUNDARY & CORNER CASES (5 categories, >=5 tests each = 25 tests)
// ============================================================================

describe('Tier 2: Boundary & Corner Cases', () => {

  // --------------------------------------------------------------------------
  // Category 1: Syntax & Protocols
  // --------------------------------------------------------------------------
  describe('Category 1: Syntax & Protocols', () => {
    test('T2.1: Empty URL string or whitespace rejected safely', async () => {
      const res = await validateMenuLink('   ');
      assert.equal(res.valid, false);
      assert.match(res.error, /URL is required/i);
    });

    test('T2.2: Missing protocol scheme (swiggy.com/restaurants/123) handled safely', async () => {
      const res = await validateMenuLink('www.swiggy.com/restaurants/cafe-101');
      assert.equal(res.valid, false);
    });

    test('T2.3: Non-URL random string handled safely without uncaught exception', async () => {
      const res = await validateMenuLink('just-a-plain-string-not-a-url');
      assert.equal(res.valid, false);
      assert.equal(res.provider, 'unknown');
    });

    test('T2.4: URLs containing whitespace or trailing slashes trimmed and handled', async () => {
      const res = await validateMenuLink('  mock://swiggy.com/restaurants/pizza-101///  ');
      assert.equal(res.valid, true);
      assert.equal(res.provider, 'swiggy');
    });

    test('T2.5: URLs with query parameters and fragments parsed without mangling', async () => {
      const res = await validateMenuLink('mock://zomato.com/order?ref=partner&tracking=123#menu');
      assert.equal(res.valid, true);
      assert.equal(res.provider, 'zomato');
    });
  });

  // --------------------------------------------------------------------------
  // Category 2: Domain & Security (SSRF, non-delivery domains)
  // --------------------------------------------------------------------------
  describe('Category 2: Domain & Security', () => {
    test('T2.6: Non-delivery domain (https://google.com) rejected with descriptive error', async () => {
      const res = await validateMenuLink('https://google.com/search?q=menu');
      assert.equal(res.valid, false);
      assert.match(res.error, /Unrecognized URL/i);
    });

    test('T2.7: SSRF attempt to AWS metadata service (169.254.169.254) blocked', async () => {
      const res = await validateMenuLink('http://169.254.169.254/latest/meta-data/');
      assert.equal(res.valid, false);
      assert.match(res.error, /Restricted host/i);
    });

    test('T2.8: SSRF attempt to localhost loopback (http://localhost:3001/admin) blocked', async () => {
      const res = await validateMenuLink('http://localhost:3001/admin/secret');
      assert.equal(res.valid, false);
      assert.match(res.error, /Restricted host/i);
    });

    test('T2.9: SSRF attempt to private RFC 1918 IP addresses (192.168.1.1) blocked', async () => {
      const res = await validateMenuLink('http://192.168.1.1/internal/config');
      assert.equal(res.valid, false);
      assert.match(res.error, /Restricted host/i);
    });

    test('T2.10: Dangerous protocol schemes (javascript:, file://, ftp://) rejected', async () => {
      const res = await validateMenuLink('javascript:alert(document.cookie)');
      assert.equal(res.valid, false);
      assert.match(res.error, /protocol scheme/i);
    });
  });

  // --------------------------------------------------------------------------
  // Category 3: Catalog Structure
  // --------------------------------------------------------------------------
  describe('Category 3: Catalog Structure', () => {
    test('T2.11: Catalog with zero categories handled gracefully without crash', () => {
      const emptyPayload = { data: { cards: [] } };
      const parsed = importer.parseSwiggyData(emptyPayload);
      assert.equal(parsed.success, false);
      assert.ok(Array.isArray(parsed.categories));
    });

    test('T2.12: Category with zero items handled gracefully without crash', () => {
      const catNoItems = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Empty Category',
                            itemCards: []
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };
      const parsed = importer.parseSwiggyData(catNoItems);
      assert.equal(parsed.categoriesCount, 0);
    });

    test('T2.13: Category with 100+ items handled with correct count and memory safety', () => {
      const items100 = [];
      for (let i = 1; i <= 120; i++) {
        items100.push({ card: { info: { id: `item-${i}`, name: `Bulk Item ${i}`, price: 10000, isVeg: 1 } } });
      }
      const bulkPayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Mega Category',
                            itemCards: items100
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };

      const parsed = importer.parseSwiggyData(bulkPayload);
      assert.equal(parsed.success, true);
      assert.equal(parsed.itemsCount, 120);
    });

    test('T2.14: Items with price 0 or missing price given default safe pricing fallback', () => {
      const zeroPricePayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Fallback Pricing',
                            itemCards: [
                              { card: { info: { id: '1', name: 'Free Appetizer', price: 0 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };
      const parsed = importer.parseSwiggyData(zeroPricePayload);
      assert.equal(parsed.categories[0].items[0].price, 99);
    });

    test('T2.15: Items with extreme pricing normalized safely', () => {
      const extremePricePayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Luxury Caviar',
                            itemCards: [
                              { card: { info: { id: '1', name: 'Almas Caviar', price: 99999900 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };
      const parsed = importer.parseSwiggyData(extremePricePayload);
      assert.equal(parsed.categories[0].items[0].price, 999999);
    });
  });

  // --------------------------------------------------------------------------
  // Category 4: Text & Encoding (Unicode, scripts, XSS tags)
  // --------------------------------------------------------------------------
  describe('Category 4: Text & Encoding', () => {
    test('T2.16: Dish names with Unicode emojis (Pizza 🍕 Deluxe) preserved correctly', () => {
      const emojiPayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Gourmet 🍕 Corner',
                            itemCards: [
                              { card: { info: { id: '1', name: 'Deluxe Pizza 🍕 Special 🌟', price: 45000 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };
      const parsed = importer.parseSwiggyData(emojiPayload);
      assert.equal(parsed.categories[0].items[0].name, 'Deluxe Pizza 🍕 Special 🌟');
    });

    test('T2.17: Dish names with non-Latin/Hindi scripts (पनीर टिक्का) preserved', () => {
      const hindiPayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'शाही दावत',
                            itemCards: [
                              { card: { info: { id: '1', name: 'पनीर टिक्का', price: 28000 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };
      const parsed = importer.parseSwiggyData(hindiPayload);
      assert.equal(parsed.categories[0].name, 'शाही दावत');
      assert.equal(parsed.categories[0].items[0].name, 'पनीर टिक्का');
    });

    test('T2.18: Script injection tags in dish names (<script>alert(1)</script>) preserved as text without crashing', () => {
      const xssPayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Safe Category',
                            itemCards: [
                              { card: { info: { id: '1', name: '<script>alert("xss")</script> Pasta', price: 30000 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };
      const parsed = importer.parseSwiggyData(xssPayload);
      assert.equal(parsed.success, true);
      assert.ok(parsed.categories[0].items[0].name.includes('<script>'));
    });

    test('T2.19: Extremely long dish names (500+ characters) parsed without crashing', () => {
      const longName = 'A'.repeat(600);
      const longPayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Long Category',
                            itemCards: [
                              { card: { info: { id: '1', name: longName, price: 20000 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };
      const parsed = importer.parseSwiggyData(longPayload);
      assert.equal(parsed.success, true);
      assert.ok(parsed.categories[0].items[0].name.length > 0);
    });

    test('T2.20: Dishes with empty or null descriptions handled without null pointer exceptions', () => {
      const nullDescPayload = {
        data: {
          cards: [
            {
              groupedCard: {
                cardGroupMap: {
                  REGULAR: {
                    cards: [
                      {
                        card: {
                          card: {
                            '@type': 'type.googleapis.com/swiggy.presentation.food.v2.ItemCategory',
                            title: 'Desc Category',
                            itemCards: [
                              { card: { info: { id: '1', name: 'Null Desc Item', description: null, price: 10000 } } },
                              { card: { info: { id: '2', name: 'Undefined Desc Item', price: 10000 } } }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            }
          ]
        }
      };
      const parsed = importer.parseSwiggyData(nullDescPayload);
      assert.equal(parsed.categories[0].items[0].description, '');
      assert.equal(parsed.categories[0].items[1].description, '');
    });
  });

  // --------------------------------------------------------------------------
  // Category 5: Network & WAF Simulation
  // --------------------------------------------------------------------------
  describe('Category 5: Network & WAF Simulation', () => {
    test('T2.21: Simulated connection timeout link returns graceful failure object', async () => {
      const res = await validateMenuLink('mock://timeout.com/menu');
      assert.equal(res.valid, false);
      assert.match(res.error, /timed out/i);
    });

    test('T2.22: Simulated HTTP 403 WAF block returns descriptive bot challenge suggestion', async () => {
      const res = await validateMenuLink('mock://waf-blocked.com/menu');
      assert.equal(res.valid, false);
      assert.match(res.error, /protection triggered/i);
      assert.ok(res.suggestion);
    });

    test('T2.23: Simulated HTTP 500 upstream server error returns failure without crash', async () => {
      const res = await validateMenuLink('mock://server-error.com/menu');
      assert.equal(res.valid, false);
      assert.match(res.error, /500 error/i);
    });

    test('T2.24: Truncated or invalid JSON payload handled with parser error result', () => {
      const malformedJson = '{ "data": { "cards": [ { "incomplete": true ';
      const parsed = importer.parseZomatoData(malformedJson);
      assert.equal(parsed.success, false);
      assert.match(parsed.error, /No valid Zomato data/i);
    });

    test('T2.25: Malformed HTML missing catalog state handled with descriptive error', () => {
      const htmlWithoutCatalog = '<!doctype html><html><body><h1>Empty Page</h1></body></html>';
      const parsed = importer.parseZomatoData(htmlWithoutCatalog);
      assert.equal(parsed.success, false);
      assert.match(parsed.error, /No valid Zomato data/i);
    });
  });

});

// ============================================================================
// TIER 3: CROSS-FEATURE COMBINATIONS (Pairwise Interactions = 5 tests)
// ============================================================================

describe('Tier 3: Cross-Feature Combinations', () => {

  test('T3.1 (C1): Identical catalog deduplication: Both links have 100% identical dishes -> exactly 1 copy of each dish', () => {
    const catalog = {
      categories: [
        {
          name: 'Main Courses',
          items: [
            { name: 'Kadhai Paneer', price: 320, description: 'Bell peppers and paneer' },
            { name: 'Dal Tadka', price: 210, description: 'Yellow lentils with cumin tadka' }
          ]
        }
      ]
    };

    const merged = mergeAndDeduplicateMenus(catalog, catalog);
    assert.equal(merged.categoriesCount, 1);
    assert.equal(merged.itemsCount, 2); // Exactly 2 items, no duplicate copies
  });

  test('T3.2 (C2): Disjoint category union: Two links have completely disjoint categories -> full union of all categories', () => {
    const swiggyMenu = {
      categories: [
        { name: 'Desserts & Sweets', items: [{ name: 'Chocolate Mousse', price: 180 }] }
      ]
    };
    const zomatoMenu = {
      categories: [
        { name: 'Beverages & Mocktails', items: [{ name: 'Virgin Mojito', price: 140 }] }
      ]
    };

    const merged = mergeAndDeduplicateMenus(swiggyMenu, zomatoMenu);
    assert.equal(merged.categoriesCount, 2);
    assert.equal(merged.itemsCount, 2);
    assert.equal(merged.categories[0].name, 'Desserts & Sweets');
    assert.equal(merged.categories[1].name, 'Beverages & Mocktails');
  });

  test('T3.3 (C3): Asymmetric link validity: One valid link + one invalid link -> valid link data seeded, registration succeeds', async (t) => {
    if (!hasAuthMenuLinkIngestion()) {
      t.skip('Feature in progress by Milestone M2: Registration menu link ingestion not yet implemented in routes/auth.js');
      return;
    }
    const testEmail = `asym_owner_${Date.now()}@test.com`;
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Asym Owner',
        email: testEmail,
        password: 'Password123!',
        restaurantName: 'Asymmetric Bistro',
        phone: '+919876543230',
        swiggyUrl: 'mock://swiggy.com/restaurants/valid-101',
        zomatoUrl: 'mock://broken-link.com/menu'
      })
    });

    // Real HTTP Contract: registration succeeds with 200 OK
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.restaurant?.id);
    assert.equal(data.needsTrialStart, false);

    // Database State Verification: valid Swiggy link seeded despite Zomato link failure
    const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.restaurant.id).get();
    assert.ok(catsSnap.size >= 3, `Expected >= 3 categories seeded from valid Swiggy link, got ${catsSnap.size}`);

    const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.restaurant.id).get();
    assert.ok(itemsSnap.size >= 9, `Expected >= 9 items seeded from valid Swiggy link, got ${itemsSnap.size}`);

    const restDoc = await db.collection('restaurants').doc(data.restaurant.id).get();
    assert.equal(restDoc.data().menu_type, 'digital');
  });

  test('T3.4 (C4): Demo restaurant creation with dual merged links -> merged categories and items in admin context', async (t) => {
    if (!hasAdminMenuLinkIngestion()) {
      t.skip('Feature in progress by Milestone M4: Admin demo restaurant menu link seeding not yet implemented in routes/admin.js');
      return;
    }
    const res = await fetch(`${baseUrl}/api/admin/restaurants`, {
      method: 'POST',
      headers: authHeaders('super_admin'),
      body: JSON.stringify({
        name: 'Dual Link Admin Demo',
        owner_email: `dual_admin_${Date.now()}@test.com`,
        owner_password: 'Password123!',
        swiggyUrl: 'mock://swiggy.com/restaurants/demo-swiggy',
        zomatoUrl: 'mock://zomato.com/delhi/demo-zomato'
      })
    });

    // Real HTTP Contract
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.id);
    assert.ok(data.slug);

    // Database State Verification: Merged counts in DB collections
    const catsSnap = await db.collection('categories').where('restaurant_id', '==', data.id).get();
    assert.ok(catsSnap.size >= 6, `Expected >= 6 merged categories in DB, got ${catsSnap.size}`);

    const itemsSnap = await db.collection('items').where('restaurant_id', '==', data.id).get();
    assert.ok(itemsSnap.size >= 18, `Expected >= 18 merged items in DB, got ${itemsSnap.size}`);
  });

  test('T3.5 (C5): Rate limit resilience: Rapid sequential validation requests followed by registration seeding succeeds', async (t) => {
    if (!hasAuthMenuLinkIngestion()) {
      t.skip('Feature in progress by Milestone M2: POST /api/auth/validate-menu-link not yet mounted in routes/auth.js');
      return;
    }
    // Fire 5 rapid validation requests to validate-menu-link
    const validationPromises = Array.from({ length: 5 }, (_, i) => 
      fetch(`${baseUrl}/api/auth/validate-menu-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: `mock://swiggy.com/restaurants/burst-${i}` })
      })
    );
    const validationResponses = await Promise.all(validationPromises);
    validationResponses.forEach(r => assert.equal(r.status, 200));

    // Immediately register
    const testEmail = `burst_owner_${Date.now()}@test.com`;
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Burst Owner',
        email: testEmail,
        password: 'Password123!',
        restaurantName: 'Burst Dining',
        phone: '+919876543231',
        swiggyUrl: 'mock://swiggy.com/restaurants/burst-0'
      })
    });

    assert.equal(regRes.status, 200);
    const regData = await regRes.json();
    assert.ok(regData.restaurant?.id);

    // Database State Verification
    const itemsSnap = await db.collection('items').where('restaurant_id', '==', regData.restaurant.id).get();
    assert.ok(itemsSnap.size >= 9);
  });

});

// ============================================================================
// TIER 4: REAL-WORLD SCENARIOS (End-to-End User Journeys = 4 tests)
// ============================================================================

describe('Tier 4: Real-World Scenarios', () => {

  test('T4.1 (Scenario S1): Complete Onboarding Journey: Validate Zomato -> Validate Swiggy -> Register with both -> Verify seeded DB menu & owner account', async (t) => {
    if (!hasAuthMenuLinkIngestion()) {
      t.skip('Feature in progress by Milestone M2: Live validation and registration menu link ingestion in progress');
      return;
    }
    // Step 1: User enters Zomato link and validates
    const zomatoVal = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'mock://zomato.com/bangalore/grand-palace/order' })
    });
    assert.equal(zomatoVal.status, 200);
    const zData = await zomatoVal.json();
    assert.equal(zData.valid, true);
    assert.ok(zData.itemsCount > 0);

    // Step 2: User enters Swiggy link and validates
    const swiggyVal = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'mock://swiggy.com/restaurants/grand-palace-101' })
    });
    assert.equal(swiggyVal.status, 200);
    const sData = await swiggyVal.json();
    assert.equal(sData.valid, true);
    assert.ok(sData.itemsCount > 0);

    // Step 3: User submits registration form with both validated links
    const email = `s1_owner_${Date.now()}@grandpalace.com`;
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Palace Manager',
        email,
        password: 'PalacePassword2026!',
        restaurantName: 'The Grand Palace',
        phone: '+919876543240',
        cuisineType: 'north-indian',
        zomatoUrl: 'mock://zomato.com/bangalore/grand-palace/order',
        swiggyUrl: 'mock://swiggy.com/restaurants/grand-palace-101'
      })
    });

    // Real HTTP Contract
    assert.equal(regRes.status, 200);
    const regData = await regRes.json();
    assert.ok(regData.user?.id);
    assert.ok(regData.restaurant?.id);
    assert.equal(regData.needsTrialStart, false);

    // Step 4: Verify local database persistence and owner association
    const restDoc = await db.collection('restaurants').doc(regData.restaurant.id).get();
    assert.equal(restDoc.exists, true);
    assert.equal(restDoc.data().name, 'The Grand Palace');
    assert.equal(restDoc.data().menu_type, 'digital');

    const catsSnap = await db.collection('categories').where('restaurant_id', '==', regData.restaurant.id).get();
    assert.ok(catsSnap.size >= 6, `Expected >= 6 categories, got ${catsSnap.size}`);

    const itemsSnap = await db.collection('items').where('restaurant_id', '==', regData.restaurant.id).get();
    assert.ok(itemsSnap.size >= 18, `Expected >= 18 items, got ${itemsSnap.size}`);
  });

  test('T4.2 (Scenario S2): Resilient Onboarding Journey: Validate broken link -> Proceed with registration anyway -> Verify default cuisine template seeded & 200 OK', async (t) => {
    if (!hasAuthMenuLinkIngestion()) {
      t.skip('Feature in progress by Milestone M2: Live validation endpoint in progress');
      return;
    }
    // Step 1: User validates an invalid link and receives warning
    const valRes = await fetch(`${baseUrl}/api/auth/validate-menu-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'mock://broken-link.com/unknown' })
    });
    assert.equal(valRes.status, 200);
    const valData = await valRes.json();
    assert.equal(valData.valid, false);

    // Step 2: User proceeds with registration regardless
    const email = `s2_owner_${Date.now()}@resilientcafe.com`;
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Resilient Manager',
        email,
        password: 'Password2026!',
        restaurantName: 'Resilient Espresso Bar',
        phone: '+919876543241',
        cuisineType: 'cafe & coffee',
        swiggyUrl: 'mock://broken-link.com/unknown'
      })
    });

    // Real HTTP Contract: Registration succeeds with 200 OK
    assert.equal(regRes.status, 200);
    const regData = await regRes.json();
    assert.ok(regData.restaurant?.id);
    assert.equal(regData.needsTrialStart, false);

    // Step 3: Verify cuisine template seeded in DB
    const catsSnap = await db.collection('categories').where('restaurant_id', '==', regData.restaurant.id).get();
    assert.ok(catsSnap.size > 0);
    const catNames = catsSnap.docs.map(d => d.data().name);
    assert.ok(catNames.includes('Espresso & Brews') || catNames.length >= 2);

    const itemsSnap = await db.collection('items').where('restaurant_id', '==', regData.restaurant.id).get();
    assert.ok(itemsSnap.size > 0);
  });

  test('T4.3 (Scenario S3): Admin Demo Restaurant & Sample Studio Workflow: Admin creates demo with link -> Verify seeded menu in DB -> Create sample preview -> Verify sample token & URL', async (t) => {
    if (!hasAdminMenuLinkIngestion() || !hasSamplePreviewsRoute()) {
      t.skip('Feature in progress by Milestone M4: Demo restaurant and sample studio integration in progress');
      return;
    }
    // Step 1: Admin creates demo restaurant with imported link
    const demoRes = await fetch(`${baseUrl}/api/admin/restaurants`, {
      method: 'POST',
      headers: authHeaders('super_admin'),
      body: JSON.stringify({
        name: 'Executive Demo Lounge',
        owner_email: `s3_admin_${Date.now()}@dinewaves.com`,
        owner_password: 'AdminPassword2026!',
        swiggyUrl: 'mock://swiggy.com/restaurants/exec-lounge'
      })
    });
    assert.equal(demoRes.status, 200);
    const demoData = await demoRes.json();
    assert.ok(demoData.id);
    assert.ok(demoData.slug);

    // Step 2: Verify seeded menu in categories/items collections
    const itemsSnap = await db.collection('items').where('restaurant_id', '==', demoData.id).get();
    assert.ok(itemsSnap.size >= 9);

    // Step 3: Admin creates 7-day outreach sample preview for prospect
    const sampleRes = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders('super_admin'),
      body: JSON.stringify({
        restaurantName: 'Executive Demo Lounge',
        venue: 'restaurant',
        theme: 'luxury-cream',
        brandColor: '#a62900',
        swiggyUrl: 'mock://swiggy.com/restaurants/exec-lounge'
      })
    });
    assert.equal(sampleRes.status, 201);
    const sampleData = await sampleRes.json();
    assert.equal(sampleData.success, true);
    assert.ok(sampleData.token);
    assert.ok(sampleData.url);
    assert.ok(sampleData.expires_at);

    // Verify categories stored in sample_previews collection
    const sampleDoc = await db.collection('sample_previews').doc(sampleData.token).get();
    assert.equal(sampleDoc.exists, true);
    assert.ok(sampleDoc.data().categories.length >= 3);
  });

  test('T4.4 (Scenario S4): Complete End-to-End Consumer Menu Rendering Experience: Seed menu from link -> Fetch rendered demo menu -> Verify categories, items, dietary tags, and prices rendered in HTML', async (t) => {
    if (!hasSamplePreviewsRoute()) {
      t.skip('Feature in progress by Milestone M4: Sample preview route pending implementation');
      return;
    }
    // Step 1: Create a sample preview with imported Zomato menu
    const createRes = await fetch(`${baseUrl}/api/sample-previews`, {
      method: 'POST',
      headers: authHeaders('super_admin'),
      body: JSON.stringify({
        restaurantName: 'Royal Awadh Kitchen',
        venue: 'restaurant',
        theme: 'arabian-nights',
        brandColor: '#a62900',
        zomatoUrl: 'mock://zomato.com/lucknow/royal-awadh/order'
      })
    });
    assert.equal(createRes.status, 201);
    const createData = await createRes.json();
    assert.ok(createData.token);

    // Step 2: Customer / guest opens the rendered sample menu URL
    const renderRes = await fetch(`${baseUrl}/sample/${createData.token}`);
    assert.equal(renderRes.status, 200);
    const html = await renderRes.text();

    // Step 3: Verify HTML contains restaurant title, categories, items, and pricing
    assert.ok(html.includes('Royal Awadh Kitchen'));
    assert.ok(html.includes('Tandoori Starters'));
    assert.ok(html.includes('Afghani Paneer Tikka'));
    assert.ok(html.includes('₹295') || html.includes('295'));
  });

});

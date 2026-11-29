/**
 * Milestone 1 Unit Test Suite: Importer Core & Deduplication Engine
 * 
 * Execution:
 *   node --test test/unit_menu_importer.test.js
 * 
 * Compliance:
 *   - Zero outbound network calls (mock:// URLs and fixtures only)
 *   - Local mock DB mode (USE_LOCAL_MOCK_DB=true)
 *   - Zero external testing dependencies (node:test and node:assert/strict)
 */

process.env.USE_LOCAL_MOCK_DB = 'true';
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret-key-m1';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const { initializeDatabase, db } = require('../config/db');
const {
  detectProvider,
  extractSwiggyRestaurantId,
  parseSwiggyData,
  parseZomatoData,
  getMockMenu,
  fetchMenuFromUrl,
  validateMenuLink,
  mergeAndDeduplicateMenus,
  fetchAndMergeMenuLinks,
  applyMenuToRestaurant,
  normalizeName
} = require('../utils/menuLinkImporter');

describe('Milestone 1: Importer Core & Deduplication Engine', () => {

  before(async () => {
    await initializeDatabase();
  });

  // ─────────────────────────────────────────────────────────────
  // Suite 1: Provider Detection (detectProvider)
  // ─────────────────────────────────────────────────────────────
  describe('Provider Detection (detectProvider)', () => {
    test('detects swiggy.com URL with various subpaths', () => {
      assert.strictEqual(detectProvider('https://www.swiggy.com/restaurants/truffles-bangalore-219'), 'swiggy');
      assert.strictEqual(detectProvider('https://swiggy.com/city/delhi/rest123'), 'swiggy');
      assert.strictEqual(detectProvider('http://order.swiggy.com/menu/456'), 'swiggy');
      assert.strictEqual(detectProvider('https://swiggy.onelink.me/1234/share'), 'swiggy');
      assert.strictEqual(detectProvider('https://link.swiggy.com/share/rest123'), 'swiggy');
    });

    test('detects zomato.com URL with various subpaths', () => {
      assert.strictEqual(detectProvider('https://www.zomato.com/ncr/punjabi-by-nature-connaught-place-new-delhi/order'), 'zomato');
      assert.strictEqual(detectProvider('https://zomato.com/bangalore/bistro-order'), 'zomato');
      assert.strictEqual(detectProvider('http://www.zomato.com/mumbai/pizza'), 'zomato');
      assert.strictEqual(detectProvider('https://zomato.onelink.me/xqzv/wr2hrosb'), 'zomato');
      assert.strictEqual(detectProvider('https://link.zomato.com/abc/def'), 'zomato');
      assert.strictEqual(detectProvider('https://zoma.to/r/2600321'), 'zomato');
    });

    test('detects mock protocols with strict host and case-insensitivity', () => {
      assert.strictEqual(detectProvider('mock://swiggy'), 'swiggy');
      assert.strictEqual(detectProvider('mock://zomato'), 'zomato');
      assert.strictEqual(detectProvider('mock://Swiggy'), 'swiggy');
      assert.strictEqual(detectProvider('MOCK://SWIGGY'), 'swiggy');
      assert.strictEqual(detectProvider('mock://Zomato'), 'zomato');
      assert.strictEqual(detectProvider('MOCK://ZOMATO'), 'zomato');
      assert.strictEqual(detectProvider('mock://swiggy/'), 'swiggy');
    });

    test('returns unknown for mock URLs with path traversal, query, or suffix manipulation', () => {
      assert.strictEqual(detectProvider('mock://swiggy/../../'), 'unknown');
      assert.strictEqual(detectProvider('mock://zomato?query=1'), 'unknown');
      assert.strictEqual(detectProvider('mock://swiggy-attacker'), 'unknown');
      assert.strictEqual(detectProvider('mock://swiggy.attacker.com'), 'unknown');
      assert.strictEqual(detectProvider('mock://zomatopwned'), 'unknown');
    });

    test('returns unknown for unsupported mock protocols', () => {
      assert.strictEqual(detectProvider('mock://ubereats'), 'unknown');
      assert.strictEqual(detectProvider('mock://other'), 'unknown');
    });

    test('returns unknown for arbitrary domains', () => {
      assert.strictEqual(detectProvider('https://example.com/menu'), 'unknown');
      assert.strictEqual(detectProvider('https://google.com'), 'unknown');
      assert.strictEqual(detectProvider('https://fooddelivery.in/swiggy'), 'unknown');
    });

    test('rejects lookalike domains and SSRF path confusion attempts', () => {
      assert.strictEqual(detectProvider('https://evil.com/swiggy.com'), 'unknown');
      assert.strictEqual(detectProvider('https://evil-swiggy.com'), 'unknown');
      assert.strictEqual(detectProvider('https://attacker.com/zomato.com/menu'), 'unknown');
    });

    test('returns unknown for empty or non-string inputs', () => {
      assert.strictEqual(detectProvider(''), 'unknown');
      assert.strictEqual(detectProvider('   '), 'unknown');
      assert.strictEqual(detectProvider(null), 'unknown');
      assert.strictEqual(detectProvider(undefined), 'unknown');
      assert.strictEqual(detectProvider(12345), 'unknown');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Suite 2: Swiggy Restaurant ID Extraction
  // ─────────────────────────────────────────────────────────────
  describe('Swiggy Restaurant ID Extraction (extractSwiggyRestaurantId)', () => {
    test('extracts trailing numeric ID from slug', () => {
      assert.strictEqual(extractSwiggyRestaurantId('https://www.swiggy.com/restaurants/truffles-st-marks-road-bangalore-219'), '219');
    });

    test('extracts rest-prefixed ID', () => {
      assert.strictEqual(extractSwiggyRestaurantId('https://www.swiggy.com/city/bangalore/truffles-st-marks-road-rest219'), '219');
    });

    test('extracts ID from query parameter restaurantId', () => {
      assert.strictEqual(extractSwiggyRestaurantId('https://www.swiggy.com/menu?restaurantId=78910'), '78910');
    });

    test('returns null for URL without restaurant ID or invalid input', () => {
      assert.strictEqual(extractSwiggyRestaurantId('https://www.swiggy.com/city/bangalore'), null);
      assert.strictEqual(extractSwiggyRestaurantId(''), null);
      assert.strictEqual(extractSwiggyRestaurantId(null), null);
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Suite 3: Fixture Parsing & Mock Catalog
  // ─────────────────────────────────────────────────────────────
  describe('Parser & Fixture Verification', () => {
    test('parses Swiggy fixture JSON correctly', () => {
      const fixturePath = path.join(__dirname, 'fixtures', 'swiggy_test.json');
      const raw = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
      const parsed = parseSwiggyData(raw);

      assert.strictEqual(parsed.success, true);
      assert.strictEqual(parsed.provider, 'swiggy');
      assert.strictEqual(parsed.restaurant.name, 'Nawabi Dastarkhwan');
      assert.ok(parsed.categoriesCount >= 2);
      assert.ok(parsed.itemsCount >= 3);

      const kebabs = parsed.categories.find(c => c.name.includes('Awadhi Kebabs'));
      assert.ok(kebabs, 'Awadhi Kebabs category exists');
      const kakori = kebabs.items.find(i => i.name.includes('Kakori Kebab'));
      assert.ok(kakori, 'Kakori Kebab item exists');
      assert.strictEqual(kakori.price, 380); // 38000 paise -> 380 INR
      assert.strictEqual(kakori.dietary_type, 'non_veg');
      assert.strictEqual(kakori.badge, 'Royal Specialty');
    });

    test('returns valid mock menu for swiggy and zomato', () => {
      const swiggyMock = getMockMenu('swiggy');
      assert.strictEqual(swiggyMock.success, true);
      assert.strictEqual(swiggyMock.provider, 'swiggy');
      assert.strictEqual(swiggyMock.categoriesCount, 3);
      assert.strictEqual(swiggyMock.itemsCount, 9);
      assert.strictEqual(swiggyMock.restaurant.name, 'Urban Bistro & Cafe (Swiggy Demo)');

      const zomatoMock = getMockMenu('zomato');
      assert.strictEqual(zomatoMock.success, true);
      assert.strictEqual(zomatoMock.provider, 'zomato');
      assert.strictEqual(zomatoMock.categoriesCount, 3);
      assert.strictEqual(zomatoMock.itemsCount, 9);
      assert.strictEqual(zomatoMock.restaurant.name, 'Royal Indian Kitchen (Zomato Demo)');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Suite 4: Live Link Validation (validateMenuLink)
  // ─────────────────────────────────────────────────────────────
  describe('Live Link Validation (validateMenuLink)', () => {
    test('validates mock://swiggy successfully with sample categories', async () => {
      const result = await validateMenuLink('mock://swiggy');
      assert.strictEqual(result.valid, true);
      assert.strictEqual(result.provider, 'swiggy');
      assert.ok(result.restaurantName);
      assert.strictEqual(result.categoriesCount, 3);
      assert.strictEqual(result.itemsCount, 9);
      assert.ok(Array.isArray(result.sampleCategories));
      assert.strictEqual(result.sampleCategories.length, 3);
      assert.ok(result.sampleCategories[0].name);
      assert.strictEqual(result.sampleCategories[0].count, 3);
      assert.ok(result.sampleCategories[0].samples.length > 0);
      assert.ok(result.data);
    });

    test('validates mock://zomato successfully with sample categories', async () => {
      const result = await validateMenuLink('mock://zomato');
      assert.strictEqual(result.valid, true);
      assert.strictEqual(result.provider, 'zomato');
      assert.strictEqual(result.categoriesCount, 3);
      assert.strictEqual(result.itemsCount, 9);
      assert.ok(Array.isArray(result.sampleCategories));
      assert.strictEqual(result.sampleCategories.length, 3);
      assert.ok(result.data);
    });

    test('rejects empty, null, or whitespace-only URLs', async () => {
      const res1 = await validateMenuLink('');
      assert.strictEqual(res1.valid, false);
      assert.strictEqual(res1.provider, 'unknown');
      assert.ok(res1.error);

      const res2 = await validateMenuLink(null);
      assert.strictEqual(res2.valid, false);

      const res3 = await validateMenuLink('   ');
      assert.strictEqual(res3.valid, false);
    });

    test('validates mixed-case and uppercase mock URLs successfully', async () => {
      const mixed = await validateMenuLink('mock://Swiggy');
      assert.strictEqual(mixed.valid, true);
      assert.strictEqual(mixed.provider, 'swiggy');

      const upper = await validateMenuLink('MOCK://SWIGGY');
      assert.strictEqual(upper.valid, true);
      assert.strictEqual(upper.provider, 'swiggy');

      const mixedZomato = await validateMenuLink('mock://Zomato');
      assert.strictEqual(mixedZomato.valid, true);
      assert.strictEqual(mixedZomato.provider, 'zomato');

      const upperZomato = await validateMenuLink('MOCK://ZOMATO');
      assert.strictEqual(upperZomato.valid, true);
      assert.strictEqual(upperZomato.provider, 'zomato');
    });

    test('rejects mock URLs with path traversal, query strings, or spoofed suffixes', async () => {
      const traversal = await validateMenuLink('mock://swiggy/../../');
      assert.strictEqual(traversal.valid, false);
      assert.strictEqual(traversal.provider, 'unknown');
      assert.ok(traversal.error.includes('Unsupported mock provider'));

      const query = await validateMenuLink('mock://zomato?query=1');
      assert.strictEqual(query.valid, false);
      assert.strictEqual(query.provider, 'unknown');
      assert.ok(query.error.includes('Unsupported mock provider'));

      const spoofSuffix = await validateMenuLink('mock://swiggy-attacker');
      assert.strictEqual(spoofSuffix.valid, false);
      assert.strictEqual(spoofSuffix.provider, 'unknown');
      assert.ok(spoofSuffix.error.includes('Unsupported mock provider'));

      const spoofDomain = await validateMenuLink('mock://swiggy.attacker.com');
      assert.strictEqual(spoofDomain.valid, false);
      assert.strictEqual(spoofDomain.provider, 'unknown');
      assert.ok(spoofDomain.error.includes('Unsupported mock provider'));

      const spoofZomato = await validateMenuLink('mock://zomatopwned');
      assert.strictEqual(spoofZomato.valid, false);
      assert.strictEqual(spoofZomato.provider, 'unknown');
      assert.ok(spoofZomato.error.includes('Unsupported mock provider'));
    });

    test('rejects unsupported mock protocols', async () => {
      const res = await validateMenuLink('mock://ubereats');
      assert.strictEqual(res.valid, false);
      assert.strictEqual(res.provider, 'unknown');
      assert.ok(res.error.includes('Unsupported mock provider'));
    });

    test('rejects unknown web domains', async () => {
      const res = await validateMenuLink('https://unknown-service.com/food');
      assert.strictEqual(res.valid, false);
      assert.strictEqual(res.provider, 'unknown');
      assert.ok(res.error.includes('Unrecognized URL'));
    });

    test('rejects private, loopback, and reserved addresses (SSRF defense)', async () => {
      const loopback1 = await validateMenuLink('http://localhost:3000');
      assert.strictEqual(loopback1.valid, false);
      assert.ok(loopback1.error.includes('private or local'));

      const loopback2 = await validateMenuLink('http://127.0.0.1:8080');
      assert.strictEqual(loopback2.valid, false);
      assert.ok(loopback2.error.includes('private or local'));

      const metadata = await validateMenuLink('http://169.254.169.254/latest/meta-data');
      assert.strictEqual(metadata.valid, false);
      assert.ok(metadata.error.includes('private or local'));

      const privateIp = await validateMenuLink('http://10.0.0.1/admin');
      assert.strictEqual(privateIp.valid, false);
      assert.ok(privateIp.error.includes('private or local'));
    });

    test('rejects non-HTTP protocols', async () => {
      const ftp = await validateMenuLink('ftp://swiggy.com/menu');
      assert.strictEqual(ftp.valid, false);
      assert.ok(ftp.error.includes('protocol'));

      const file = await validateMenuLink('file:///etc/passwd');
      assert.strictEqual(file.valid, false);
      assert.ok(file.error.includes('protocol') || file.error.includes('format'));
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Suite 5: Category Merging & Item Deduplication (mergeAndDeduplicateMenus)
  // ─────────────────────────────────────────────────────────────
  describe('Deduplication Engine (mergeAndDeduplicateMenus)', () => {
    test('merges disjoint / non-overlapping categories in sequence', () => {
      const menuA = {
        restaurant: { name: 'Bistro A', city: 'Delhi', cuisines: ['Continental'] },
        categories: [
          { name: 'Starters', description: 'Appetizers', items: [{ name: 'Bruschetta', price: 200, dietary_type: 'veg', is_available: true }] }
        ]
      };
      const menuB = {
        restaurant: { name: 'Bistro B', city: 'Delhi', cuisines: ['Italian'] },
        categories: [
          { name: 'Desserts', description: 'Sweets', items: [{ name: 'Tiramisu', price: 300, dietary_type: 'veg', is_available: true }] }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.strictEqual(merged.success, true);
      assert.strictEqual(merged.categoriesCount, 2);
      assert.strictEqual(merged.itemsCount, 2);
      assert.deepStrictEqual(merged.categories.map(c => c.name), ['Starters', 'Desserts']);
      assert.deepStrictEqual(merged.restaurant.cuisines.sort(), ['Continental', 'Italian'].sort());
    });

    test('matches categories case-insensitively with whitespace tolerance and upgrades category description', () => {
      const menuA = {
        categories: [
          { name: '  Mains  ', description: 'Hearty meals', items: [{ name: 'Veg Lasagna', price: 400 }] }
        ]
      };
      const menuB = {
        categories: [
          { name: 'MAINS', description: 'Our specialty hearty dishes crafted with love', items: [{ name: 'Chicken Risotto', price: 480 }] }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.strictEqual(merged.categoriesCount, 1);
      assert.strictEqual(merged.itemsCount, 2);
      assert.strictEqual(merged.categories[0].name.trim(), 'Mains');
      // Description is upgraded to the longer one
      assert.strictEqual(merged.categories[0].description, 'Our specialty hearty dishes crafted with love');
    });

    test('deduplicates items with identical normalized names and merges attributes', () => {
      const menuA = {
        categories: [
          {
            name: 'Pizzas',
            items: [
              {
                name: 'Margherita Pizza',
                description: 'Classic cheese pizza',
                price: 350,
                badge: '',
                dietary_type: 'unknown',
                image_url: '',
                is_available: true
              }
            ]
          }
        ]
      };
      const menuB = {
        categories: [
          {
            name: 'Pizzas',
            items: [
              {
                name: 'margherita   pizza', // case-insensitive + extra whitespace
                description: 'San Marzano tomato sauce, fresh mozzarella di bufala and basil leaves',
                price: 320, // lower price on Menu B
                badge: 'Bestseller',
                dietary_type: 'veg',
                image_url: 'https://images.example.com/margherita.jpg',
                is_available: false
              }
            ]
          }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.strictEqual(merged.categoriesCount, 1);
      assert.strictEqual(merged.itemsCount, 1); // Deduplicated into a single item!

      const item = merged.categories[0].items[0];
      assert.strictEqual(item.name, 'Margherita Pizza');
      // Longer description preserved
      assert.strictEqual(item.description, 'San Marzano tomato sauce, fresh mozzarella di bufala and basil leaves');
      // Badge preserved from B
      assert.strictEqual(item.badge, 'Bestseller');
      // Dietary upgraded from 'unknown' to 'veg'
      assert.strictEqual(item.dietary_type, 'veg');
      // Image URL preserved from B
      assert.strictEqual(item.image_url, 'https://images.example.com/margherita.jpg');
      // Lowest positive price selected (Math.min(350, 320) = 320)
      assert.strictEqual(item.price, 320);
      // Availability: available on either platform -> true
      assert.strictEqual(item.is_available, true);
    });

    test('upgrades dietary type from veg to vegan upon deduplication', () => {
      const menuA = {
        categories: [
          {
            name: 'Bowls',
            items: [{ name: 'Buddha Bowl', price: 300, dietary_type: 'veg' }]
          }
        ]
      };
      const menuB = {
        categories: [
          {
            name: 'Bowls',
            items: [{ name: 'Buddha Bowl', price: 310, dietary_type: 'vegan' }]
          }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.strictEqual(merged.categories[0].items[0].dietary_type, 'vegan');
    });

    test('handles null or empty menu inputs gracefully', () => {
      const validMenu = getMockMenu('swiggy');
      const res1 = mergeAndDeduplicateMenus(validMenu, null);
      assert.strictEqual(res1.itemsCount, validMenu.itemsCount);

      const res2 = mergeAndDeduplicateMenus(null, validMenu);
      assert.strictEqual(res2.itemsCount, validMenu.itemsCount);

      const res3 = mergeAndDeduplicateMenus(null, null);
      assert.strictEqual(res3.success, false);
      assert.strictEqual(res3.categoriesCount, 0);
      assert.strictEqual(res3.itemsCount, 0);
    });

    test('handles null or invalid elements in categories and items arrays gracefully without throwing', () => {
      const menuA = {
        categories: [
          null,
          undefined,
          'not-an-object',
          {
            name: 'Valid Cat A',
            items: [
              null,
              undefined,
              123,
              { name: 'Dish A1', price: 100 }
            ]
          }
        ]
      };
      const menuB = {
        categories: [
          null,
          {
            name: 'Valid Cat A',
            items: [
              null,
              { name: 'Dish A1', price: 90, description: 'Longer description from B' },
              { name: 'Dish B2', price: 150 }
            ]
          },
          {
            name: 'Novel Cat B',
            items: [
              null,
              { name: 'Dish Novel', price: 200 }
            ]
          }
        ]
      };

      const merged = mergeAndDeduplicateMenus(menuA, menuB);
      assert.strictEqual(merged.success, true);
      assert.strictEqual(merged.categoriesCount, 2);
      assert.strictEqual(merged.itemsCount, 3);
      assert.strictEqual(merged.categories[0].items[0].name, 'Dish A1');
      assert.strictEqual(merged.categories[0].items[0].price, 90);
      assert.strictEqual(merged.categories[0].items[0].description, 'Longer description from B');
    });

    test('normalizeName collapses whitespace and strips case', () => {
      assert.strictEqual(normalizeName('  Butter   Chicken  '), 'butter chicken');
      assert.strictEqual(normalizeName('Paneer TIKKA'), 'paneer tikka');
      assert.strictEqual(normalizeName(''), '');
      assert.strictEqual(normalizeName(null), '');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Suite 6: Multi-Link Fetch & Fallback (fetchAndMergeMenuLinks)
  // ─────────────────────────────────────────────────────────────
  describe('Multi-Link Ingestion Coordinator (fetchAndMergeMenuLinks)', () => {
    test('merges two mock links when both are valid', async () => {
      const result = await fetchAndMergeMenuLinks({
        swiggyUrl: 'mock://swiggy',
        zomatoUrl: 'mock://zomato'
      });

      assert.strictEqual(result.success, true);
      assert.strictEqual(result.providerSummary, 'swiggy+zomato');
      assert.strictEqual(result.warnings.length, 0);
      assert.ok(result.menuData.categoriesCount > 0);
      assert.strictEqual(result.menuData.itemsCount, 18); // 9 swiggy + 9 zomato disjoint items
    });

    test('ingests single Swiggy mock link', async () => {
      const result = await fetchAndMergeMenuLinks({ swiggyUrl: 'mock://swiggy' });
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.providerSummary, 'swiggy');
      assert.strictEqual(result.warnings.length, 0);
      assert.strictEqual(result.menuData.itemsCount, 9);
    });

    test('ingests single Zomato mock link', async () => {
      const result = await fetchAndMergeMenuLinks({ zomatoUrl: 'mock://zomato' });
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.providerSummary, 'zomato');
      assert.strictEqual(result.warnings.length, 0);
      assert.strictEqual(result.menuData.itemsCount, 9);
    });

    test('falls back to valid link when one link is invalid (graceful degradation)', async () => {
      // Swiggy valid, Zomato invalid
      const result1 = await fetchAndMergeMenuLinks({
        swiggyUrl: 'mock://swiggy',
        zomatoUrl: 'https://invalid-unreachable-site.com/broken'
      });

      assert.strictEqual(result1.success, true);
      assert.strictEqual(result1.providerSummary, 'swiggy');
      assert.ok(result1.warnings.length >= 1, 'Should record warning for invalid Zomato link');
      assert.ok(result1.warnings[0].includes('Zomato import failed'));
      assert.strictEqual(result1.menuData.itemsCount, 9);

      // Zomato valid, Swiggy invalid
      const result2 = await fetchAndMergeMenuLinks({
        swiggyUrl: 'https://invalid-unreachable-site.com/broken',
        zomatoUrl: 'mock://zomato'
      });

      assert.strictEqual(result2.success, true);
      assert.strictEqual(result2.providerSummary, 'zomato');
      assert.ok(result2.warnings.length >= 1, 'Should record warning for invalid Swiggy link');
      assert.ok(result2.warnings[0].includes('Swiggy import failed'));
      assert.strictEqual(result2.menuData.itemsCount, 9);
    });

    test('returns failure when both links are invalid', async () => {
      const result = await fetchAndMergeMenuLinks({
        swiggyUrl: 'https://invalid-1.com/menu',
        zomatoUrl: 'https://invalid-2.com/menu'
      });

      assert.strictEqual(result.success, false);
      assert.strictEqual(result.menuData, null);
      assert.strictEqual(result.providerSummary, 'none');
      assert.strictEqual(result.warnings.length, 2);
      assert.ok(result.error);
    });

    test('returns failure when no links are provided', async () => {
      const result = await fetchAndMergeMenuLinks({});
      assert.strictEqual(result.success, false);
      assert.strictEqual(result.menuData, null);
      assert.strictEqual(result.providerSummary, 'none');
      assert.ok(result.warnings.length > 0);
      assert.ok(result.error);
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Suite 7: Database Seeding & Item Consistency (applyMenuToRestaurant)
  // ─────────────────────────────────────────────────────────────
  describe('Database Menu Seeding & Availability Consistency (applyMenuToRestaurant)', () => {
    const testRestId = `test-restaurant-${uuidv4().slice(0, 8)}`;

    before(async () => {
      // Create a test restaurant in mock DB
      await db.collection('restaurants').doc(testRestId).set({
        name: 'Automated Test Kitchen',
        menu_type: 'pdf', // initial state before link seeding
        active: 1,
        created_at: new Date().toISOString()
      });
    });

    after(async () => {
      // Clean up test data
      await db.collection('restaurants').doc(testRestId).delete();
      const catsSnap = await db.collection('categories').where('restaurant_id', '==', testRestId).get();
      const itemsSnap = await db.collection('items').where('restaurant_id', '==', testRestId).get();
      const batch = db.batch();
      catsSnap.docs.forEach(d => batch.delete(d.ref));
      itemsSnap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
    });

    test('seeds categories and items into database with active: 1 and is_available: true', async () => {
      const mockMenu = getMockMenu('swiggy');
      const seedResult = await applyMenuToRestaurant(testRestId, mockMenu, { clearExisting: true });

      assert.strictEqual(seedResult.success, true);
      assert.strictEqual(seedResult.categoriesCount, 3);
      assert.strictEqual(seedResult.itemsCount, 9);

      // Verify restaurant menu_type updated to 'digital'
      const restDoc = await db.collection('restaurants').doc(testRestId).get();
      assert.strictEqual(restDoc.data().menu_type, 'digital', 'Restaurant menu_type must be updated to digital');

      // Verify items have BOTH active: 1 and is_available: true
      const itemsSnap = await db.collection('items').where('restaurant_id', '==', testRestId).get();
      assert.strictEqual(itemsSnap.docs.length, 9);

      for (const doc of itemsSnap.docs) {
        const item = doc.data();
        assert.strictEqual(item.active, 1, `Item ${item.name} must have active: 1`);
        assert.strictEqual(item.is_available, true, `Item ${item.name} must have is_available: true`);
        assert.strictEqual(item.restaurant_id, testRestId);
        assert.ok(item.category_id, 'Item must have category_id');
        assert.ok(item.price > 0, 'Item must have valid positive price');
        assert.ok(['veg', 'non_veg', 'vegan', 'egg', 'unknown'].includes(item.dietary_type));
      }
    });

    test('clears existing categories and items when clearExisting is true', async () => {
      const smallMenu = {
        categories: [
          {
            name: 'Single Cat',
            items: [{ name: 'Solo Dish', price: 150 }]
          }
        ]
      };

      const seedResult = await applyMenuToRestaurant(testRestId, smallMenu, { clearExisting: true });
      assert.strictEqual(seedResult.categoriesCount, 1);
      assert.strictEqual(seedResult.itemsCount, 1);

      const itemsSnap = await db.collection('items').where('restaurant_id', '==', testRestId).get();
      assert.strictEqual(itemsSnap.docs.length, 1);
      const singleItem = itemsSnap.docs[0].data();
      assert.strictEqual(singleItem.name, 'Solo Dish');
      assert.strictEqual(singleItem.active, 1);
      assert.strictEqual(singleItem.is_available, true);
    });

    test('chunks deletions into batches of <= 450 documents when clearExisting is true', async () => {
      const chunkRestId = `test-chunk-${uuidv4().slice(0, 8)}`;
      await db.collection('restaurants').doc(chunkRestId).set({
        name: 'Batch Chunk Test Kitchen',
        menu_type: 'digital',
        active: 1
      });

      // Insert 1 category and 460 items (total 461 documents > 450 threshold)
      const catId = uuidv4();
      await db.collection('categories').doc(catId).set({
        restaurant_id: chunkRestId,
        name: 'Bulk Cat'
      });

      const batch1 = db.batch();
      for (let i = 0; i < 300; i++) {
        batch1.set(db.collection('items').doc(uuidv4()), {
          restaurant_id: chunkRestId,
          name: `Bulk Dish ${i}`,
          price: 100
        });
      }
      await batch1.commit();

      const batch2 = db.batch();
      for (let i = 300; i < 460; i++) {
        batch2.set(db.collection('items').doc(uuidv4()), {
          restaurant_id: chunkRestId,
          name: `Bulk Dish ${i}`,
          price: 100
        });
      }
      await batch2.commit();

      // Verify that total docs before clear is 461
      const catsBefore = await db.collection('categories').where('restaurant_id', '==', chunkRestId).get();
      const itemsBefore = await db.collection('items').where('restaurant_id', '==', chunkRestId).get();
      assert.strictEqual(catsBefore.docs.length + itemsBefore.docs.length, 461);

      // Track commit batch sizes
      const batchOpCounts = [];
      const originalBatch = db.batch.bind(db);
      db.batch = function() {
        const b = originalBatch();
        const origCommit = b.commit.bind(b);
        b.commit = async function() {
          batchOpCounts.push(b.ops.length);
          return origCommit();
        };
        return b;
      };

      try {
        const smallMenu = {
          categories: [
            { name: 'Fresh Cat', items: [{ name: 'Fresh Dish', price: 200 }] }
          ]
        };

        const res = await applyMenuToRestaurant(chunkRestId, smallMenu, { clearExisting: true });
        assert.strictEqual(res.success, true);

        // Verification of chunking
        assert.strictEqual(batchOpCounts.length, 2, 'Must commit exactly 2 batches for 461 docs (450 + 11)');
        assert.strictEqual(batchOpCounts[0], 450, 'First batch must chunk at exactly 450 operations');
        assert.strictEqual(batchOpCounts[1], 11, 'Second batch must commit remaining 11 operations');
        for (const count of batchOpCounts) {
          assert.ok(count <= 450, `Each batch must have <= 450 ops, saw ${count}`);
        }

        // Verify remaining items in DB: only the 1 newly seeded category and 1 newly seeded item
        const catsAfter = await db.collection('categories').where('restaurant_id', '==', chunkRestId).get();
        const itemsAfter = await db.collection('items').where('restaurant_id', '==', chunkRestId).get();
        assert.strictEqual(catsAfter.docs.length, 1);
        assert.strictEqual(itemsAfter.docs.length, 1);
        assert.strictEqual(itemsAfter.docs[0].data().name, 'Fresh Dish');
      } finally {
        db.batch = originalBatch;
        await db.collection('restaurants').doc(chunkRestId).delete();
        const cats = await db.collection('categories').where('restaurant_id', '==', chunkRestId).get();
        const items = await db.collection('items').where('restaurant_id', '==', chunkRestId).get();
        const cleanupBatch = db.batch();
        cats.docs.forEach(d => cleanupBatch.delete(d.ref));
        items.docs.forEach(d => cleanupBatch.delete(d.ref));
        await cleanupBatch.commit();
      }
    });
  });

});

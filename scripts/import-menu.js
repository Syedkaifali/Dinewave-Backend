#!/usr/bin/env node
/**
 * DineWaves Menu Link Importer CLI Tool
 *
 * Usage:
 *   node scripts/import-menu.js --url "https://www.swiggy.com/restaurants/..."
 *   node scripts/import-menu.js --url "https://www.zomato.com/.../order"
 *   node scripts/import-menu.js --mock swiggy
 *   node scripts/import-menu.js --mock zomato
 *   node scripts/import-menu.js --file path/to/menu.json
 *
 * Flags:
 *   --restaurant <id>      Target restaurant ID (defaults to first restaurant in DB)
 *   --clear                Clear existing menu categories/items before importing
 *   --discount <percent>   Discount percentage for Dine-in (e.g. --discount 15 = 15% off)
 *   --dry-run              Preview extracted categories & items without writing to DB
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { initializeDatabase, db } = require('../db');
const {
  fetchMenuFromUrl,
  parseSwiggyData,
  parseZomatoData,
  getMockMenu,
  applyMenuToRestaurant
} = require('../utils/menuLinkImporter');

async function main() {
  const args = process.argv.slice(2);

  let url = null;
  let filePath = null;
  let mockType = null;
  let restaurantId = null;
  let clearExisting = false;
  let dryRun = false;
  let discountPercent = 0;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--url' && args[i + 1]) {
      url = args[++i];
    } else if (arg === '--file' && args[i + 1]) {
      filePath = args[++i];
    } else if (arg === '--mock') {
      mockType = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : 'swiggy';
    } else if (arg === '--restaurant' && args[i + 1]) {
      restaurantId = args[++i];
    } else if (arg === '--clear') {
      clearExisting = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--discount' && args[i + 1]) {
      discountPercent = parseFloat(args[++i]) || 0;
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    }
  }

  console.log('\n======================================================');
  console.log('       🍽️  DINEWAVES MENU LINK IMPORTER POC          ');
  console.log('======================================================\n');

  await initializeDatabase();

  // If no restaurant specified, pick the first active restaurant
  if (!restaurantId && !dryRun) {
    const restsSnap = await db.collection('restaurants').limit(5).get();
    if (restsSnap.empty) {
      console.error('❌ Error: No restaurants found in database. Create a restaurant first.');
      process.exit(1);
    }
    const targetDoc = restsSnap.docs[0];
    restaurantId = targetDoc.id;
    console.log(`ℹ️  No restaurant specified. Defaulting to: "${targetDoc.data().name}" (ID: ${restaurantId})`);
  }

  let menuResult = null;

  // 1. Mock run
  if (mockType) {
    console.log(`📦 Running in MOCK mode using built-in fixture: ${mockType}`);
    menuResult = getMockMenu(mockType);
  }
  // 2. File input
  else if (filePath) {
    console.log(`📂 Reading menu file: ${filePath}`);
    const resolved = path.resolve(process.cwd(), filePath);
    if (!fs.existsSync(resolved)) {
      console.error(`❌ File not found: ${resolved}`);
      process.exit(1);
    }
    const raw = fs.readFileSync(resolved, 'utf8');
    try {
      const json = JSON.parse(raw);
      if (json.data && json.data.cards) {
        menuResult = parseSwiggyData(json);
      } else {
        menuResult = parseZomatoData(json);
      }
    } catch {
      menuResult = parseZomatoData(raw);
    }
  }
  // 3. Direct URL
  else if (url) {
    console.log(`🌐 Fetching menu from: ${url}`);
    menuResult = await fetchMenuFromUrl(url);
  } else {
    console.log('⚠️  No input provided. Launching demo with built-in mock Swiggy link...\n');
    menuResult = getMockMenu('swiggy');
  }

  if (!menuResult || !menuResult.success) {
    console.error('\n❌ Import Failed:');
    console.error(menuResult?.error || 'Unknown error');
    if (menuResult?.suggestion) {
      console.log(`\n💡 Suggestion:\n${menuResult.suggestion}`);
    }
    process.exitCode = 1;
    return;
  }

  const totalWithImages = menuResult.categories.reduce((sum, cat) => 
    sum + cat.items.filter(it => it.image_url && it.image_url.length > 0).length, 0
  );

  // Display Extraction Summary
  console.log(`\n✅ Menu Extracted Successfully!`);
  if (menuResult.restaurant?.name) {
    console.log(`   Restaurant : ${menuResult.restaurant.name} (${menuResult.restaurant.city || 'India'})`);
  }
  console.log(`   Provider   : ${menuResult.provider?.toUpperCase()}`);
  console.log(`   Categories : ${menuResult.categoriesCount}`);
  console.log(`   Total Dishes: ${menuResult.itemsCount} (${totalWithImages} with food photos 📸)\n`);

  console.log('── Extracted Categories & Samples ────────────────────');
  menuResult.categories.forEach((cat, idx) => {
    console.log(`\n📂 [${idx + 1}] ${cat.name} (${cat.items.length} items)`);
    cat.items.slice(0, 3).forEach(item => {
      const dietaryIcon = item.dietary_type === 'veg' ? '🟢' : (item.dietary_type === 'non_veg' ? '🔴' : '⚪');
      const badgeText = item.badge ? ` [${item.badge}]` : '';
      const photoTag = item.image_url ? ' 📸' : '';
      console.log(`   ${dietaryIcon} ${item.name} - ₹${item.price}${badgeText}${photoTag}`);
      if (item.description) console.log(`      └─ ${item.description.slice(0, 70)}...`);
      if (item.image_url) console.log(`      📷 Image: ${item.image_url.slice(0, 75)}...`);
    });
    if (cat.items.length > 3) {
      console.log(`      ... and ${cat.items.length - 3} more items`);
    }
  });
  console.log('──────────────────────────────────────────────────────\n');

  if (dryRun) {
    console.log('🔍 DRY RUN complete. No changes were made to the database.');
    return;
  }

  const priceMultiplier = discountPercent > 0 ? (100 - discountPercent) / 100 : 1.0;
  if (discountPercent > 0) {
    console.log(`🏷️  Applying ${discountPercent}% Dine-in discount (multiplier: ${priceMultiplier})...`);
  }

  console.log(`💾 Committing menu to restaurant ID: ${restaurantId}...`);
  const applyResult = await applyMenuToRestaurant(restaurantId, menuResult, {
    clearExisting,
    priceMultiplier,
    userId: 'cli-admin'
  });

  console.log(`\n🎉 Success! Live DineWaves Menu Created:`);
  console.log(`   • Categories Created : ${applyResult.categoriesCount}`);
  console.log(`   • Items Created      : ${applyResult.itemsCount}`);
  console.log(`   • Restaurant ID      : ${applyResult.restaurantId}`);
  console.log(`\n👉 View in browser: http://localhost:3001/r/${applyResult.restaurantId}`);
  console.log(`👉 Edit in portal : http://localhost:3001/portal/\n`);
}

function printHelp() {
  console.log(`
Usage:
  node scripts/import-menu.js [options]

Options:
  --url <url>            Swiggy or Zomato restaurant page link
  --file <path>          Path to a local JSON or HTML file
  --mock [swiggy|zomato] Use built-in test mock menu (zero network required)
  --restaurant <id>      Target restaurant ID (defaults to primary restaurant in DB)
  --clear                Delete existing categories/dishes before importing
  --discount <percent>   Reduce prices by percentage for Dine-in (e.g. 15 for 15% off)
  --dry-run              Preview categories and dishes without writing to DB
  --help, -h             Show this help message
`);
}

main().catch(err => {
  console.error('\n❌ Unhandled Fatal Error:', err);
  process.exit(1);
});

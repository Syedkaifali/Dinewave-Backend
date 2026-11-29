const express = require('express');
const QRCode = require('qrcode');
const { db } = require('../config/db');

const router = express.Router();

const THEMES = new Set([
  'classic', 'dark', 'minimal', 'rustic', 'advanced', 'modern-dark',
  'vintage-sage', 'premium-card', 'luxury-cream', 'white-glass', 'sunset-blush',
  'imperial-onyx', 'arabian-nights', 'cafe-bistro', 'coastal-resort', 'grand-hotel', 'ember-crust',
  'tokyo-izakaya', 'french-patisserie', 'aurora-glass', 'gallery-grid', 'bento-mosaic',
  'magazine-spread', 'bistro-bookfold', 'elegant-noir-bookfold', 'warm-cream-bookfold', 'street-food-pop', 'classic-arched'
]);

const HOMEPAGE_PREVIEW_MENUS = {
  cafe: [
    { name: 'Coffee & Cold', items: [
      { name: 'Vanilla Cold Brew', description: 'Slow-steeped coffee, vanilla bean and sweet cream.', price: 199, badge: 'Popular', image_url: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=500&q=82' },
      { name: 'Classic Cappuccino', description: 'Double espresso with silky steamed milk.', price: 160, badge: 'Bestseller', image_url: 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=500&q=82' },
      { name: 'Matcha Strawberry Cloud', description: 'Ceremonial matcha, strawberry and cold foam.', price: 240, badge: 'New', image_url: 'https://images.unsplash.com/photo-1536013455962-2837c5449663?auto=format&fit=crop&w=500&q=82' }
    ] },
    { name: 'Bakery & Brunch', items: [
      { name: 'Avocado Sourdough', description: 'Hass avocado, feta and heirloom tomatoes.', price: 289, badge: 'Veg', image_url: 'https://images.unsplash.com/photo-1541519227354-08fa5d50c44d?auto=format&fit=crop&w=500&q=82' },
      { name: 'Blueberry Pancakes', description: 'Buttermilk stack, berry compote and maple.', price: 249, badge: 'Chef Pick', image_url: 'https://images.unsplash.com/photo-1528207776546-365bb710ee93?auto=format&fit=crop&w=500&q=82' },
      { name: 'Almond Croissant', description: 'Twice-baked croissant with almond frangipane.', price: 180, badge: 'Fresh', image_url: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=500&q=82' }
    ] }
  ],
  restaurant: [
    { name: 'Starters', items: [
      { name: 'Truffle Mushroom Toast', description: 'Wild mushrooms, truffle oil and parmesan.', price: 329, badge: 'Chef Pick', image_url: 'https://images.unsplash.com/photo-1606756790138-261d2b21cd75?auto=format&fit=crop&w=500&q=82' },
      { name: 'Tandoori Paneer Tikka', description: 'Charred cottage cheese, peppers and mint chutney.', price: 360, badge: 'Popular', image_url: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=500&q=82' },
      { name: 'Smoked Chicken Kebab', description: 'Clay-oven chicken with pickled onion.', price: 420, badge: 'Signature', image_url: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=500&q=82' }
    ] },
    { name: 'Main Course', items: [
      { name: 'Butter Chicken', description: 'Tomato, cultured butter and fenugreek.', price: 520, badge: 'Bestseller', image_url: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=500&q=82' },
      { name: 'Wild Mushroom Risotto', description: 'Arborio rice, porcini and aged parmesan.', price: 480, badge: 'Veg', image_url: 'https://images.unsplash.com/photo-1476124369491-e7addf5db371?auto=format&fit=crop&w=500&q=82' },
      { name: 'Slow-Cooked Lamb Shank', description: 'Braised lamb, rosemary jus and mash.', price: 780, badge: 'Chef Pick', image_url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=82' }
    ] }
  ],
  hotel: [
    { name: 'All-Day Dining', items: [
      { name: 'Club Sandwich', description: 'Roast chicken, egg, lettuce and fries.', price: 540, badge: '24 Hours', image_url: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=500&q=82' },
      { name: 'Garden Caesar Salad', description: 'Romaine, parmesan, croutons and house dressing.', price: 440, badge: 'Light', image_url: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=500&q=82' },
      { name: 'Grilled Salmon', description: 'Lemon butter, asparagus and herb potatoes.', price: 920, badge: 'Chef Pick', image_url: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=500&q=82' }
    ] },
    { name: 'Room Service Favourites', items: [
      { name: 'Margherita Pizza', description: 'San Marzano tomato, basil and mozzarella.', price: 580, badge: 'Popular', image_url: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=500&q=82' },
      { name: 'Dal Khichdi', description: 'Comforting rice and lentils with ghee.', price: 390, badge: 'Comfort', image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=500&q=82' },
      { name: 'Chocolate Fondant', description: 'Warm chocolate centre and vanilla bean gelato.', price: 420, badge: 'Dessert', image_url: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=500&q=82' }
    ] }
  ],
  bar: [
    { name: 'Bar Bites', items: [
      { name: 'Truffle Parmesan Fries', description: 'Crisp fries, truffle oil and parmesan.', price: 320, badge: 'Popular', image_url: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=500&q=82' },
      { name: 'Peri-Peri Wings', description: 'Charred wings with smoked chilli glaze.', price: 460, badge: 'Spicy', image_url: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?auto=format&fit=crop&w=500&q=82' },
      { name: 'Loaded Nachos', description: 'Corn chips, beans, salsa and jalapeño.', price: 380, badge: 'Share', image_url: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?auto=format&fit=crop&w=500&q=82' }
    ] },
    { name: 'Cocktails & Zero Proof', items: [
      { name: 'Smoked Old Fashioned', description: 'Bourbon, bitters, orange and oak smoke.', price: 650, badge: 'Signature', image_url: 'https://images.unsplash.com/photo-1470337458703-46ad1756a187?auto=format&fit=crop&w=500&q=82' },
      { name: 'Kokum Highball', description: 'Gin, kokum shrub and sparkling tonic.', price: 590, badge: 'Local', image_url: 'https://images.unsplash.com/photo-1536935338788-846bb9981813?auto=format&fit=crop&w=500&q=82' },
      { name: 'Citrus Garden', description: 'Grapefruit, basil, lime and soda.', price: 290, badge: 'Zero Proof', image_url: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=500&q=82' }
    ] }
  ],
  casual: [
    { name: 'Street Favourites', items: [
      { name: 'Bombay Vada Pav', description: 'Spiced potato, garlic chutney and soft pav.', price: 120, badge: 'Bestseller', image_url: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=500&q=82' },
      { name: 'Paneer Kathi Roll', description: 'Charred paneer, onions and mint chutney.', price: 220, badge: 'Veg', image_url: 'https://images.unsplash.com/photo-1626776876729-bab4369a5a5a?auto=format&fit=crop&w=500&q=82' },
      { name: 'Crispy Chicken Burger', description: 'Buttermilk chicken, slaw and house sauce.', price: 280, badge: 'Popular', image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=500&q=82' }
    ] },
    { name: 'Combos & Coolers', items: [
      { name: 'Burger Meal Combo', description: 'Burger, masala fries and a cooler.', price: 399, badge: 'Value', image_url: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=500&q=82' },
      { name: 'Masala Lemonade', description: 'Fresh lime, cumin, mint and soda.', price: 110, badge: 'Refreshing', image_url: 'https://images.unsplash.com/photo-1523371054106-bbf80586c38c?auto=format&fit=crop&w=500&q=82' },
      { name: 'Mango Kulfi Stick', description: 'Slow-set mango and saffron kulfi.', price: 130, badge: 'Sweet', image_url: 'https://images.unsplash.com/photo-1570197788417-0e82375c9371?auto=format&fit=crop&w=500&q=82' }
    ] }
  ]
};

function getHomepagePreviewCategories(venue) {
  return (HOMEPAGE_PREVIEW_MENUS[venue] || []).map((category, categoryIndex) => ({
    id: `preview-${venue}-${categoryIndex}`,
    name: category.name,
    sort_order: categoryIndex,
    items: category.items.map((item, itemIndex) => ({
      ...item,
      id: `preview-${venue}-${categoryIndex}-${itemIndex}`,
      category_id: `preview-${venue}-${categoryIndex}`,
      sort_order: itemIndex,
      is_available: true
    }))
  }));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function safeIdentifier(value) {
  const id = String(value || '');
  return /^[A-Za-z0-9_-]{1,160}$/.test(id) ? id : '';
}

function normalizeDietaryType(value) {
  const type = String(value || '').trim().toLowerCase().replace('-', '_');
  return ['veg', 'non_veg', 'vegan', 'egg', 'unknown'].includes(type) ? type : 'unknown';
}

function safeImageUrl(value) {
  let url = String(value || '').trim();
  if (!url) return '';
  if (url.startsWith('//')) url = 'https:' + url;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    const h = parsed.hostname.toLowerCase();
    const isAllowed =
      h === 'images.unsplash.com' || h.endsWith('.unsplash.com') ||
      h === 'storage.googleapis.com' || h === 'firebasestorage.googleapis.com' ||
      h === 'lh3.googleusercontent.com' || h.endsWith('.googleusercontent.com') ||
      h === 'media-assets.swiggy.com' || h === 'images.swiggy.com' || h.endsWith('.swiggy.com') || h === 'swiggy.com' ||
      h === 'res.cloudinary.com' || h.endsWith('.cloudinary.com') || h === 'cloudinary.com' ||
      h === 'b.zmtcdn.com' || h.endsWith('.zmtcdn.com') || h === 'zmtcdn.com' ||
      h === 'im1.dineout.co.in' || h.endsWith('.dineout.co.in');
    return isAllowed ? parsed.href : '';
  } catch (_) {
    return '';
  }
}

function getPublicBaseUrl(req) {
  const configured = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/$/, '');
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') return 'https://www.dinewaves.com';
  return `${req.protocol}://${req.get('host')}`;
}

function safeDocumentUrl(value) {
  try {
    const parsed = new URL(String(value || ''));
    const allowedHosts = new Set(['storage.googleapis.com', 'firebasestorage.googleapis.com']);
    return parsed.protocol === 'https:' && allowedHosts.has(parsed.hostname) ? parsed.href : '';
  } catch (_) {
    return '';
  }
}

function getFoodPlaceholder(itemName, categoryName) {
  const name = String(itemName || '').toLowerCase();
  const cat = String(categoryName || '').toLowerCase();

  if (name.includes('biryani') || name.includes('rice') || name.includes('pulao')) {
    return 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=400&q=80';
  }
  if (name.includes('paneer') || name.includes('kofta') || name.includes('tikka') || name.includes('mushroom')) {
    return 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=400&q=80';
  }
  if (name.includes('chicken') || name.includes('lamb') || name.includes('meat') || name.includes('kebab') || name.includes('rogan') || name.includes('mutton') || name.includes('fish')) {
    return 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=400&q=80';
  }
  if (name.includes('naan') || name.includes('roti') || name.includes('paratha') || name.includes('bread') || name.includes('kulcha')) {
    return 'https://images.unsplash.com/photo-1608039829572-78524f79c4c7?auto=format&fit=crop&w=400&q=80';
  }
  if (name.includes('soup') || name.includes('shorba')) {
    return 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80';
  }
  if (name.includes('salad') || name.includes('veg') || name.includes('spring roll') || name.includes('springroll')) {
    return 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=400&q=80';
  }
  if (name.includes('chaas') || name.includes('lassi') || name.includes('chai') || name.includes('tea') || name.includes('coffee') || name.includes('soda') || name.includes('beverage') || name.includes('drink') || cat.includes('beverage') || cat.includes('drink')) {
    return 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=400&q=80';
  }
  if (name.includes('jamun') || name.includes('malai') || name.includes('halwa') || name.includes('kulfi') || name.includes('cake') || name.includes('dessert') || name.includes('sweet') || name.includes('ice cream') || cat.includes('dessert') || cat.includes('sweet')) {
    return 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=400&q=80';
  }
  
  if (cat.includes('starter') || cat.includes('appetizer')) {
    return 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=400&q=80';
  }
  if (cat.includes('main')) {
    return 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=400&q=80';
  }
  if (cat.includes('bread')) {
    return 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=400&q=80';
  }

  return 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=400&q=80';
}

function safeColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#C8411A';
}

function isRestaurantOpen(hoursStr, referenceTime = new Date(), timeZone = 'Asia/Kolkata') {
  if (!hoursStr) return true;
  const cleanHours = hoursStr.trim().toLowerCase().replace(/[–—]/g, '-');
  if (cleanHours === 'closed' || cleanHours === 'none') return false;

  // Try to parse range: e.g. "11:00 AM - 10:00 PM" or "09:00 - 23:00"
  const parts = cleanHours.split('-');
  if (parts.length !== 2) return false;

  const parseTime = (timeStr) => {
    const t = timeStr.trim();
    const match12 = t.match(/^(\d+)(?::(\d+))?\s*(am|pm)$/);
    if (match12) {
      let hours = parseInt(match12[1], 10);
      const minutes = match12[2] ? parseInt(match12[2], 10) : 0;
      const ampm = match12[3];
      if (ampm === 'pm' && hours < 12) hours += 12;
      if (ampm === 'am' && hours === 12) hours = 0;
      return hours * 60 + minutes;
    }

    const match24 = t.match(/^(\d+)(?::(\d+))?$/);
    if (match24) {
      const hours = parseInt(match24[1], 10);
      const minutes = match24[2] ? parseInt(match24[2], 10) : 0;
      return hours * 60 + minutes;
    }

    return null;
  };

  const startMin = parseTime(parts[0]);
  const endMin = parseTime(parts[1]);

  if (startMin === null || endMin === null) return false;

  let currentHour;
  let currentMin;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(referenceTime);
    currentHour = Number(parts.find(part => part.type === 'hour')?.value);
    currentMin = Number(parts.find(part => part.type === 'minute')?.value);
  } catch (_) {
    currentHour = referenceTime.getHours();
    currentMin = referenceTime.getMinutes();
  }
  const currentTotalMin = currentHour * 60 + currentMin;

  if (startMin <= endMin) {
    return currentTotalMin >= startMin && currentTotalMin <= endMin;
  } else {
    // Overnights: e.g. "11:00 PM - 03:00 AM" (startMin > endMin)
    return currentTotalMin >= startMin || currentTotalMin <= endMin;
  }
}

async function getActiveRestaurantBySlug(slug) {
  const restSnap = await db.collection('restaurants').where('slug', '==', slug).get();
  if (restSnap.empty) return null;
  
  const restaurant = { ...restSnap.docs[0].data(), id: restSnap.docs[0].id };
  let isActive = restaurant.active === true || restaurant.active === 1 || restaurant.active === "1";
  
  // Billing fallback: check owner subscription status
  if (!isActive && restaurant.owner_id) {
    const ownerDoc = await db.collection('users').doc(restaurant.owner_id).get();
    if (ownerDoc.exists) {
      const ownerData = ownerDoc.data();
      const status = String(ownerData.subscription_status || '').trim().toLowerCase();
      if (['active', 'trialing'].includes(status)) {
        isActive = true;
      }
    }
  }
  
  if (!isActive) return { inactive: true };
  return restaurant;
}

// Get menu data by slug
router.get('/:slug/data', async (req, res) => {
  try {
    const { slug } = req.params;
    
    const restaurant = await getActiveRestaurantBySlug(slug);
    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }
    if (restaurant.inactive) {
      return res.status(403).json({ error: 'This menu is currently offline.' });
    }

    const categoriesSnap = await db.collection('categories')
      .where('restaurant_id', '==', restaurant.id)
      .orderBy('sort_order')
      .get();

    const itemsSnap = await db.collection('items')
      .where('restaurant_id', '==', restaurant.id)
      .get();

    const publicRestaurant = {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      tagline: restaurant.tagline || '',
      address: restaurant.address || '',
      phone: restaurant.phone || '',
      hours: restaurant.hours || '',
      currency: restaurant.currency || '₹',
      brand_color: safeColor(restaurant.brand_color),
      theme: THEMES.has(restaurant.theme) ? restaurant.theme : 'classic',
      is_table_ordering_enabled: restaurant.is_table_ordering_enabled === true,
      table_count: Number(restaurant.table_count) || 0
    };
    const publicItems = itemsSnap.docs
      .map(d => ({ ...d.data(), id: d.id }))
      .filter(item => item.is_available !== false)
      .map(item => ({
        id: item.id,
        category_id: item.category_id,
        name: item.name,
        description: item.description || '',
        price: Number(item.price) || 0,
        badge: item.badge || '',
        dietary_type: item.dietary_type || 'unknown',
        image_url: safeImageUrl(item.image_url),
        sort_order: Number(item.sort_order) || 0
      }));

    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=30');
    res.json({
      restaurant: publicRestaurant,
      categories: categoriesSnap.docs.map(d => ({ id: d.id, name: d.data().name, sort_order: Number(d.data().sort_order) || 0 })),
      items: publicItems
    });
  } catch (err) {
    console.error('Menu data error:', err);
    res.status(500).json({ error: 'Unable to load menu.' });
  }
});

// Generate QR code
router.get('/:slug/qr', async (req, res) => {
  try {
    const { slug } = req.params;
    const menuUrl = `${getPublicBaseUrl(req)}/menu/${encodeURIComponent(slug)}`;

    const qrCode = await QRCode.toDataURL(menuUrl, {
      errorCorrectionLevel: 'H',
      type: 'image/png',
      quality: 0.95,
      margin: 2,
      width: 300
    });

    res.set('Cache-Control', 'public, max-age=3600'); // QR codes rarely change
    res.json({ qr: qrCode, url: menuUrl });
  } catch (err) {
    console.error('QR generation error:', err);
    res.status(500).json({ error: 'Unable to generate QR code.' });
  }
});

// Public menu page (HTML view for customers)
router.get('/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    const isOutreachSample = req.baseUrl === '/sample';
    let sampleData = null;
    let restaurant;

    if (isOutreachSample) {
      if (!/^[A-Za-z0-9_-]{20,40}$/.test(slug)) return res.status(404).send('<h1>Sample not found</h1>');
      const sampleDoc = await db.collection('sample_previews').doc(slug).get();
      if (!sampleDoc.exists) return res.status(404).send('<h1>Sample not found</h1>');
      sampleData = sampleDoc.data();
      if (sampleData.active !== true || Date.parse(sampleData.expires_at) <= Date.now()) return res.status(410).send('<h1>This sample has expired</h1><p>Please contact DineWaves for a fresh preview.</p>');
      restaurant = {
        id: `sample-${slug}`,
        slug,
        name: sampleData.restaurant_name,
        tagline: sampleData.tagline || 'A tailored digital menu preview',
        type: sampleData.venue,
        address: 'Private DineWaves sample',
        hours: '',
        currency: '₹',
        brand_color: safeColor(sampleData.brand_color),
        theme: THEMES.has(sampleData.theme) ? sampleData.theme : 'classic',
        table_count: 12,
        is_table_ordering_enabled: true,
        is_table_qr_enabled: false,
        payment_enabled: false,
        active: true
      };
    } else {
      restaurant = await getActiveRestaurantBySlug(slug);
      if (!restaurant) return res.status(404).send('<h1>Restaurant not found</h1>');
      if (restaurant.inactive) return res.status(403).send('<h1>This menu is currently offline.</h1>');
    }

    const isHomepagePreview = isOutreachSample || (req.query.preview === 'homepage' && slug === 'the-golden-fork');
    const requestedVenue = isOutreachSample ? sampleData.venue : req.query.venue;
    const previewVenue = Object.prototype.hasOwnProperty.call(HOMEPAGE_PREVIEW_MENUS, requestedVenue) ? requestedVenue : 'restaurant';
    let categories;

    if (isOutreachSample && Array.isArray(sampleData?.categories) && sampleData.categories.length > 0) {
      categories = sampleData.categories.map((cat, catIdx) => {
        const catId = cat.id || `sample-cat-${catIdx}`;
        return {
          id: catId,
          name: cat.name || 'Category',
          sort_order: cat.sort_order ?? catIdx,
          items: (cat.items || []).map((item, itemIdx) => ({
            ...item,
            id: item.id || `sample-item-${catIdx}-${itemIdx}`,
            category_id: catId,
            name: item.name || 'Dish',
            description: item.description || '',
            price: Number(item.price) || 0,
            badge: item.badge || '',
            dietary_type: item.dietary_type || 'unknown',
            image_url: item.image_url || '',
            sort_order: item.sort_order ?? itemIdx,
            is_available: item.is_available !== false
          }))
        };
      });
    } else if (isHomepagePreview) {
      categories = getHomepagePreviewCategories(previewVenue);
    } else {
      const categoriesSnap = await db.collection('categories').where('restaurant_id', '==', restaurant.id).orderBy('sort_order').get();
      const itemsSnap = await db.collection('items').where('restaurant_id', '==', restaurant.id).get();
      const itemsByCat = {};
      itemsSnap.docs.forEach(doc => {
        const item = doc.data();
        if (!itemsByCat[item.category_id]) itemsByCat[item.category_id] = [];
        itemsByCat[item.category_id].push({ ...item, id: doc.id });
      });
      categories = categoriesSnap.docs.map(doc => {
        const cat = doc.data();
        const items = (itemsByCat[doc.id] || []).filter(item => item.is_available !== false).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        return { ...cat, id: doc.id, items };
      });
    }

    // Generate QR code for the page footer/info
    const menuPath = isOutreachSample ? `/sample/${encodeURIComponent(slug)}` : `/menu/${encodeURIComponent(slug)}`;
    const menuUrl = `${getPublicBaseUrl(req)}${menuPath}`;
    const qrCode = await QRCode.toDataURL(menuUrl);

    // Build HTML
    const categoryColor = safeColor(restaurant.brand_color);

    // Check Menu Type
    const menuType = restaurant.menu_type || 'digital';
    
    if (menuType === 'pdf') {
      const pdfUrl = safeDocumentUrl(restaurant.menu_pdf_url);
      if (!pdfUrl) {
        return res.status(404).send('<h1>No valid PDF menu has been uploaded yet</h1>');
      }
      return res.redirect(pdfUrl);
    }

    if (menuType === 'images') {
      const menuImages = restaurant.menu_images || [];
      if (!menuImages.length) {
        return res.send('<h1>No menu images have been uploaded yet</h1>');
      }
      
      const layout = restaurant.menu_images_layout || 'horizontal';
      const transition = restaurant.menu_images_transition || 'slide';
      
      let swiperEffect = 'slide';
      let creativeEffectConfig = 'null';
      
      if (transition === 'fade') swiperEffect = 'fade';
      else if (transition === 'cube') swiperEffect = 'cube';
      else if (transition === 'coverflow') swiperEffect = 'coverflow';
      else if (transition === 'flip') swiperEffect = 'flip';
      else if (transition === 'creative') {
        swiperEffect = 'creative';
        creativeEffectConfig = `{
          limitProgress: 1,
          prev: {
            shadow: true,
            origin: 'left center',
            translate: ['-100%', 0, -200],
            rotate: [0, -90, 0],
            opacity: 0.5
          },
          next: {
            shadow: true,
            origin: 'right center',
            translate: ['100%', 0, -200],
            rotate: [0, 90, 0],
            opacity: 0.5
          }
        }`;
      }

      if (layout === 'vertical') {
        return res.send(`
<!DOCTYPE html>
<html>
<head>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-1WKKLXP3HJ"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-1WKKLXP3HJ');
  </script>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0">
  <title>${escapeHtml(restaurant.name)} - Menu</title>
  <meta name="description" content="View the digital menu for ${escapeHtml(restaurant.name)} on DineWaves.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700;800&family=Playfair+Display:wght@700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'DM Sans', sans-serif; background: #0f1016; color: #fff; min-height: 100vh; display: flex; flex-direction: column; overflow-x: hidden; overflow-y: auto; }
    .navbar { background: rgba(15,16,22,0.92); backdrop-filter: blur(10px); border-bottom: 1px solid rgba(255,255,255,0.08); padding: 16px; display: flex; align-items: center; justify-content: space-between; position: sticky; top: 0; z-index: 100; }
    .navbar-brand { font-family: 'Playfair Display', serif; font-size: 20px; font-weight: 800; color: ${categoryColor}; display: flex; align-items: center; gap: 8px; }
    
    .vertical-container { width: 100%; max-width: 800px; margin: 0 auto; padding: 20px 16px 40px; display: flex; flex-direction: column; gap: 24px; }
    .vertical-card { position: relative; width: 100%; border-radius: 16px; overflow: hidden; border: 1.5px solid rgba(255,255,255,0.08); box-shadow: 0 12px 36px rgba(0,0,0,0.4); background: #171821; transition: transform 0.3s; }
    .vertical-card:hover { transform: translateY(-4px); }
    .menu-img { width: 100%; height: auto; display: block; object-fit: contain; min-height: 250px; }
    .page-indicator { position: absolute; top: 12px; right: 12px; background: rgba(0,0,0,0.6); padding: 6px 12px; border-radius: 20px; font-size: 11px; font-weight: 700; color: rgba(255,255,255,0.9); backdrop-filter: blur(4px); }
    
    .scroll-tip { text-align: center; font-size: 12px; color: rgba(255,255,255,0.5); padding: 12px 0; display: flex; align-items: center; justify-content: center; gap: 6px; }
    .floating-top { position: fixed; bottom: 24px; right: 24px; width: 44px; height: 44px; border-radius: 50%; background: ${categoryColor}; color: #fff; display: flex; align-items: center; justify-content: center; border: none; cursor: pointer; box-shadow: 0 8px 24px ${categoryColor}4d; transition: all 0.2s; opacity: 0; pointer-events: none; z-index: 101; }
    .floating-top.visible { opacity: 1; pointer-events: auto; }
    .floating-top:hover { transform: scale(1.08); }
  </style>
</head>
<body>
  <h1 class="sr-only" style="display:none;">${escapeHtml(restaurant.name)} Menu</h1>
  <nav class="navbar">
    <div class="navbar-brand">
      <span class="material-symbols-outlined">restaurant_menu</span>
      <span>${escapeHtml(restaurant.name)}</span>
    </div>
    <div style="font-size: 13px; color: rgba(255,255,255,0.6); font-weight: 500;">Continuous Scroll</div>
  </nav>
  
  <div class="vertical-container">
    <div class="scroll-tip">
      <span class="material-symbols-outlined" style="font-size: 16px; animation: bounce 2s infinite;">arrow_downward</span>
      <span>Scroll down to browse pages • Pinch to zoom supported</span>
    </div>
    
    ${menuImages.map((img, idx) => `
      <div class="vertical-card">
        <img src="${escapeHtml(img.url)}" class="menu-img" alt="Menu Page ${idx + 1}" />
        <div class="page-indicator">Page ${idx + 1} of ${menuImages.length}</div>
      </div>
    `).join('')}
  </div>

  <button class="floating-top" id="scrollTopBtn" onclick="window.scrollTo({top:0, behavior:'smooth'})">
    <span class="material-symbols-outlined">arrow_upward</span>
  </button>
  
  <style>
    @keyframes bounce {
      0%, 20%, 50%, 80%, 100% { transform: translateY(0); }
      40% { transform: translateY(-4px); }
      60% { transform: translateY(-2px); }
    }
  </style>
  <script>
    const btn = document.getElementById('scrollTopBtn');
    window.addEventListener('scroll', () => {
      if (window.scrollY > 300) {
        btn.classList.add('visible');
      } else {
        btn.classList.remove('visible');
      }
    });
  </script>
</body>
</html>
        `);
      }

      // Horizontal Swiper layout (default)
      return res.send(`
<!DOCTYPE html>
<html>
<head>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-1WKKLXP3HJ"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-1WKKLXP3HJ');
  </script>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0">
  <title>${escapeHtml(restaurant.name)} - Menu</title>
  <meta name="description" content="View the digital menu for ${escapeHtml(restaurant.name)} on DineWaves.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700;800&family=Playfair+Display:wght@700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block" />
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/Swiper/11.0.5/swiper-bundle.min.css" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'DM Sans', sans-serif; background: #0f1016; color: #fff; min-height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
    .navbar { background: rgba(15,16,22,0.85); backdrop-filter: blur(10px); border-bottom: 1px solid rgba(255,255,255,0.08); padding: 16px; display: flex; align-items: center; justify-content: space-between; position: sticky; top: 0; z-index: 100; }
    .navbar-brand { font-family: 'Playfair Display', serif; font-size: 20px; font-weight: 800; color: ${categoryColor}; display: flex; align-items: center; gap: 8px; }
    
    .swiper-container-holder {
      flex: 1;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
      padding: 10px 0;
    }

    /* Core Swiper Styles Fallback (ensures horizontal layout even if CDN is blocked/slow) */
    .swiper {
      width: 100%;
      height: 100%;
      position: relative;
      overflow: hidden;
      list-style: none;
      display: block;
      z-index: 1;
    }
    
    /* Elegant fixed desktop size for coverflow/flip/cube/slide */
    @media (min-width: 769px) {
      .swiper {
        max-width: 900px;
        margin: 0 auto;
      }
    }
    
    /* 3D Cube Effect special sizing */
    .swiper.effect-cube {
      width: min(80vw, 380px);
      height: min(113vw, 537px);
      max-height: 80% !important;
      aspect-ratio: 1 / 1.414;
      margin: auto;
    }
    
    .swiper-wrapper {
      position: relative;
      width: 100%;
      height: 100%;
      z-index: 1;
      display: flex;
      flex-direction: row;
      transition-property: transform;
      box-sizing: content-box;
    }
    
    .swiper-slide {
      flex-shrink: 0;
      width: 100%;
      height: 100%;
      position: relative;
      transition-property: transform;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 0 16px;
      /* Prevent elements from being visible during flip/cube/fade rotations */
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
    }
    
    /* Coverflow slide adjustments */
    .swiper.effect-coverflow .swiper-slide {
      width: 80%;
      max-width: 420px;
    }
    
    /* Flip slide adjustments */
    .swiper.effect-flip .swiper-slide {
      width: 85%;
      max-width: 420px;
    }
    
    .swiper-zoom-container { 
      width: 100%; 
      height: 100%; 
      display: flex; 
      justify-content: center; 
      align-items: center; 
    }
    
    /* The core container enforcing uniform page sizing and aspect ratio */
    .menu-img-wrapper {
      width: 100%;
      height: 100%;
      max-width: 450px;
      max-height: 636px;
      aspect-ratio: 1 / 1.414; /* A4 aspect ratio keeps all pages perfectly consistent! */
      display: flex;
      justify-content: center;
      align-items: center;
      border-radius: 12px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.5);
      border: 1.5px solid rgba(255,255,255,0.1);
      background: #171821; /* fallback dark background for images */
      overflow: hidden;
    }
    
    /* Cube effect wraps directly without outer shadows since it has its own 3D shadow system */
    .swiper.effect-cube .menu-img-wrapper {
      max-width: 100%;
      max-height: 100%;
      border-radius: 4px;
      box-shadow: none;
      border: none;
    }
    
    .menu-img { 
      width: 100%;
      height: 100%;
      object-fit: contain; 
      display: block;
    }
    
    .swiper-pagination-bullet { background: #fff !important; opacity: 0.3; }
    .swiper-pagination-bullet-active { background: ${categoryColor} !important; opacity: 1; }
    .swiper-button-next, .swiper-button-prev { color: ${categoryColor} !important; }
    
    .zoom-tip { text-align: center; font-size: 12px; color: rgba(255,255,255,0.5); margin-bottom: 12px; display: flex; align-items: center; justify-content: center; gap: 6px; }
  </style>
</head>
<body>
  <h1 class="sr-only" style="display:none;">${escapeHtml(restaurant.name)} Menu</h1>
  <nav class="navbar">
    <div class="navbar-brand">
      <span class="material-symbols-outlined">restaurant_menu</span>
      <span>${escapeHtml(restaurant.name)}</span>
    </div>
    <div style="font-size: 13px; color: rgba(255,255,255,0.6); font-weight: 500;">Swipe View</div>
  </nav>
  
  <div class="swiper-container-holder">
    <div class="swiper effect-${transition}">
      <div class="swiper-wrapper">
        ${menuImages.map((img, idx) => `
          <div class="swiper-slide">
            <div class="menu-img-wrapper">
              <div class="swiper-zoom-container">
                <img src="${escapeHtml(img.url)}" class="menu-img" alt="Menu Page ${idx + 1}" />
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="swiper-pagination"></div>
      <div class="swiper-button-prev"></div>
      <div class="swiper-button-next"></div>
    </div>
  </div>
  
  <div class="zoom-tip">
    <span class="material-symbols-outlined" style="font-size: 16px;">zoom_in</span>
    <span>Swipe to browse • Pinch to zoom or double tap to expand pages</span>
  </div>
  
  <script src="https://cdnjs.cloudflare.com/ajax/libs/Swiper/11.0.5/swiper-bundle.min.js"></script>
  <script>
    const swiper = new Swiper('.swiper', {
      zoom: true,
      observer: true,
      observeParents: true,
      effect: '${swiperEffect}',
      creativeEffect: ${creativeEffectConfig},
      fadeEffect: {
        crossFade: true
      },
      coverflowEffect: {
        rotate: 30,
        stretch: 0,
        depth: 100,
        modifier: 1,
        slideShadows: true,
      },
      cubeEffect: {
        shadow: true,
        slideShadows: true,
        shadowOffset: 20,
        shadowScale: 0.94,
      },
      flipEffect: {
        slideShadows: true,
        limitRotation: true,
      },
      pagination: {
        el: '.swiper-pagination',
        clickable: true,
      },
      navigation: {
        nextEl: '.swiper-button-next',
        prevEl: '.swiper-button-prev',
      },
      keyboard: {
        enabled: true,
      },
    });
  </script>
</body>
</html>
      `);
    }

    const requestedTheme = !isOutreachSample && isHomepagePreview && THEMES.has(req.query.theme) ? req.query.theme : null;
    const theme = requestedTheme || (THEMES.has(restaurant.theme) ? restaurant.theme : 'classic');
    const themeClass = `theme-${theme}`;
    const isTableOrderingActive = isHomepagePreview || restaurant.is_table_ordering_enabled === true;
    const menuCurrency = isHomepagePreview ? '₹' : (restaurant.currency || '₹');
    const openStatus = isRestaurantOpen(restaurant.hours, new Date(), restaurant.timezone || 'Asia/Kolkata');
    const isClosed = restaurant.hours ? !openStatus : false;
    const analyticsHead = isHomepagePreview ? '' : `
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-1WKKLXP3HJ"><\/script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-1WKKLXP3HJ');
  <\/script>`;
    const paymentScript = isHomepagePreview ? '' : '<script src="https://checkout.razorpay.com/v1/checkout.js"></script>';
    const classicFlipFrame = theme === 'classic-arched' ? `<svg class="classic-flip-frame" viewBox="0 0 240 518" fill="none" aria-hidden="true"><path d="M14 504V150A130 130 0 0 1 120 40A130 130 0 0 1 226 150V504Z" stroke="#b8945a" stroke-width="1.2" opacity=".5"/><path d="M20 498V153A122 122 0 0 1 120 49A122 122 0 0 1 220 153V498Z" stroke="#b8945a" stroke-width=".8" stroke-dasharray="3 2" opacity=".35"/><line x1="26" y1="155" x2="26" y2="492" stroke="#b8945a" stroke-width=".5" opacity=".2"/><line x1="214" y1="155" x2="214" y2="492" stroke="#b8945a" stroke-width=".5" opacity=".2"/><path d="M14 484c4 0 10 4 10 10s-6 10-10 10M226 484c-4 0-10 4-10 10s6 10 10 10" stroke="#b8945a" stroke-width=".8" opacity=".3"/><g transform="translate(120 28)" opacity=".6"><path d="m0-8 3 5h5L4 0l2 5-6-3-6 3 2-5-4-3h5Z" fill="#b8945a"/><circle r="1.5" fill="#fcfaf5" stroke="#b8945a" stroke-width=".5"/></g></svg>` : '';
    const classicFlipCoils = theme === 'classic-arched' ? `<div class="classic-flip-coils" aria-hidden="true">${Array.from({ length: 6 }, () => '<i></i>').join('')}</div>` : '';
    const classicFlipFooter = theme === 'classic-arched' ? '<div class="classic-flip-footer"><span>The Arched Signature Collection</span><i>✦ ✦ ✦</i></div>' : '';
    
    // Using the original template logic from the file
    let html = `
<!DOCTYPE html>
<html>
<head>
  ${analyticsHead}
  <meta charset="UTF-8">
  <meta name="referrer" content="no-referrer">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(restaurant.name)} - Digital Menu | Powered by DineWaves</title>
  <meta name="description" content="View the digital menu for ${escapeHtml(restaurant.name)}. Browse dishes, prices, and photos. Powered by DineWaves — premium digital QR menus for restaurants." />
  <meta name="robots" content="${isHomepagePreview ? 'noindex,nofollow' : 'index,follow'}" />
  <meta property="og:type" content="restaurant.menu" />
  <meta property="og:title" content="${escapeHtml(restaurant.name)} — Digital Menu" />
  <meta property="og:description" content="Browse the full menu for ${escapeHtml(restaurant.name)}. Powered by DineWaves." />
  <meta property="og:url" content="https://www.dinewaves.com/menu/${escapeHtml(restaurant.slug)}" />
  <meta property="og:image" content="https://www.dinewaves.com/images/og-social.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(restaurant.name)} — Digital Menu" />
  <meta name="twitter:image" content="https://www.dinewaves.com/images/og-social.png" />
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    "name": "${escapeHtml(restaurant.name)}",
    "url": "https://www.dinewaves.com/menu/${escapeHtml(restaurant.slug)}",
    "hasMenu": {
      "@type": "Menu",
      "name": "${escapeHtml(restaurant.name)} Menu",
      "url": "https://www.dinewaves.com/menu/${escapeHtml(restaurant.slug)}"
    }
  }
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Playfair+Display:ital,wght@0,700;0,800;1,400&family=Libre+Baskerville:wght@400;700&family=Inter:wght@400;500;600;700&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Nunito:wght@400;500;600;700&family=Caveat:wght@500;600;700&family=Karla:wght@400;500;600;700;800&family=Amiri:ital,wght@0,400;0,700;1,400&family=Marcellus&family=Marck+Script&family=Shippori+Mincho:wght@500;700&family=Zen+Maru+Gothic:wght@500;700&family=Quicksand:wght@400;500;600;700&family=Pacifico&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { min-height: 100%; }
    body { font-family: 'DM Sans', sans-serif; background: #f5f5f5; color: #1c1a18; line-height: 1.7; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
    .item-name, .item-desc, .section-name, .form-title {
      word-wrap: break-word;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    .restaurant-logo-container {
      display: flex;
      justify-content: center;
      margin-bottom: 16px;
    }
    .restaurant-logo {
      width: 90px;
      height: 90px;
      border-radius: 50%;
      object-fit: cover;
      border: 3px solid #FFFFFF;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
      background: #FFFFFF;
    }
    .restaurant-logo-placeholder {
      width: 80px;
      height: 80px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.12);
      border: 2px dashed rgba(255, 255, 255, 0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 28px;
      font-weight: 800;
      color: #FFFFFF;
      text-transform: uppercase;
      box-shadow: inset 0 0 10px rgba(0,0,0,0.1);
    }
    body.theme-classic { background: #f7f2ea; color: #1b1712; }
    body.theme-dark { background: #07101b; color: #e8eff9; }
    body.theme-minimal { background: #fafafa; color: #1d1d1d; }
    body.theme-rustic { background: #f8eee3; color: #41362c; }

    /* Mobile optimizations */
    @supports (padding: max(0px)) {
      body { padding: env(safe-area-inset-top, 0) env(safe-area-inset-right, 0) env(safe-area-inset-bottom, 0) env(safe-area-inset-left, 0); }
    }
    
    /* Prevent zoom on iOS */
    input, select, textarea { font-size: 16px !important; }
    * { -webkit-tap-highlight-color: transparent; }

    .header {
      background: ${categoryColor};
      color: #fff;
      padding: 42px 20px;
      text-align: center;
      border-bottom: 1px solid rgba(255,255,255,.18);
      box-shadow: 0 16px 40px rgba(0,0,0,.08);
    }
    .header h1 {
      font-size: 2.5em;
      margin-bottom: 12px;
      font-family: 'Playfair Display', serif;
      font-weight: 800;
      letter-spacing: .01em;
    }
    .header p {
      font-size: 1.05em;
      opacity: .92;
      max-width: 760px;
      margin: 0 auto;
    }
    .menu-nav-wrap {
      position: sticky;
      top: 0;
      z-index: 20;
      background: rgba(245,245,245,.92);
      backdrop-filter: blur(14px);
      border-bottom: 1px solid rgba(0,0,0,.06);
    }
    .category-strip {
      max-width: 960px;
      width: calc(100% - 48px);
      margin: 0 auto;
      display: flex;
      gap: 10px;
      overflow-x: auto;
      padding: 12px 0;
      scroll-snap-type: x proximity;
      -webkit-overflow-scrolling: touch;
    }
    .category-strip::-webkit-scrollbar { display: none; }
    .category-chip {
      flex: 0 0 auto;
      min-width: 128px;
      border: 1px solid rgba(0,0,0,.08);
      background: #fff;
      color: #1c1a18;
      border-radius: 16px;
      padding: 12px 14px;
      text-decoration: none;
      font: inherit;
      text-align: left;
      cursor: pointer;
      scroll-snap-align: start;
      box-shadow: 0 10px 24px rgba(0,0,0,.05);
    }
    .category-chip strong {
      display: block;
      font-size: .95em;
      line-height: 1.25;
      white-space: nowrap;
    }
    .category-chip span {
      display: block;
      color: #8b8680;
      font-size: .78em;
      margin-top: 3px;
    }

    .container {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px;
      width: calc(100% - 48px);
    }
    .section {
      margin-bottom: 30px;
      background: #fff;
      padding: 26px;
      border-radius: 20px;
      box-shadow: 0 18px 40px rgba(0,0,0,.06);
      border: 1px solid rgba(0,0,0,.05);
    }
    details.section { overflow: hidden; }
    details.section[open] { padding-bottom: 20px; }
    .section-title {
      font-size: 1.45em;
      color: ${categoryColor};
      margin-bottom: 18px;
      font-weight: 700;
      font-family: 'Playfair Display', serif;
      cursor: pointer;
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .section-title::-webkit-details-marker { display: none; }
    .section-name { min-width: 0; }
    .section-count {
      font-family: 'DM Sans', sans-serif;
      font-size: .56em;
      font-weight: 700;
      color: #8b8680;
      white-space: nowrap;
    }
    .chevron {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(0,0,0,.05);
      color: inherit;
      font-family: 'DM Sans', sans-serif;
      font-size: 18px;
      line-height: 1;
      transition: transform .18s ease;
    }
    details[open] .chevron { transform: rotate(180deg); }
    .section-items { display: grid; gap: 0; }
    .item-thumb {
      display: flex;
      width: 76px;
      height: 76px;
      border-radius: 12px;
      overflow: hidden;
      flex-shrink: 0;
      box-shadow: 0 4px 10px rgba(0,0,0,0.06);
    }
    .item-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .item {
      border-bottom: 1px solid rgba(0,0,0,.08);
      padding: 18px 0;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 18px;
      flex-wrap: wrap;
    }
    .item:last-child { border-bottom: none; }
    .item-info { flex: 1 1 240px; min-width: 220px; }
    .item-name {
      font-weight: 700;
      color: #1e1b18;
      margin-bottom: 8px;
      font-size: 1.05em;
    }
    .item-desc {
      font-size: .97em;
      color: #5f5b52;
      margin-bottom: 10px;
      line-height: 1.7;
    }
    .item-badge {
      display: inline-block;
      padding: 5px 12px;
      border-radius: 14px;
      font-size: .8em;
      font-weight: 600;
      margin-top: 6px;
    }
    .item-price {
      font-weight: 700;
      color: ${categoryColor};
      font-size: 1.15em;
      white-space: nowrap;
      margin-left: 18px;
      flex: 0 0 auto;
    }
    .footer {
      background: #fff;
      padding: 24px;
      text-align: center;
      border-radius: 20px;
      margin-top: 28px;
      box-shadow: 0 18px 40px rgba(0,0,0,.06);
      border: 1px solid rgba(0,0,0,.05);
    }
    .footer-info { color: #6b675e; margin-bottom: 12px; }
    .footer-info p { margin: 8px 0; font-size: 0.95em; }
    .currency { color: #8b8680; font-size: .94em; }

    body.theme-classic .header {
      background: linear-gradient(135deg, ${categoryColor} 0%, rgba(255,255,255,.32) 100%);
      color: #1b1712;
    }
    body.theme-classic .header h1 { color: #1b1712; }
    body.theme-classic .section { background: rgba(255,255,255,.98); border-color: #e8dcd1; box-shadow: 0 18px 40px rgba(0,0,0,.05); }
    body.theme-classic .item-badge { background: ${categoryColor}; color: #fff; }
    body.theme-classic .footer { background: #fff7f1; }
    body.theme-classic .item {
      display: flex;
      align-items: center;
      gap: 20px;
      padding: 16px 0;
      border-bottom: 1px dotted #e8dcd1;
    }
    body.theme-classic .item-thumb {
      width: 70px;
      height: 70px;
      border-radius: 50%; /* Classic circular layout */
      border: 2px solid ${categoryColor};
      box-shadow: 0 4px 12px rgba(0,0,0,0.08);
      flex-shrink: 0;
    }
    body.theme-classic .item-name {
      font-family: 'Playfair Display', serif;
      font-size: 1.15em;
    }

    body.theme-dark .header { background: ${categoryColor}; color: #fff; }
    body.theme-dark .section,
    body.theme-dark .footer { background: #111b28; border-color: rgba(255,255,255,.08); box-shadow: 0 18px 40px rgba(0,0,0,.32); }
    body.theme-dark .section-title,
    body.theme-dark .item-name { color: #f7f8fb; }
    body.theme-dark .item-desc,
    body.theme-dark .footer-info,
    body.theme-dark .currency { color: #a9b1c0; }
    body.theme-dark .item-badge { background: rgba(255,255,255,.08); color: #eef4ff; border: 1px solid rgba(255,255,255,.14); }
    body.theme-dark .item-price { color: ${categoryColor}; }
    body.theme-dark .footer { background: #0f1726; }
    body.theme-dark .item {
      display: grid;
      grid-template-columns: 1fr 100px;
      gap: 16px;
      align-items: center;
      background: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.05);
      border-radius: 16px;
      padding: 16px;
      margin-bottom: 16px;
      transition: all 0.2s ease;
    }
    body.theme-dark .item:hover {
      transform: translateY(-2px);
      border-color: ${categoryColor};
      box-shadow: 0 0 15px ${categoryColor}25;
    }
    body.theme-dark .item-thumb {
      grid-column: 2;
      width: 100px;
      height: 100px;
      border-radius: 12px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    body.theme-dark .item-info {
      grid-column: 1;
    }
    body.theme-dark .item-price-action {
      grid-column: 1 / span 2;
      display: flex;
      justify-content: space-between;
      margin-top: 10px;
      border-top: 1px solid rgba(255,255,255,0.05);
      padding-top: 10px;
    }

    body.theme-minimal .header { background: transparent; color: #1c1c1c; box-shadow: none; border-bottom: 1px solid rgba(28,28,28,.08); }
    body.theme-minimal .section,
    body.theme-minimal .footer { background: #fff; border: 1px solid #ece9e4; box-shadow: none; }
    body.theme-minimal .section-title,
    body.theme-minimal .item-name { font-family: 'Inter', sans-serif; color: #1c1c1c; }
    body.theme-minimal .item-badge { background: transparent; color: ${categoryColor}; border: 1px solid rgba(28,28,28,.12); }
    body.theme-minimal .footer { background: #fbfbfb; }
    body.theme-minimal .section-items {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 24px;
    }
    body.theme-minimal .item {
      display: flex;
      flex-direction: column; /* Modern minimal product card */
      background: #fff;
      border: 1px solid #ece9e4;
      border-radius: 0px; /* Sharp modernist corners */
      padding: 0;
      overflow: hidden;
      box-sizing: border-box;
      border-bottom: 1px solid #ece9e4;
    }
    body.theme-minimal .item-thumb {
      display: flex;
      width: 100%;
      height: 160px;
      border-radius: 0;
    }
    body.theme-minimal .item-info {
      padding: 16px;
      width: 100%;
    }
    body.theme-minimal .item-price-action {
      padding: 0 16px 16px 16px;
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    body.theme-rustic .header { background: #8d5f39; color: #fff; }
    body.theme-rustic .section { background: #fff4e8; border-color: #e7d1bc; }
    body.theme-rustic .section-title,
    body.theme-rustic .item-name { font-family: 'Libre Baskerville', serif; color: #5c402f; }
    body.theme-rustic .item-desc,
    body.theme-rustic .footer-info { color: #5b4a42; }
    body.theme-rustic .item-badge { background: #a6784f; color: #fff; }
    body.theme-rustic .footer { background: #f7eee4; }
    body.theme-rustic .item {
      display: flex;
      align-items: center;
      gap: 20px;
      padding: 20px;
      background: #fffdf5;
      border: 1px dashed #e7d1bc;
      border-radius: 12px;
      margin-bottom: 16px;
      flex-wrap: nowrap;
    }
    body.theme-rustic .item:nth-child(even) {
      flex-direction: row-reverse; /* Charming alternating alignment */
    }
    body.theme-rustic .item-thumb {
      display: flex;
      width: 90px;
      height: 90px;
      border-radius: 8px;
      background: #fff;
      padding: 5px;
      box-shadow: 2px 4px 10px rgba(0,0,0,0.08);
      transform: rotate(2deg);
      flex-shrink: 0;
    }
    body.theme-rustic .item:nth-child(even) .item-thumb {
      transform: rotate(-2deg);
    }

    body.theme-advanced {
      background: #fff6de;
      color: #151927;
    }
    body.theme-advanced .header {
      max-width: 900px;
      margin: 20px auto 0;
      width: calc(100% - 40px);
      border-radius: 28px;
      background: #fff;
      color: #151927;
      box-shadow: 0 24px 60px rgba(95,70,22,.12);
      border: 1px solid rgba(95,70,22,.08);
    }
    body.theme-advanced .header h1 { color: #151927; letter-spacing: 0; }
    body.theme-advanced .header p { color: #81786a; }
    body.theme-advanced .menu-nav-wrap {
      background: rgba(255,246,222,.84);
      border-bottom-color: rgba(95,70,22,.08);
    }
    body.theme-advanced .category-strip {
      max-width: 900px;
      gap: 14px;
      padding: 16px 0;
    }
    body.theme-advanced .category-chip {
      min-width: 138px;
      min-height: 94px;
      color: #fff;
      border: none;
      border-radius: 22px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      background:
        linear-gradient(180deg, rgba(21,25,39,.08), rgba(21,25,39,.68)),
        linear-gradient(135deg, ${categoryColor}, #f1b84b);
      box-shadow: 0 18px 34px rgba(95,70,22,.18);
    }
    body.theme-advanced .category-chip:nth-child(2n) {
      background:
        linear-gradient(180deg, rgba(21,25,39,.08), rgba(21,25,39,.72)),
        linear-gradient(135deg, #25324f, ${categoryColor});
    }
    body.theme-advanced .category-chip:nth-child(3n) {
      background:
        linear-gradient(180deg, rgba(21,25,39,.08), rgba(21,25,39,.68)),
        linear-gradient(135deg, #1a7a4a, #f0b44c);
    }
    body.theme-advanced .category-chip strong { font-size: 1.05em; }
    body.theme-advanced .category-chip span { color: rgba(255,255,255,.78); }
    body.theme-advanced .container { max-width: 900px; }
    body.theme-advanced .section {
      background: #fff;
      border: 1px solid rgba(95,70,22,.08);
      border-radius: 26px;
      box-shadow: 0 24px 60px rgba(95,70,22,.12);
    }
    body.theme-advanced .section-title {
      color: #151927;
      font-family: 'Playfair Display', serif;
      margin-bottom: 6px;
    }
    body.theme-advanced .section-count { color: #a18f70; }
    body.theme-advanced .chevron { background: #fff1c6; color: ${categoryColor}; }
    body.theme-advanced .item {
      align-items: center;
      border-bottom-color: rgba(95,70,22,.08);
      padding: 16px 0;
      flex-wrap: nowrap;
    }
    body.theme-advanced .item-info {
      border-left: 4px solid rgba(241,184,75,.36);
      padding-left: 14px;
    }
    body.theme-advanced .item-name { color: #151927; font-family: 'Playfair Display', serif; font-size: 1.16em; }
    body.theme-advanced .item-desc { color: #8b806f; }
    body.theme-advanced .item-badge {
      background: #fff1c6;
      color: ${categoryColor};
    }
    body.theme-advanced .item-price {
      font-size: 1.25em;
      color: #151927;
      background: #fff8df;
      border: 1px solid rgba(95,70,22,.08);
      border-radius: 16px;
      padding: 8px 12px;
      margin-left: 12px;
    }
    body.theme-advanced .footer {
      background: #fff;
      border-radius: 26px;
      border-color: rgba(95,70,22,.08);
    }

    /* ════════════════════════════════
       MODERN DARK THEME (Inspired by Image 1)
       ════════════════════════════════ */
    body.theme-modern-dark {
      background: #0B0E14;
      color: #E8EFF9;
    }
    body.theme-modern-dark .header {
      background: linear-gradient(135deg, #161B22 0%, #0B0E14 100%);
      color: #FFF;
      border-bottom: 1px solid rgba(255,255,255,.08);
      padding: 30px 20px;
    }
    body.theme-modern-dark .header h1 {
      color: #FFF;
      font-size: 2.2em;
      font-weight: 800;
      letter-spacing: -0.5px;
    }
    body.theme-modern-dark .header p {
      color: #9CA3AF;
      font-size: 1.05em;
    }
    body.theme-modern-dark .menu-nav-wrap {
      background: rgba(11, 14, 20, 0.9);
      border-bottom: 1px solid rgba(255,255,255,.08);
      backdrop-filter: blur(10px);
    }
    body.theme-modern-dark .category-chip {
      background: #161B22;
      color: #9CA3AF;
      border: 1px solid rgba(255,255,255,.08);
      border-radius: 12px;
      padding: 10px 16px;
      transition: all 0.2s ease;
    }
    body.theme-modern-dark .category-chip.active,
    body.theme-modern-dark .category-chip:hover {
      background: ${categoryColor};
      color: #FFF;
      border-color: ${categoryColor};
      box-shadow: 0 4px 12px rgba(255,87,34,0.2);
    }
    body.theme-modern-dark .container {
      max-width: 800px;
    }
    body.theme-modern-dark .section {
      background: #121620;
      border: 1px solid rgba(255,255,255,.06);
      border-radius: 20px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.25);
      padding: 24px;
      margin-bottom: 24px;
    }
    body.theme-modern-dark .section-title {
      border-bottom: 1px solid rgba(255,255,255,.08);
      padding-bottom: 12px;
      margin-bottom: 20px;
      color: #FFF;
    }
    body.theme-modern-dark .section-name {
      font-family: 'DM Sans', sans-serif;
      font-weight: 800;
      font-size: 1.3em;
    }
    body.theme-modern-dark .section-count {
      color: #9CA3AF;
    }
    body.theme-modern-dark .item {
      display: grid;
      grid-template-columns: 84px minmax(0,1fr) auto;
      align-items: center;
      gap: 16px;
      padding: 16px 0;
      border-bottom: 1px solid rgba(255,255,255,.06);
    }
    body.theme-modern-dark .item:last-child {
      border-bottom: none;
    }
    body.theme-modern-dark .item-thumb {
      display: flex;
      width: 84px;
      height: 84px;
      border-radius: 14px;
      overflow: hidden;
      background: #1A1F2C;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 24px;
      color: #FFF;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }
    body.theme-modern-dark .item-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    body.theme-modern-dark .item-name {
      color: #FFF;
      font-size: 1.15em;
      font-weight: 700;
      margin-bottom: 4px;
    }
    body.theme-modern-dark .item-desc {
      color: #9CA3AF;
      font-size: 0.95em;
      line-height: 1.5;
    }
    body.theme-modern-dark .item-badge {
      background: rgba(255,255,255,0.08);
      color: #FFF;
      border: 1px solid rgba(255,255,255,0.12);
    }
    body.theme-modern-dark .item-price {
      color: ${categoryColor};
      font-size: 1.25em;
      font-weight: 800;
    }
    body.theme-modern-dark .footer {
      background: #121620;
      border-color: rgba(255,255,255,.06);
      box-shadow: 0 10px 30px rgba(0,0,0,0.25);
    }
    body.theme-modern-dark .footer-info {
      color: #9CA3AF;
    }
    body.theme-modern-dark .add-to-cart-btn {
      background: ${categoryColor};
      color: #FFF;
      border-radius: 8px;
      padding: 8px 16px;
      font-weight: 700;
      border: none;
      box-shadow: 0 2px 8px rgba(255,87,34,0.15);
    }

    /* ════════════════════════════════
       VINTAGE SAGE THEME (Inspired by Image 2)
       ════════════════════════════════ */
    body.theme-vintage-sage {
      background: #F9F6F0;
      color: #2E3A2F;
    }
    body.theme-vintage-sage .header {
      background: #4E6E58;
      color: #FFF;
      padding: 40px 20px;
      text-align: center;
      border-bottom: 4px double #D1DBCF;
    }
    body.theme-vintage-sage .header h1 {
      font-family: 'Playfair Display', serif;
      color: #FFF;
      font-size: 2.4em;
      font-weight: 800;
    }
    body.theme-vintage-sage .header p {
      color: #E2EDE4;
      font-family: 'Playfair Display', serif;
      font-style: italic;
      font-size: 1.1em;
      margin-top: 6px;
    }
    body.theme-vintage-sage .menu-nav-wrap {
      background: rgba(249, 246, 240, 0.92);
      border-bottom: 2px solid #D1DBCF;
    }
    body.theme-vintage-sage .category-chip {
      background: transparent;
      color: #4E6E58;
      border: 1px solid #D1DBCF;
      border-radius: 20px;
      padding: 8px 16px;
      font-family: 'Playfair Display', serif;
      font-style: italic;
      font-weight: 700;
    }
    body.theme-vintage-sage .category-chip.active,
    body.theme-vintage-sage .category-chip:hover {
      background: #4E6E58;
      color: #FFF;
      border-color: #4E6E58;
    }
    body.theme-vintage-sage .container {
      max-width: 800px;
    }
    body.theme-vintage-sage .section {
      background: #FFF;
      border: 2px solid #E6DFD3;
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 28px;
      box-shadow: 0 4px 16px rgba(46,58,47,0.04);
    }
    body.theme-vintage-sage .section-title {
      border-bottom: 2px double #D1DBCF;
      padding-bottom: 12px;
      margin-bottom: 20px;
      color: #4E6E58;
      font-family: 'Playfair Display', serif;
    }
    body.theme-vintage-sage .section-name {
      font-family: 'Playfair Display', serif;
      font-weight: 800;
      font-size: 1.4em;
    }
    body.theme-vintage-sage .section-count {
      color: #707F71;
      font-family: 'Playfair Display', serif;
      font-style: italic;
    }
    body.theme-vintage-sage .item {
      display: grid;
      grid-template-columns: 80px minmax(0,1fr) auto;
      gap: 18px;
      align-items: center;
      padding: 18px 0;
      border-bottom: 1px dotted #D1DBCF;
    }
    body.theme-vintage-sage .item:last-child {
      border-bottom: none;
    }
    body.theme-vintage-sage .item-thumb {
      display: flex;
      width: 80px;
      height: 80px;
      border-radius: 50%;
      overflow: hidden;
      background: #E8EDE9;
      border: 2px solid #4E6E58;
      align-items: center;
      justify-content: center;
      font-family: 'Playfair Display', serif;
      font-weight: 800;
      font-size: 24px;
      color: #4E6E58;
    }
    body.theme-vintage-sage .item-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    body.theme-vintage-sage .item-name {
      color: #2E3A2F;
      font-family: 'Playfair Display', serif;
      font-size: 1.25em;
      font-weight: 800;
      margin-bottom: 4px;
    }
    body.theme-vintage-sage .item-desc {
      color: #707F71;
      font-size: 0.95em;
      line-height: 1.5;
    }
    body.theme-vintage-sage .item-badge {
      background: #E8EDE9;
      color: #4E6E58;
      border: 1px solid #D1DBCF;
      border-radius: 4px;
    }
    body.theme-vintage-sage .item-price {
      color: #4E6E58;
      font-size: 1.2em;
      font-weight: 800;
      font-family: 'Playfair Display', serif;
    }
    body.theme-vintage-sage .footer {
      background: #FFF;
      border: 2px solid #E6DFD3;
      box-shadow: 0 4px 16px rgba(46,58,47,0.04);
    }
    body.theme-vintage-sage .footer-info {
      color: #707F71;
    }
    body.theme-vintage-sage .add-to-cart-btn {
      background: transparent;
      color: #4E6E58;
      border: 1.5px solid #4E6E58;
      border-radius: 20px;
      padding: 6px 14px;
      font-weight: 700;
      transition: all 0.2s ease;
    }
    body.theme-vintage-sage .add-to-cart-btn:hover {
      background: #4E6E58;
      color: #FFF;
    }

    /* ════════════════════════════════
       PREMIUM CARD THEME (Luxurious Rectangular Cards & Slanted Typography)
       ════════════════════════════════ */
    body.theme-premium-card {
      background: #0D1117;
      color: #F3F4F6;
    }
    body.theme-premium-card .restaurant-logo-placeholder {
      background: #161B22;
      border: 2px solid rgba(245, 158, 11, 0.4);
      color: #F59E0B;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
    }
    body.theme-premium-card .restaurant-logo {
      border-color: #161B22;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
    }
    body.theme-premium-card .header {
      background: linear-gradient(135deg, #161B22 0%, #0D1117 100%);
      padding: 60px 20px;
      position: relative;
      overflow: hidden;
      border-bottom: 2px solid rgba(245, 158, 11, 0.3);
      box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    }
    body.theme-premium-card .header::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: linear-gradient(45deg, transparent 40%, rgba(245, 158, 11, 0.05) 50%, transparent 60%);
      pointer-events: none;
    }
    body.theme-premium-card .header h1 {
      font-family: 'DM Sans', sans-serif;
      font-size: 2.8em;
      font-weight: 800;
      color: #FFFFFF;
      text-transform: uppercase;
      letter-spacing: 2px;
      display: inline-block;
      position: relative;
      padding: 10px 30px;
      z-index: 1;
      margin-bottom: 12px;
    }
    body.theme-premium-card .header h1::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: linear-gradient(135deg, ${categoryColor} 0%, #F59E0B 100%);
      transform: skewX(-12deg);
      z-index: -1;
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    }
    body.theme-premium-card .header p {
      color: #9CA3AF;
      font-family: 'DM Sans', sans-serif;
      font-weight: 500;
      font-size: 1.1em;
      letter-spacing: 0.5px;
      margin-top: 15px;
    }
    body.theme-premium-card .menu-nav-wrap {
      background: rgba(13, 17, 23, 0.95);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      backdrop-filter: blur(10px);
    }
    body.theme-premium-card .category-chip {
      background: rgba(255, 255, 255, 0.04);
      color: #E5E7EB;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 8px;
      padding: 10px 18px;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }
    body.theme-premium-card .category-chip strong {
      color: #FFFFFF;
    }
    body.theme-premium-card .category-chip.active,
    body.theme-premium-card .category-chip:hover {
      background: linear-gradient(135deg, ${categoryColor} 0%, #F59E0B 100%);
      border-color: transparent;
      box-shadow: 0 4px 15px rgba(245, 158, 11, 0.3);
      transform: translateY(-2px);
    }
    body.theme-premium-card .category-chip.active strong,
    body.theme-premium-card .category-chip.active span,
    body.theme-premium-card .category-chip:hover strong,
    body.theme-premium-card .category-chip:hover span {
      color: #FFFFFF;
    }
    body.theme-premium-card .container {
      max-width: 850px;
    }
    body.theme-premium-card .section {
      background: transparent;
      border: none;
      box-shadow: none;
      padding: 0;
      margin-bottom: 40px;
    }
    body.theme-premium-card .section-title {
      border-bottom: none;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      position: relative;
    }
    body.theme-premium-card .section-name {
      font-family: 'DM Sans', sans-serif;
      font-weight: 800;
      font-size: 1.5em;
      color: #FFFFFF;
      text-transform: uppercase;
      letter-spacing: 1px;
      display: inline-block;
      position: relative;
      padding: 8px 20px;
      z-index: 1;
    }
    body.theme-premium-card .section-name::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: linear-gradient(135deg, ${categoryColor} 0%, rgba(245, 158, 11, 0.8) 100%);
      transform: skewX(-10deg);
      z-index: -1;
      border-radius: 6px;
    }
    body.theme-premium-card .section-count {
      color: #9CA3AF;
      font-family: 'DM Sans', sans-serif;
      font-weight: 600;
      font-size: 0.9em;
      background: rgba(255, 255, 255, 0.08);
      padding: 6px 14px;
      border-radius: 30px;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }
    body.theme-premium-card .section-items {
      display: grid;
      grid-template-columns: 1fr;
      gap: 20px;
    }
    body.theme-premium-card .item {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) auto !important;
      grid-template-rows: auto auto !important;
      gap: 12px !important;
      position: relative !important;
      background: #161B22 !important;
      border-radius: 16px !important;
      border: 1px solid rgba(255, 255, 255, 0.06) !important;
      padding: 20px !important;
      min-height: 140px !important;
      overflow: hidden !important;
      align-content: space-between !important;
      transition: transform 0.25s ease, border-color 0.25s ease !important;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2) !important;
      flex-direction: row !important;
    }
    body.theme-premium-card .item:hover {
      transform: translateY(-2px) !important;
      border-color: rgba(245, 158, 11, 0.3) !important;
    }
    body.theme-premium-card .item-info {
      grid-column: 1 !important;
      grid-row: 1 !important;
      z-index: 3 !important;
      max-width: 58% !important;
      width: auto !important;
    }
    @media(min-width: 769px) {
      body.theme-premium-card .item-info {
        max-width: 450px !important;
      }
    }
    body.theme-premium-card .item:not(:has(.item-thumb img)) .item-info {
      max-width: 100% !important;
    }
    body.theme-premium-card .item-thumb {
      position: absolute !important;
      top: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 40% !important;
      height: 100% !important;
      z-index: 1 !important;
      border-radius: 0 !important;
      background: transparent !important;
      border: none !important;
      display: block !important;
    }
    body.theme-premium-card .item-thumb img {
      width: 100% !important;
      height: 100% !important;
      object-fit: cover !important;
      display: block !important;
    }
    body.theme-premium-card .item-thumb::after {
      content: '' !important;
      position: absolute !important;
      top: 0 !important;
      left: -1px !important;
      right: 0 !important;
      bottom: 0 !important;
      background: linear-gradient(90deg, #161B22 15%, rgba(22, 27, 34, 0.4) 65%, transparent 100%) !important;
      z-index: 2 !important;
    }
    body.theme-premium-card .item-thumb:not(:has(img)) {
      display: none !important;
    }
    body.theme-premium-card .item-name {
      font-family: 'DM Sans', sans-serif;
      font-weight: 700;
      font-size: 1.2em;
      color: #FFFFFF;
      margin-bottom: 6px;
    }
    body.theme-premium-card .item-desc {
      color: #9CA3AF;
      font-size: 0.9em;
      line-height: 1.5;
      margin-bottom: 8px;
    }
    body.theme-premium-card .item-badge {
      background: rgba(255, 255, 255, 0.06);
      color: #F59E0B;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 4px;
      font-size: 0.75em;
      padding: 2px 8px;
      display: inline-block;
      margin-top: 4px;
      font-weight: 600;
    }
    body.theme-premium-card .item-price-action {
      grid-column: 1 / -1 !important;
      grid-row: 2 !important;
      z-index: 3 !important;
      display: flex !important;
      flex-direction: row !important;
      justify-content: space-between !important;
      align-items: center !important;
      margin-top: 12px !important;
      width: 100% !important;
    }
    body.theme-premium-card .item-price {
      font-family: 'DM Sans', sans-serif;
      font-weight: 800;
      font-size: 1.3em;
      color: #F59E0B;
    }
    body.theme-premium-card .item-price .currency {
      font-size: 0.8em;
      margin-right: 2px;
    }
    body.theme-premium-card .add-to-cart-btn {
      background: linear-gradient(135deg, ${categoryColor} 0%, #F59E0B 100%) !important;
      color: #FFFFFF !important;
      font-weight: 700 !important;
      border: none !important;
      border-radius: 24px !important;
      padding: 6px 20px !important;
      box-shadow: 0 4px 12px rgba(245, 158, 11, 0.25) !important;
      transition: all 0.2s ease !important;
      font-size: 0.9em !important;
      text-transform: uppercase !important;
      letter-spacing: 0.5px !important;
      cursor: pointer;
    }
    body.theme-premium-card .add-to-cart-btn:hover {
      transform: translateY(-1px) !important;
      box-shadow: 0 6px 16px rgba(245, 158, 11, 0.35) !important;
    }
    body.theme-premium-card .qty-adjuster {
      background: #1F2937 !important;
      border: 1px solid rgba(255, 255, 255, 0.15) !important;
      border-radius: 24px !important;
      display: inline-flex !important;
      align-items: center !important;
      overflow: hidden !important;
    }
    body.theme-premium-card .qty-btn {
      background: transparent;
      color: #FFFFFF;
      border: none;
      width: 32px;
      height: 32px;
      font-weight: 700;
      font-size: 1.1em;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.2s ease;
    }
    body.theme-premium-card .qty-btn:hover {
      background: rgba(255, 255, 255, 0.05);
    }
    body.theme-premium-card .qty-val {
      color: #FFFFFF;
      font-weight: 700;
      width: 24px;
      text-align: center;
      font-size: 0.95em;
    }
    body.theme-premium-card .footer {
      background: #161B22;
      border: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 16px;
      padding: 30px;
      margin-top: 40px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
    }
    body.theme-premium-card .footer-info {
      color: #9CA3AF;
    }
    body.theme-premium-card .footer-info strong {
      color: #FFFFFF;
    }
    body.theme-premium-card .cart-bar {
      background: rgba(22, 27, 34, 0.95);
      border-color: rgba(255, 255, 255, 0.08);
      color: #FFF;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
    }
    body.theme-premium-card .cart-bar-info {
      color: #F3F4F6;
    }
    body.theme-premium-card .cart-drawer {
      background: #0D1117;
      color: #F3F4F6;
    }
    body.theme-premium-card .drawer-header {
      border-bottom-color: rgba(255, 255, 255, 0.08);
    }
    body.theme-premium-card .close-drawer-btn:hover {
      color: #FFF;
    }
    body.theme-premium-card .drawer-item {
      border-bottom-color: rgba(255, 255, 255, 0.05);
    }
    body.theme-premium-card .item-notes-input {
      background: rgba(255, 255, 255, 0.03);
      border-color: rgba(255, 255, 255, 0.08);
      color: #FFF;
    }
    body.theme-premium-card .checkout-form-container {
      background: rgba(255, 255, 255, 0.01);
      border-top-color: rgba(255, 255, 255, 0.08);
    }
    body.theme-premium-card .input-group input, 
    body.theme-premium-card .input-group select {
      background: #161B22;
      border-color: rgba(255, 255, 255, 0.1);
      color: #FFF;
    }
    body.theme-premium-card .input-group input:focus, 
    body.theme-premium-card .input-group select:focus {
      border-color: #F59E0B;
    }
    body.theme-premium-card .tracking-card {
      background: #161B22;
      border-color: rgba(255, 255, 255, 0.08);
      color: #FFF;
    }
    body.theme-premium-card .tracking-header p {
      color: #9CA3AF;
    }
    body.theme-premium-card .order-summary-box {
      background: #0D1117;
      border-color: rgba(255, 255, 255, 0.08);
    }
    body.theme-premium-card .summary-line {
      color: #E5E7EB;
    }
    body.theme-premium-card .summary-line strong {
      color: #FFF;
    }
    body.theme-premium-card .summary-line.total {
      color: #F59E0B;
      border-top-color: rgba(255, 255, 255, 0.08);
    }
    body.theme-premium-card .summary-item-row {
      border-bottom-color: rgba(255, 255, 255, 0.04);
    }
    body.theme-premium-card .payment-section {
      border-top-color: rgba(255, 255, 255, 0.08);
    }
    body.theme-premium-card .back-to-menu-btn {
      background: transparent;
      color: #9CA3AF;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }
    body.theme-premium-card .back-to-menu-btn:hover {
      background: rgba(255, 255, 255, 0.05);
      color: #FFF;
    }
    body.theme-premium-card .success-checkmark .check-icon .icon-fix {
      background: #161B22;
    }

    /* ════════════════════════════════
       LUXURY CREAM THEME (Warm clay, cream arch card frame, faded white cards)
       ════════════════════════════════ */
    body.theme-luxury-cream {
      background-color: #9A6B56;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'%3E%3Cpath d='M10,20 Q30,5 50,20 Q30,35 10,20 Z' fill='none' stroke='rgba(255,255,255,0.04)' stroke-width='1.5'/%3E%3Cpath d='M90,80 Q70,95 50,80 Q70,65 90,80 Z' fill='none' stroke='rgba(255,255,255,0.04)' stroke-width='1.5'/%3E%3C/svg%3E");
      color: #5D3E31;
    }
    body.theme-luxury-cream .restaurant-logo-placeholder {
      background: #8C624E;
      border: 2px solid #5D3E31;
      color: #F7F4EB;
      box-shadow: 0 6px 16px rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .restaurant-logo {
      border-color: #F7F4EB;
      box-shadow: 0 6px 16px rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .container {
      max-width: 800px;
      background: #F7F4EB;
      border-radius: 60px 60px 24px 24px;
      padding: 40px 30px;
      border: 4px solid #F7F4EB;
      outline: 2px solid #85533F;
      outline-offset: -12px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
      margin-top: 30px;
      margin-bottom: 50px;
    }
    @media(max-width: 768px) {
      body.theme-luxury-cream .container {
        border-radius: 40px 40px 16px 16px;
        padding: 30px 20px;
        outline-offset: -8px;
        margin-top: 15px;
      }
    }
    body.theme-luxury-cream .header {
      background: transparent;
      box-shadow: none;
      border: none;
      padding: 30px 20px 20px;
      color: #5D3E31;
    }
    body.theme-luxury-cream .header h1 {
      font-family: 'Playfair Display', serif;
      font-size: 3.2em;
      font-weight: 700;
      color: #5D3E31;
      text-transform: capitalize;
      letter-spacing: 1px;
      margin-bottom: 8px;
    }
    body.theme-luxury-cream .header p {
      font-family: 'Playfair Display', serif;
      font-style: italic;
      font-weight: 500;
      font-size: 1.3em;
      color: #8C624E;
      opacity: 0.9;
      margin-top: 4px;
    }
    body.theme-luxury-cream .menu-nav-wrap {
      background: rgba(247, 244, 235, 0.95);
      border-bottom: 1px solid rgba(140, 98, 78, 0.15);
      backdrop-filter: blur(10px);
    }
    body.theme-luxury-cream .category-chip {
      background: rgba(140, 98, 78, 0.05);
      color: #5D3E31;
      border: 1px solid rgba(140, 98, 78, 0.2);
      border-radius: 30px;
      padding: 8px 16px;
      transition: all 0.3s ease;
    }
    body.theme-luxury-cream .category-chip strong {
      color: #5D3E31;
      font-family: 'Playfair Display', serif;
    }
    body.theme-luxury-cream .category-chip.active,
    body.theme-luxury-cream .category-chip:hover {
      background: #8C624E;
      border-color: #8C624E;
      box-shadow: 0 4px 12px rgba(140, 98, 78, 0.2);
      transform: translateY(-1px);
    }
    body.theme-luxury-cream .category-chip.active strong,
    body.theme-luxury-cream .category-chip.active span,
    body.theme-luxury-cream .category-chip:hover strong,
    body.theme-luxury-cream .category-chip:hover span {
      color: #FFFFFF;
    }
    body.theme-luxury-cream .section {
      background: transparent;
      border: none;
      box-shadow: none;
      padding: 0;
      margin-bottom: 40px;
    }
    body.theme-luxury-cream .section-title {
      border-bottom: 2px solid rgba(140, 98, 78, 0.2);
      padding-bottom: 12px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      position: relative;
    }
    body.theme-luxury-cream .section-name {
      font-family: 'Playfair Display', serif;
      font-weight: 700;
      font-size: 1.5em;
      color: #5D3E31;
      display: inline-block;
      position: relative;
      padding: 4px 12px;
      z-index: 1;
    }
    body.theme-luxury-cream .section-name::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(140, 98, 78, 0.08);
      transform: skewX(-12deg);
      z-index: -1;
      border-radius: 4px;
      border: 1px solid rgba(140, 98, 78, 0.2);
    }
    body.theme-luxury-cream .section-count {
      color: #8C624E;
      font-family: 'Playfair Display', serif;
      font-style: italic;
      font-weight: 600;
      font-size: 0.95em;
      background: #FFFFFF;
      padding: 4px 12px;
      border-radius: 20px;
      border: 1px solid rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .section-items {
      display: grid;
      grid-template-columns: 1fr;
      gap: 20px;
    }
    body.theme-luxury-cream .item {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) auto !important;
      grid-template-rows: auto auto !important;
      gap: 12px !important;
      position: relative !important;
      background: #FFFFFF !important;
      border-radius: 16px !important;
      border: 1px solid rgba(140, 98, 78, 0.15) !important;
      padding: 20px !important;
      min-height: 140px !important;
      overflow: hidden !important;
      align-content: space-between !important;
      transition: transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease !important;
      box-shadow: 0 4px 12px rgba(140, 98, 78, 0.04) !important;
      flex-direction: row !important;
    }
    body.theme-luxury-cream .item:hover {
      transform: translateY(-2px) !important;
      border-color: #8C624E !important;
      box-shadow: 0 8px 24px rgba(140, 98, 78, 0.1) !important;
    }
    body.theme-luxury-cream .item-info {
      grid-column: 1 !important;
      grid-row: 1 !important;
      z-index: 3 !important;
      max-width: 58% !important;
      width: auto !important;
    }
    @media(min-width: 769px) {
      body.theme-luxury-cream .item-info {
        max-width: 450px !important;
      }
    }
    body.theme-luxury-cream .item:not(:has(.item-thumb img)) .item-info {
      max-width: 100% !important;
    }
    body.theme-luxury-cream .item-thumb {
      position: absolute !important;
      top: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 40% !important;
      height: 100% !important;
      z-index: 1 !important;
      border-radius: 0 !important;
      background: transparent !important;
      border: none !important;
      display: block !important;
    }
    body.theme-luxury-cream .item-thumb img {
      width: 100% !important;
      height: 100% !important;
      object-fit: cover !important;
      display: block !important;
    }
    body.theme-luxury-cream .item-thumb::after {
      content: '' !important;
      position: absolute !important;
      top: 0 !important;
      left: -1px !important;
      right: 0 !important;
      bottom: 0 !important;
      background: linear-gradient(90deg, #FFFFFF 15%, rgba(255, 255, 255, 0.4) 65%, transparent 100%) !important;
      z-index: 2 !important;
    }
    body.theme-luxury-cream .item-thumb:not(:has(img)) {
      display: none !important;
    }
    body.theme-luxury-cream .item-name {
      font-family: 'Playfair Display', serif;
      font-weight: 700;
      font-size: 1.25em;
      color: #5D3E31;
      margin-bottom: 6px;
    }
    body.theme-luxury-cream .item-desc {
      color: #705F55;
      font-size: 0.9em;
      line-height: 1.55;
      margin-bottom: 8px;
    }
    body.theme-luxury-cream .item-badge {
      background: rgba(140, 98, 78, 0.08);
      color: #8C624E;
      border: 1px solid rgba(140, 98, 78, 0.15);
      border-radius: 4px;
      font-size: 0.75em;
      padding: 2px 8px;
      display: inline-block;
      margin-top: 4px;
      font-weight: 600;
    }
    body.theme-luxury-cream .item-price-action {
      grid-column: 1 / -1 !important;
      grid-row: 2 !important;
      z-index: 3 !important;
      display: flex !important;
      flex-direction: row !important;
      justify-content: space-between !important;
      align-items: center !important;
      margin-top: 12px !important;
      width: 100% !important;
    }
    body.theme-luxury-cream .item-price {
      font-family: 'Playfair Display', serif;
      font-weight: 700;
      font-size: 1.3em;
      color: #8C624E;
    }
    body.theme-luxury-cream .item-price .currency {
      font-size: 0.85em;
      margin-right: 2px;
      font-weight: 500;
    }
    body.theme-luxury-cream .add-to-cart-btn {
      background: #8C624E !important;
      color: #FFFFFF !important;
      font-weight: 700 !important;
      border: none !important;
      border-radius: 24px !important;
      padding: 6px 20px !important;
      box-shadow: 0 4px 10px rgba(140, 98, 78, 0.2) !important;
      transition: all 0.2s ease !important;
      font-size: 0.9em !important;
      text-transform: uppercase !important;
      letter-spacing: 0.5px !important;
      cursor: pointer;
    }
    body.theme-luxury-cream .add-to-cart-btn:hover {
      background: #5D3E31 !important;
      box-shadow: 0 6px 16px rgba(93, 62, 49, 0.3) !important;
      transform: translateY(-1px) !important;
    }
    body.theme-luxury-cream .qty-adjuster {
      background: #FFFFFF !important;
      border: 1px solid #8C624E !important;
      border-radius: 24px !important;
      display: inline-flex !important;
      align-items: center !important;
      overflow: hidden !important;
      box-shadow: 0 4px 10px rgba(140, 98, 78, 0.1) !important;
    }
    body.theme-luxury-cream .qty-btn {
      background: transparent;
      color: #5D3E31;
      border: none;
      width: 32px;
      height: 32px;
      font-weight: 700;
      font-size: 1.1em;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.2s ease;
    }
    body.theme-luxury-cream .qty-btn:hover {
      background: rgba(140, 98, 78, 0.08);
    }
    body.theme-luxury-cream .qty-val {
      color: #5D3E31;
      font-weight: 700;
      width: 24px;
      text-align: center;
      font-size: 0.95em;
    }
    body.theme-luxury-cream .footer {
      background: #FFFFFF;
      border: 1px solid rgba(140, 98, 78, 0.15);
      border-radius: 16px;
      padding: 30px;
      margin-top: 40px;
      box-shadow: 0 4px 15px rgba(140, 98, 78, 0.05);
    }
    body.theme-luxury-cream .footer-info {
      color: #705F55;
    }
    body.theme-luxury-cream .footer-info strong {
      color: #5D3E31;
    }
    body.theme-luxury-cream .cart-bar {
      background: rgba(247, 244, 235, 0.95);
      border-color: rgba(140, 98, 78, 0.2);
      color: #5D3E31;
      box-shadow: 0 10px 30px rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .cart-bar-info {
      color: #5D3E31;
    }
    body.theme-luxury-cream .cart-drawer {
      background: #F7F4EB;
      color: #5D3E31;
    }
    body.theme-luxury-cream .drawer-header {
      border-bottom-color: rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .close-drawer-btn:hover {
      color: #8C624E;
    }
    body.theme-luxury-cream .drawer-item {
      border-bottom-color: rgba(140, 98, 78, 0.1);
    }
    body.theme-luxury-cream .item-notes-input {
      background: #FFFFFF;
      border-color: rgba(140, 98, 78, 0.2);
      color: #5D3E31;
    }
    body.theme-luxury-cream .checkout-form-container {
      background: rgba(140, 98, 78, 0.02);
      border-top-color: rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .input-group input, 
    body.theme-luxury-cream .input-group select {
      background: #FFFFFF;
      border-color: rgba(140, 98, 78, 0.2);
      color: #5D3E31;
    }
    body.theme-luxury-cream .input-group input:focus, 
    body.theme-luxury-cream .input-group select:focus {
      border-color: #8C624E;
    }
    body.theme-luxury-cream .tracking-card {
      background: #FFFFFF;
      border-color: rgba(140, 98, 78, 0.15);
      color: #5D3E31;
    }
    body.theme-luxury-cream .tracking-header p {
      color: #705F55;
    }
    body.theme-luxury-cream .order-summary-box {
      background: #F7F4EB;
      border-color: rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .summary-line {
      color: #705F55;
    }
    body.theme-luxury-cream .summary-line strong {
      color: #5D3E31;
    }
    body.theme-luxury-cream .summary-line.total {
      color: #8C624E;
      border-top-color: rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .summary-item-row {
      border-bottom-color: rgba(140, 98, 78, 0.06);
    }
    body.theme-luxury-cream .payment-section {
      border-top-color: rgba(140, 98, 78, 0.15);
    }
    body.theme-luxury-cream .back-to-menu-btn {
      background: #FFFFFF;
      color: #705F55;
      border: 1px solid rgba(140, 98, 78, 0.2);
    }
    body.theme-luxury-cream .back-to-menu-btn:hover {
      background: #F7F4EB;
      color: #5D3E31;
    }
    body.theme-luxury-cream .success-checkmark .check-icon::before, 
    body.theme-luxury-cream .success-checkmark .check-icon::after {
      background: #FFFFFF;
    }
    body.theme-luxury-cream .success-checkmark .check-icon .icon-fix {
      background: #FFFFFF;
    }

    /* ═══════════════════════════════════════════════════════════════
       WHITE GLASS — Luxurious Glassmorphism for Cafés & Fine Dining
       ═══════════════════════════════════════════════════════════════ */

    @keyframes wg-shimmer {
      0% { background-position: -200% center; }
      100% { background-position: 200% center; }
    }

    body.theme-white-glass {
      display: grid !important;
      grid-template-columns: 360px 1fr !important;
      grid-template-rows: auto 1fr !important;
      height: 100vh !important;
      overflow: hidden !important;
      background: #FAF8F5 !important;
      color: #2C2C2C !important;
      font-family: 'Nunito', sans-serif !important;
      margin: 0 !important;
    }

    body.theme-white-glass::after {
      content: '' !important;
      position: fixed !important;
      bottom: -150px !important;
      left: -150px !important;
      width: 500px !important;
      height: 500px !important;
      background: radial-gradient(circle, rgba(197,164,126,0.12) 0%, transparent 70%) !important;
      pointer-events: none !important;
      z-index: 1 !important;
    }

    /* Left Column Sticky Header */
    body.theme-white-glass .header {
      grid-column: 1 !important;
      grid-row: 1 !important;
      height: auto !important;
      border-radius: 0 !important;
      border: none !important;
      border-right: 1px solid rgba(197,164,126,0.15) !important;
      border-bottom: 1px solid rgba(197,164,126,0.15) !important;
      background: rgba(255, 255, 255, 0.45) !important;
      backdrop-filter: blur(25px) !important;
      -webkit-backdrop-filter: blur(25px) !important;
      padding: 40px 30px 24px !important;
      margin: 0 !important;
      box-shadow: none !important;
      display: flex !important;
      flex-direction: column !important;
      align-items: center !important;
      text-align: center !important;
      z-index: 10 !important;
      box-sizing: border-box !important;
    }

    body.theme-white-glass .restaurant-logo-container {
      width: 90px !important;
      height: 90px !important;
      border-radius: 50% !important;
      padding: 4px !important;
      background: rgba(255, 255, 255, 0.6) !important;
      backdrop-filter: blur(10px) !important;
      border: 1px solid rgba(197,164,126,0.25) !important;
      box-shadow: 0 8px 24px rgba(197,164,126,0.1) !important;
      margin-bottom: 16px !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
    }

    body.theme-white-glass .restaurant-logo {
      width: 100% !important;
      height: 100% !important;
      border-radius: 50% !important;
      object-fit: cover !important;
    }

    body.theme-white-glass .header h1 {
      font-family: 'Cormorant Garamond', serif !important;
      font-weight: 700 !important;
      letter-spacing: 0.5px !important;
      color: #2C2C2C !important;
      font-size: 1.8em !important;
      margin: 0 0 6px 0 !important;
      text-shadow: 0 1px 1px rgba(255, 255, 255, 0.8) !important;
    }

    body.theme-white-glass .header p {
      font-family: 'Nunito', sans-serif !important;
      color: #6B6360 !important;
      font-size: 0.95em !important;
      line-height: 1.5 !important;
      margin: 0 !important;
    }

    /* Left Column Vertical Navigation */
    body.theme-white-glass .menu-nav-wrap {
      grid-column: 1 !important;
      grid-row: 2 !important;
      background: rgba(255, 255, 255, 0.45) !important;
      backdrop-filter: blur(25px) !important;
      -webkit-backdrop-filter: blur(25px) !important;
      border-right: 1px solid rgba(197,164,126,0.15) !important;
      border-top: none !important;
      border-bottom: none !important;
      height: 100% !important;
      overflow-y: auto !important;
      padding: 24px 0 !important;
      position: static !important;
      z-index: 10 !important;
      box-sizing: border-box !important;
    }

    body.theme-white-glass .category-strip {
      display: flex !important;
      flex-direction: column !important;
      gap: 12px !important;
      padding: 0 20px !important;
      width: 100% !important;
      box-sizing: border-box !important;
      overflow-x: visible !important;
      white-space: normal !important;
    }

    body.theme-white-glass .category-chip {
      width: 100% !important;
      min-width: auto !important;
      box-sizing: border-box !important;
      display: flex !important;
      flex-direction: column !important;
      align-items: flex-start !important;
      padding: 14px 20px !important;
      background: rgba(255, 255, 255, 0.4) !important;
      border: 1px solid rgba(255, 255, 255, 0.5) !important;
      border-radius: 16px !important;
      text-align: left !important;
      transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1) !important;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.02) !important;
    }

    body.theme-white-glass .category-chip strong {
      color: #2C2C2C !important;
      font-family: 'Cormorant Garamond', serif !important;
      font-size: 1.15em !important;
      font-weight: 700 !important;
      display: block !important;
      margin-bottom: 2px !important;
      transition: color 0.3s ease !important;
    }

    body.theme-white-glass .category-chip span {
      color: #6B6360 !important;
      font-size: 0.8em !important;
      font-weight: 600 !important;
      text-transform: uppercase !important;
      letter-spacing: 0.5px !important;
      transition: color 0.3s ease !important;
    }

    body.theme-white-glass .category-chip:hover,
    body.theme-white-glass .category-chip.active {
      background: rgba(255, 255, 255, 0.9) !important;
      border-color: #C5A47E !important;
      transform: translateX(5px) !important;
      box-shadow: 0 8px 24px rgba(197, 164, 126, 0.12) !important;
    }

    body.theme-white-glass .category-chip.active strong,
    body.theme-white-glass .category-chip:hover strong {
      color: #A8845C !important;
    }

    /* Right Column Main Scrolling Content with Faded Background Image */
    body.theme-white-glass .container {
      grid-column: 2 !important;
      grid-row: 1 / span 2 !important;
      height: 100vh !important;
      overflow-y: auto !important;
      padding: 50px 60px !important;
      margin: 0 !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
      background-image: 
        linear-gradient(to right, #FAF8F5 0%, rgba(250, 248, 245, 0.98) 18%, rgba(250, 248, 245, 0.8) 45%, rgba(250, 248, 245, 0.15) 100%), 
        url('/images/white-glass-bg.png') !important;
      background-position: right center !important;
      background-repeat: no-repeat !important;
      background-size: cover !important;
      background-attachment: local !important;
      border-radius: 0 !important;
      border: none !important;
      box-shadow: none !important;
      display: flex !important;
      flex-direction: column !important;
      gap: 50px !important;
      scroll-behavior: smooth !important;
    }

    /* Section Styling */
    body.theme-white-glass .section {
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      padding: 0 !important;
      margin: 0 !important;
      transition: none !important;
    }

    body.theme-white-glass .section:hover {
      transform: none !important;
      box-shadow: none !important;
    }

    body.theme-white-glass .section-title {
      font-family: 'Cormorant Garamond', serif !important;
      font-weight: 700 !important;
      color: #2C2C2C !important;
      font-size: 2em !important;
      letter-spacing: 0.5px !important;
      border-bottom: 2px solid rgba(197, 164, 126, 0.25) !important;
      padding-bottom: 12px !important;
      margin-bottom: 24px !important;
      display: flex !important;
      align-items: baseline !important;
      justify-content: space-between !important;
    }

    body.theme-white-glass .section-name {
      position: relative !important;
    }

    body.theme-white-glass .section-name::after {
      content: '' !important;
      position: absolute !important;
      bottom: -14px !important;
      left: 0 !important;
      width: 60px !important;
      height: 2px !important;
      background: #C5A47E !important;
    }

    body.theme-white-glass .section-count {
      font-size: 0.45em !important;
      color: #A8845C !important;
      font-weight: 600 !important;
      text-transform: uppercase !important;
      letter-spacing: 1px !important;
    }

    /* Cards Grid and Item Styling */
    body.theme-white-glass .section-items {
      display: grid !important;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)) !important;
      gap: 30px !important;
      padding: 10px 0 !important;
    }

    body.theme-white-glass .item {
      display: flex !important;
      flex-direction: column !important;
      justify-content: space-between !important;
      background: rgba(255, 255, 255, 0.45) !important;
      backdrop-filter: blur(25px) !important;
      -webkit-backdrop-filter: blur(25px) !important;
      border: 1px solid rgba(255, 255, 255, 0.6) !important;
      border-radius: 24px !important;
      padding: 24px !important;
      box-shadow: 0 10px 30px rgba(197, 164, 126, 0.03) !important;
      transition: all 0.4s cubic-bezier(0.25, 0.8, 0.25, 1) !important;
      position: relative !important;
      overflow: hidden !important;
      margin: 0 !important;
      height: 100% !important;
      box-sizing: border-box !important;
    }

    body.theme-white-glass .item:hover {
      transform: translateY(-6px) !important;
      border-color: rgba(197, 164, 126, 0.45) !important;
      box-shadow: 0 20px 40px rgba(197, 164, 126, 0.12) !important;
      background: rgba(255, 255, 255, 0.7) !important;
    }

    body.theme-white-glass .item-thumb {
      width: 100% !important;
      height: 200px !important;
      border-radius: 16px !important;
      overflow: hidden !important;
      margin-bottom: 20px !important;
      border: 1px solid rgba(255, 255, 255, 0.7) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.04) !important;
      position: relative !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      background: rgba(255, 255, 255, 0.2) !important;
    }

    body.theme-white-glass .item-thumb img {
      width: 100% !important;
      height: 100% !important;
      object-fit: cover !important;
      transition: transform 0.6s cubic-bezier(0.16, 1, 0.3, 1) !important;
    }

    body.theme-white-glass .item:hover .item-thumb img {
      transform: scale(1.08) !important;
    }

    body.theme-white-glass .item-thumb:not(:has(img)) {
      background: linear-gradient(135deg, #FAF8F5 0%, #EAE5DF 100%) !important;
    }

    body.theme-white-glass .item-thumb:not(:has(img)) span {
      font-family: 'Cormorant Garamond', serif !important;
      font-size: 2.8em !important;
      font-weight: 700 !important;
      color: #A8845C !important;
      text-shadow: 0 2px 4px rgba(255, 255, 255, 0.8) !important;
    }

    body.theme-white-glass .item-info {
      flex: 1 !important;
      display: flex !important;
      flex-direction: column !important;
      margin-bottom: 20px !important;
      width: 100% !important;
      max-width: 100% !important;
    }

    body.theme-white-glass .item-name {
      font-family: 'Cormorant Garamond', serif !important;
      font-weight: 700 !important;
      font-size: 1.35em !important;
      color: #2C2C2C !important;
      margin: 0 0 8px 0 !important;
      line-height: 1.3 !important;
    }

    body.theme-white-glass .item-desc {
      font-family: 'Nunito', sans-serif !important;
      color: #6B6360 !important;
      font-size: 0.9em !important;
      line-height: 1.55 !important;
      margin: 0 0 12px 0 !important;
      flex-grow: 1 !important;
    }

    body.theme-white-glass .item-badge {
      align-self: flex-start !important;
      background: rgba(197, 164, 126, 0.12) !important;
      color: #A8845C !important;
      border: 1px solid rgba(197, 164, 126, 0.25) !important;
      border-radius: 8px !important;
      padding: 4px 10px !important;
      font-size: 0.78em !important;
      font-weight: 600 !important;
      text-transform: uppercase !important;
      letter-spacing: 0.5px !important;
    }

    body.theme-white-glass .item-price-action {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      margin-top: auto !important;
      padding-top: 16px !important;
      border-top: 1px solid rgba(197, 164, 126, 0.12) !important;
      width: 100% !important;
    }

    body.theme-white-glass .item-price {
      font-family: 'Cormorant Garamond', serif !important;
      font-weight: 700 !important;
      color: #A8845C !important;
      font-size: 1.45em !important;
    }

    body.theme-white-glass .item-price .currency {
      font-size: 0.75em !important;
      margin-right: 2px !important;
    }

    /* Add To Cart & Qty Adjusters */
    body.theme-white-glass .add-to-cart-btn {
      background: rgba(255, 255, 255, 0.8) !important;
      color: #A8845C !important;
      border: 1px solid rgba(197, 164, 126, 0.3) !important;
      border-radius: 12px !important;
      font-family: 'Nunito', sans-serif !important;
      font-weight: 700 !important;
      padding: 8px 16px !important;
      transition: all 0.3s ease !important;
      box-shadow: 0 4px 12px rgba(197, 164, 126, 0.05) !important;
    }

    body.theme-white-glass .add-to-cart-btn:hover {
      background: linear-gradient(135deg, #C5A47E 0%, #A8845C 100%) !important;
      color: #FFFFFF !important;
      border-color: transparent !important;
      box-shadow: 0 6px 16px rgba(168, 132, 92, 0.22) !important;
    }

    body.theme-white-glass .qty-adjuster {
      background: rgba(255, 255, 255, 0.9) !important;
      border: 1px solid rgba(197, 164, 126, 0.3) !important;
      border-radius: 12px !important;
      display: flex !important;
      align-items: center !important;
    }

    body.theme-white-glass .qty-btn {
      color: #A8845C !important;
      padding: 6px 12px !important;
      font-weight: 700 !important;
    }

    body.theme-white-glass .qty-val {
      color: #2C2C2C !important;
      font-family: 'Nunito', sans-serif !important;
      font-weight: 700 !important;
      padding: 0 6px !important;
    }

    /* Sticky Footer */
    body.theme-white-glass .footer {
      grid-column: 2 !important;
      background: rgba(255, 255, 255, 0.4) !important;
      backdrop-filter: blur(20px) !important;
      -webkit-backdrop-filter: blur(20px) !important;
      border-top: 1px solid rgba(197, 164, 126, 0.15) !important;
      padding: 30px !important;
      text-align: center !important;
      color: #6B6360 !important;
      z-index: 5 !important;
    }

    /* Cart Sidebar & Elements */
    body.theme-white-glass .cart-toggle-btn {
      background: linear-gradient(135deg, #C5A47E 0%, #A8845C 100%) !important;
      color: #FFFFFF !important;
      border-radius: 20px !important;
      border: 1px solid rgba(255, 255, 255, 0.3) !important;
      box-shadow:
        0 8px 30px rgba(168, 132, 92, 0.3),
        inset 0 1px 0 rgba(255, 255, 255, 0.2) !important;
      font-family: 'Nunito', sans-serif !important;
      font-weight: 700 !important;
    }

    body.theme-white-glass .cart-sidebar {
      background: rgba(255, 255, 255, 0.65) !important;
      backdrop-filter: blur(25px) !important;
      -webkit-backdrop-filter: blur(25px) !important;
      border-left: 1px solid rgba(255, 255, 255, 0.5) !important;
      box-shadow: -10px 0 40px rgba(0,0,0,0.05) !important;
    }

    body.theme-white-glass .cart-header {
      border-bottom: 1px solid rgba(197, 164, 126, 0.15) !important;
    }

    body.theme-white-glass .cart-header h3 {
      font-family: 'Cormorant Garamond', serif !important;
      color: #2C2C2C !important;
      font-weight: 700 !important;
    }

    body.theme-white-glass .cart-item {
      border-bottom: 1px solid rgba(197, 164, 126, 0.06) !important;
    }

    body.theme-white-glass .cart-item-name {
      color: #2C2C2C !important;
      font-family: 'Cormorant Garamond', serif !important;
      font-weight: 600 !important;
    }

    body.theme-white-glass .cart-item-price {
      color: #A8845C !important;
      font-family: 'Cormorant Garamond', serif !important;
      font-weight: 700 !important;
    }

    body.theme-white-glass .checkout-modal {
      background: rgba(255, 255, 255, 0.6) !important;
      backdrop-filter: blur(25px) !important;
      -webkit-backdrop-filter: blur(25px) !important;
      border: 1px solid rgba(255, 255, 255, 0.6) !important;
      border-radius: 28px !important;
      box-shadow: 0 20px 50px rgba(197, 164, 126, 0.15) !important;
    }

    body.theme-white-glass .input-group input,
    body.theme-white-glass .input-group select {
      background: rgba(255, 255, 255, 0.5) !important;
      backdrop-filter: blur(8px) !important;
      -webkit-backdrop-filter: blur(8px) !important;
      border: 1px solid rgba(197, 164, 126, 0.25) !important;
      color: #2C2C2C !important;
      border-radius: 12px !important;
      font-family: 'Nunito', sans-serif !important;
    }

    body.theme-white-glass .input-group input:focus,
    body.theme-white-glass .input-group select:focus {
      border-color: #C5A47E !important;
      box-shadow: 0 0 0 3px rgba(197, 164, 126, 0.12) !important;
    }

    body.theme-white-glass .input-group input::placeholder {
      color: #A09892 !important;
    }

    body.theme-white-glass .tracking-card {
      background: rgba(255, 255, 255, 0.5) !important;
      backdrop-filter: blur(16px) !important;
      -webkit-backdrop-filter: blur(16px) !important;
      border: 1px solid rgba(255, 255, 255, 0.5) !important;
      border-radius: 20px !important;
      color: #2C2C2C !important;
      box-shadow: 0 8px 32px rgba(197, 164, 126, 0.08) !important;
    }

    body.theme-white-glass .tracking-header p {
      color: #6B6360 !important;
    }

    body.theme-white-glass .order-summary-box {
      background: rgba(255, 255, 255, 0.35) !important;
      backdrop-filter: blur(8px) !important;
      -webkit-backdrop-filter: blur(8px) !important;
      border: 1px solid rgba(255, 255, 255, 0.4) !important;
      border-radius: 16px !important;
    }

    body.theme-white-glass .summary-line {
      color: #6B6360 !important;
    }

    body.theme-white-glass .summary-line strong {
      color: #2C2C2C !important;
    }

    body.theme-white-glass .summary-line.total {
      color: #C5A47E !important;
      font-family: 'Cormorant Garamond', serif !important;
      font-weight: 700 !important;
      border-top-color: rgba(197, 164, 126, 0.15) !important;
    }

    body.theme-white-glass .summary-item-row {
      border-bottom-color: rgba(197, 164, 126, 0.06) !important;
    }

    body.theme-white-glass .payment-section {
      border-top-color: rgba(197, 164, 126, 0.15) !important;
    }

    body.theme-white-glass .back-to-menu-btn {
      background: rgba(255, 255, 255, 0.5) !important;
      backdrop-filter: blur(8px) !important;
      -webkit-backdrop-filter: blur(8px) !important;
      color: #6B6360 !important;
      border: 1px solid rgba(197, 164, 126, 0.2) !important;
      border-radius: 14px !important;
      font-family: 'Nunito', sans-serif !important;
      transition: all 0.3s ease !important;
    }

    body.theme-white-glass .back-to-menu-btn:hover {
      background: rgba(197, 164, 126, 0.1) !important;
      color: #2C2C2C !important;
      border-color: rgba(197, 164, 126, 0.35) !important;
    }

    body.theme-white-glass .success-checkmark .check-icon::before,
    body.theme-white-glass .success-checkmark .check-icon::after {
      background: #FFFFFF !important;
    }

    body.theme-white-glass .success-checkmark .check-icon .icon-fix {
      background: #FFFFFF !important;
    }

    body.theme-white-glass .checkout-btn,
    body.theme-white-glass .place-order-btn {
      background: linear-gradient(135deg, #C5A47E 0%, #A8845C 100%) !important;
      color: #FFFFFF !important;
      font-family: 'Nunito', sans-serif !important;
      font-weight: 700 !important;
      border-radius: 16px !important;
      border: none !important;
      box-shadow: 0 6px 20px rgba(197, 164, 126, 0.3) !important;
      letter-spacing: 0.5px !important;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
    }

    body.theme-white-glass .checkout-btn:hover,
    body.theme-white-glass .place-order-btn:hover {
      background: linear-gradient(135deg, #A8845C 0%, #8B6914 100%) !important;
      box-shadow: 0 8px 28px rgba(168, 132, 92, 0.4) !important;
      transform: translateY(-1px) !important;
    }

    body.theme-white-glass .form-title,
    body.theme-white-glass .input-group label {
      color: #4A4543 !important;
      font-family: 'Cormorant Garamond', serif !important;
      font-weight: 600 !important;
    }

    body.theme-white-glass .status-badge {
      background: rgba(197, 164, 126, 0.12) !important;
      color: #A8845C !important;
      border: 1px solid rgba(197, 164, 126, 0.2) !important;
      border-radius: 20px !important;
      font-weight: 700 !important;
      font-family: 'Nunito', sans-serif !important;
    }

    /* Responsive Overrides */
    @media (max-width: 991px) {
      body.theme-white-glass {
        display: block !important;
        background: #FAF8F5 !important;
        overflow-y: auto !important;
        height: auto !important;
      }

      body.theme-white-glass .header {
        border-radius: 0 0 24px 24px !important;
        margin: 0 0 16px 0 !important;
        border: none !important;
        border-bottom: 1px solid rgba(197, 164, 126, 0.15) !important;
        background: rgba(255, 255, 255, 0.45) !important;
        backdrop-filter: blur(25px) !important;
        -webkit-backdrop-filter: blur(25px) !important;
        padding: 30px 20px !important;
      }

      body.theme-white-glass .menu-nav-wrap {
        position: sticky !important;
        top: 0 !important;
        z-index: 999 !important;
        border-radius: 0 !important;
        border-top: 1px solid rgba(197, 164, 126, 0.1) !important;
        border-bottom: 1px solid rgba(197, 164, 126, 0.15) !important;
        background: rgba(255, 255, 255, 0.8) !important;
        backdrop-filter: blur(20px) !important;
        -webkit-backdrop-filter: blur(20px) !important;
        margin-bottom: 24px !important;
        height: auto !important;
        padding: 10px 0 !important;
        overflow-y: visible !important;
      }

      body.theme-white-glass .category-strip {
        display: flex !important;
        flex-direction: row !important;
        gap: 8px !important;
        overflow-x: auto !important;
        padding: 0 16px !important;
        white-space: nowrap !important;
      }

      body.theme-white-glass .category-chip {
        display: inline-flex !important;
        flex-direction: row !important;
        align-items: center !important;
        gap: 8px !important;
        padding: 8px 16px !important;
        border-radius: 12px !important;
        width: auto !important;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02) !important;
      }

      body.theme-white-glass .category-chip strong {
        margin-bottom: 0 !important;
        font-size: 0.95em !important;
      }

      body.theme-white-glass .category-chip span {
        font-size: 0.75em !important;
      }

      body.theme-white-glass .category-chip:hover,
      body.theme-white-glass .category-chip.active {
        transform: translateY(-2px) !important;
      }

      body.theme-white-glass .container {
        padding: 16px !important;
        margin: 0 !important;
        background-image: 
          linear-gradient(to right, #FAF8F5 0%, rgba(250, 248, 245, 0.98) 25%, rgba(250, 248, 245, 0.7) 70%, rgba(250, 248, 245, 0.3) 100%), 
          url('/images/white-glass-bg.png') !important;
        background-position: right center !important;
        background-repeat: no-repeat !important;
        background-size: cover !important;
        background-attachment: scroll !important;
        height: auto !important;
        overflow-y: visible !important;
        gap: 32px !important;
      }

      body.theme-white-glass .section-items {
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)) !important;
        gap: 20px !important;
      }

      body.theme-white-glass .footer {
        background: rgba(255, 255, 255, 0.45) !important;
        backdrop-filter: blur(25px) !important;
        -webkit-backdrop-filter: blur(25px) !important;
        padding: 24px !important;
      }
    }

    @media (max-width: 576px) {
      body.theme-white-glass .section-items {
        grid-template-columns: 1fr !important;
        gap: 16px !important;
      }

      body.theme-white-glass .item {
        padding: 16px !important;
        border-radius: 20px !important;
      }

      body.theme-white-glass .item-thumb {
        height: 160px !important;
        margin-bottom: 16px !important;
      }
    }

    /* ═══════════════════════════════════════════════════════════════
       SUNSET BLUSH — Editorial bento grid: hero spotlight + portrait tiles
       (unique layout — not list/cards/sidebar like other themes)
       ═══════════════════════════════════════════════════════════════ */

    body.theme-sunset-blush {
      --sb-ink: #1a0f14;
      --sb-muted: #6b4a55;
      --sb-paper: #f4ebe6;
      --sb-cream: #fff9f6;
      --sb-line: rgba(107, 45, 60, 0.14);
      background: var(--sb-paper);
      color: var(--sb-ink);
      font-family: 'DM Sans', sans-serif;
      padding-bottom: 100px;
    }

    /* —— Slim top masthead (horizontal, not centered hero) —— */
    body.theme-sunset-blush .header {
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      gap: 20px;
      text-align: left;
      padding: 18px clamp(16px, 4vw, 48px);
      margin: 0;
      max-width: none;
      width: 100%;
      background: var(--sb-ink);
      color: var(--sb-cream);
      border: none;
      border-bottom: 4px solid ${categoryColor};
      box-shadow: none;
      border-radius: 0;
    }

    body.theme-sunset-blush .restaurant-logo-container {
      margin: 0;
      flex-shrink: 0;
    }

    body.theme-sunset-blush .restaurant-logo,
    body.theme-sunset-blush .restaurant-logo-placeholder {
      width: 64px;
      height: 64px;
      border-radius: 12px;
      border: 2px solid rgba(255, 255, 255, 0.2);
      box-shadow: none;
      object-fit: cover;
    }

    body.theme-sunset-blush .restaurant-logo-placeholder {
      background: ${categoryColor};
      color: #fff;
      font-size: 22px;
      border-style: solid;
    }

    body.theme-sunset-blush .header h1 {
      font-family: 'Libre Baskerville', serif;
      font-size: clamp(1.35rem, 3.5vw, 2rem);
      font-weight: 700;
      color: #fff;
      margin: 0;
      line-height: 1.15;
      flex: 1;
      min-width: 0;
    }

    body.theme-sunset-blush .sb-header-text {
      flex: 1;
      min-width: 0;
    }

    body.theme-sunset-blush .sb-tagline {
      display: block;
      margin: 6px 0 0;
      font-family: 'Cormorant Garamond', serif;
      font-style: italic;
      font-size: 0.95em;
      font-weight: 500;
      color: rgba(255, 255, 255, 0.62);
      line-height: 1.4;
      max-width: 520px;
    }

    /* —— Category rail: numbered tabs + underline (not pill chips) —— */
    body.theme-sunset-blush .menu-nav-wrap {
      position: sticky;
      top: 0;
      z-index: 30;
      background: var(--sb-cream);
      border-bottom: 2px solid var(--sb-line);
      box-shadow: 0 8px 24px rgba(26, 15, 20, 0.06);
      backdrop-filter: none;
    }

    body.theme-sunset-blush .category-strip {
      max-width: 1280px;
      width: 100%;
      margin: 0 auto;
      padding: 0 clamp(12px, 3vw, 40px);
      gap: 0;
      counter-reset: sb-cat;
    }

    body.theme-sunset-blush .category-chip {
      counter-increment: sb-cat;
      min-width: auto;
      flex: 0 0 auto;
      border: none;
      border-radius: 0;
      background: transparent;
      box-shadow: none;
      padding: 14px 20px;
      border-bottom: 3px solid transparent;
      margin-bottom: -2px;
      transition: border-color 0.2s ease, color 0.2s ease;
    }

    body.theme-sunset-blush .category-chip::before {
      content: counter(sb-cat, decimal-leading-zero);
      display: block;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.12em;
      color: ${categoryColor};
      margin-bottom: 4px;
    }

    body.theme-sunset-blush .category-chip strong {
      font-family: 'Libre Baskerville', serif;
      font-size: 0.95em;
      color: var(--sb-ink);
      white-space: nowrap;
    }

    body.theme-sunset-blush .category-chip span {
      display: none;
    }

    body.theme-sunset-blush .category-chip:hover,
    body.theme-sunset-blush .category-chip.active {
      background: transparent;
      transform: none;
      box-shadow: none;
      border-bottom-color: ${categoryColor};
    }

    body.theme-sunset-blush .category-chip:hover strong,
    body.theme-sunset-blush .category-chip.active strong {
      color: ${categoryColor};
    }

    /* —— Main: full-bleed editorial sections, no boxed cards —— */
    body.theme-sunset-blush .container {
      max-width: 1280px;
      width: 100%;
      margin: 0 auto;
      padding: 32px clamp(12px, 3vw, 40px) 48px;
    }

    body.theme-sunset-blush .section {
      background: transparent;
      border: none;
      border-radius: 0;
      box-shadow: none;
      padding: 0;
      margin-bottom: 56px;
    }

    body.theme-sunset-blush .section-title {
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: end;
      gap: 16px;
      margin-bottom: 28px;
      padding-bottom: 0;
      border: none;
      font-family: inherit;
      cursor: default;
    }

    body.theme-sunset-blush .section-name {
      font-family: 'Libre Baskerville', serif;
      font-size: clamp(2rem, 5vw, 3.25rem);
      font-weight: 700;
      color: var(--sb-ink);
      line-height: 0.95;
      letter-spacing: -0.02em;
      grid-column: 1 / -1;
      grid-row: 1;
    }

    body.theme-sunset-blush .section-count {
      grid-column: 1;
      grid-row: 2;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--sb-muted);
      background: none;
      border: none;
      padding: 0;
    }

    body.theme-sunset-blush .section-title::after {
      content: '';
      grid-column: 2;
      grid-row: 2;
      height: 2px;
      background: linear-gradient(90deg, ${categoryColor}, transparent);
      margin-bottom: 6px;
    }

    body.theme-sunset-blush .chevron {
      display: none;
    }

    /* —— Bento grid: 1st item = wide spotlight, rest = portrait tiles —— */
    body.theme-sunset-blush .section-items {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 20px;
      align-items: stretch;
    }

    body.theme-sunset-blush .item-thumb {
      display: block !important;
    }

    body.theme-sunset-blush .item {
      position: relative;
      display: grid !important;
      grid-template-columns: 1fr !important;
      grid-template-rows: auto auto auto !important;
      gap: 0 !important;
      padding: 0 !important;
      margin: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      background: var(--sb-cream) !important;
      overflow: hidden;
      box-shadow: 0 16px 40px rgba(26, 15, 20, 0.08) !important;
      transition: transform 0.3s ease, box-shadow 0.3s ease !important;
      flex-wrap: nowrap !important;
      align-items: stretch !important;
    }

    body.theme-sunset-blush .item:hover {
      transform: translateY(-6px) !important;
      box-shadow: 0 24px 50px rgba(26, 15, 20, 0.14) !important;
    }

    /* Portrait image on top (4:5) */
    body.theme-sunset-blush .item-thumb {
      grid-row: 1;
      grid-column: 1;
      width: 100% !important;
      height: auto !important;
      min-width: 0 !important;
      aspect-ratio: 4 / 5;
      max-height: 340px;
      border-radius: 0 !important;
      overflow: hidden;
      background: linear-gradient(145deg, #e8d5cf, #d4b8ae) !important;
      position: relative !important;
    }

    body.theme-sunset-blush .item-thumb img {
      width: 100% !important;
      height: 100% !important;
      object-fit: cover !important;
      transition: transform 0.5s ease !important;
    }

    body.theme-sunset-blush .item:hover .item-thumb img {
      transform: scale(1.08);
    }

    body.theme-sunset-blush .item-thumb:not(:has(img)) {
      display: flex !important;
      align-items: center;
      justify-content: center;
    }

    body.theme-sunset-blush .item-thumb:not(:has(img)) span {
      font-family: 'Libre Baskerville', serif;
      font-size: 4rem;
      font-weight: 700;
      color: rgba(255, 255, 255, 0.55);
      opacity: 1;
    }

    /* Price + add overlaid on bottom of photo */
    body.theme-sunset-blush .item-price-action {
      grid-row: 1;
      grid-column: 1;
      align-self: end;
      z-index: 4;
      display: flex !important;
      flex-direction: row !important;
      justify-content: space-between !important;
      align-items: flex-end !important;
      width: 100% !important;
      margin: 0 !important;
      padding: 48px 14px 14px !important;
      border: none !important;
      background: linear-gradient(to top, rgba(26, 15, 20, 0.82) 0%, rgba(26, 15, 20, 0.2) 55%, transparent 100%) !important;
      pointer-events: none;
    }

    body.theme-sunset-blush .item-price-action > * {
      pointer-events: auto;
    }

    body.theme-sunset-blush .item-price {
      font-family: 'Libre Baskerville', serif;
      font-size: 1.5em;
      font-weight: 700;
      color: #fff !important;
      margin: 0 !important;
      text-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
    }

    body.theme-sunset-blush .item-price .currency {
      color: rgba(255, 255, 255, 0.85);
    }

    body.theme-sunset-blush .item-info {
      grid-row: 2;
      grid-column: 1;
      padding: 16px 16px 8px !important;
      flex: none !important;
      min-width: 0 !important;
      width: 100% !important;
    }

    body.theme-sunset-blush .item-name {
      font-family: 'Libre Baskerville', serif;
      font-size: 1.2em;
      font-weight: 700;
      color: var(--sb-ink);
      margin-bottom: 6px;
      line-height: 1.2;
    }

    body.theme-sunset-blush .item-desc {
      font-size: 0.86em;
      color: var(--sb-muted);
      line-height: 1.55;
      margin-bottom: 8px;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    body.theme-sunset-blush .item-badge {
      background: var(--sb-ink);
      color: #fff;
      border: none;
      border-radius: 4px;
      font-size: 0.65em;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      padding: 4px 8px;
    }

    /* Spacer row so price-action grid cell stacks correctly */
    body.theme-sunset-blush .order-action-btn-wrap {
      flex-shrink: 0;
    }

    body.theme-sunset-blush .add-to-cart-btn {
      background: #fff !important;
      color: var(--sb-ink) !important;
      border: none !important;
      border-radius: 8px !important;
      padding: 8px 14px !important;
      font-size: 0.75em !important;
      font-weight: 800 !important;
      letter-spacing: 0.06em !important;
      text-transform: uppercase !important;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2) !important;
    }

    body.theme-sunset-blush .add-to-cart-btn:hover {
      background: ${categoryColor} !important;
      color: #fff !important;
    }

    body.theme-sunset-blush .qty-adjuster {
      background: rgba(255, 255, 255, 0.95) !important;
      border-radius: 8px !important;
      border: none !important;
    }

    body.theme-sunset-blush .qty-btn {
      color: var(--sb-ink);
    }

    body.theme-sunset-blush .qty-val {
      color: var(--sb-ink);
      font-weight: 800;
    }

    /* —— Spotlight: first dish spans full width, image left / copy right —— */
    body.theme-sunset-blush .item:first-child {
      grid-column: 1 / -1;
      display: grid !important;
      grid-template-columns: 1.15fr 1fr !important;
      grid-template-rows: 1fr auto !important;
      min-height: 280px;
    }

    body.theme-sunset-blush .item:first-child .item-thumb {
      grid-column: 1;
      grid-row: 1 / 3;
      aspect-ratio: auto;
      max-height: none;
      min-height: 280px;
      clip-path: polygon(0 0, 100% 0, 92% 100%, 0 100%);
    }

    body.theme-sunset-blush .item:first-child .item-price-action {
      grid-column: 1;
      grid-row: 1;
      align-self: end;
      background: linear-gradient(90deg, rgba(26, 15, 20, 0.75) 0%, transparent 70%) !important;
      padding: 24px !important;
    }

    body.theme-sunset-blush .item:first-child .item-info {
      grid-column: 2;
      grid-row: 1 / 3;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 28px 24px !important;
      background: var(--sb-cream);
    }

    body.theme-sunset-blush .item:first-child .item-name {
      font-size: clamp(1.5rem, 3vw, 2.2rem);
    }

    body.theme-sunset-blush .item:first-child .item-desc {
      -webkit-line-clamp: 5;
      font-size: 0.95em;
    }

    /* Stagger tile heights for bento rhythm */
    body.theme-sunset-blush .item:nth-child(3n) .item-thumb {
      aspect-ratio: 1 / 1;
      max-height: 260px;
    }

    body.theme-sunset-blush .item:nth-child(3n+2) .item-thumb {
      aspect-ratio: 3 / 4;
    }

    /* —— Footer: horizontal info strip —— */
    body.theme-sunset-blush .footer {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 24px;
      text-align: left;
      background: var(--sb-ink);
      color: rgba(255, 255, 255, 0.75);
      border: none;
      border-radius: 0;
      margin: 48px calc(-1 * clamp(12px, 3vw, 40px)) 0;
      padding: 28px clamp(16px, 3vw, 40px);
      width: calc(100% + 2 * clamp(12px, 3vw, 40px));
      max-width: none;
      box-shadow: none;
    }

    body.theme-sunset-blush .footer-info {
      color: rgba(255, 255, 255, 0.7);
      margin: 0;
      text-align: left;
    }

    body.theme-sunset-blush .footer-info strong {
      color: #fff;
      font-family: 'Libre Baskerville', serif;
      font-size: 1.15em;
    }

    body.theme-sunset-blush .footer img {
      margin: 0 !important;
      border-radius: 8px !important;
      width: 88px !important;
    }

    body.theme-sunset-blush .footer > p:last-child {
      grid-column: 1 / -1;
      color: rgba(255, 255, 255, 0.4) !important;
      font-size: 0.75em !important;
      margin-top: 8px;
    }

    body.theme-sunset-blush .cart-bar {
      background: var(--sb-ink);
      border-color: rgba(255, 255, 255, 0.1);
      color: #fff;
    }

    body.theme-sunset-blush .cart-bar-info {
      color: #fff;
    }

    body.theme-sunset-blush .cart-view-btn {
      background: ${categoryColor};
      color: #fff;
      border-radius: 8px;
    }

    body.theme-sunset-blush .cart-drawer {
      background: var(--sb-cream);
      color: var(--sb-ink);
    }

    body.theme-sunset-blush .drawer-header {
      border-bottom-color: var(--sb-line);
    }

    body.theme-sunset-blush .drawer-header h3 {
      font-family: 'Libre Baskerville', serif;
    }

    body.theme-sunset-blush .close-drawer-btn:hover {
      color: ${categoryColor};
    }

    body.theme-sunset-blush .drawer-item {
      border-bottom-color: var(--sb-line);
    }

    body.theme-sunset-blush .item-notes-input,
    body.theme-sunset-blush .input-group input,
    body.theme-sunset-blush .input-group select {
      background: #fff;
      border-color: var(--sb-line);
      color: var(--sb-ink);
    }

    body.theme-sunset-blush .checkout-form-container {
      background: rgba(26, 15, 20, 0.03);
      border-top-color: var(--sb-line);
    }

    body.theme-sunset-blush .form-title {
      font-family: 'Libre Baskerville', serif;
    }

    body.theme-sunset-blush .tracking-card {
      background: #fff;
      border-color: var(--sb-line);
      color: var(--sb-ink);
    }

    body.theme-sunset-blush .tracking-header p {
      color: var(--sb-muted);
    }

    body.theme-sunset-blush .order-summary-box {
      background: var(--sb-paper);
      border-color: var(--sb-line);
    }

    body.theme-sunset-blush .summary-line {
      color: var(--sb-muted);
    }

    body.theme-sunset-blush .summary-line strong {
      color: var(--sb-ink);
    }

    body.theme-sunset-blush .summary-line.total {
      color: ${categoryColor};
      border-top-color: var(--sb-line);
    }

    body.theme-sunset-blush .summary-item-row {
      border-bottom-color: var(--sb-line);
    }

    body.theme-sunset-blush .payment-section {
      border-top-color: var(--sb-line);
    }

    body.theme-sunset-blush .place-order-btn {
      background: ${categoryColor} !important;
      border-radius: 8px !important;
    }

    body.theme-sunset-blush .back-to-menu-btn {
      background: #fff;
      color: var(--sb-muted);
      border: 1px solid var(--sb-line);
      border-radius: 8px;
    }

    body.theme-sunset-blush .success-checkmark .check-icon::before,
    body.theme-sunset-blush .success-checkmark .check-icon::after,
    body.theme-sunset-blush .success-checkmark .check-icon .icon-fix {
      background: var(--sb-cream);
    }

    @media (max-width: 900px) {
      body.theme-sunset-blush .section-items {
        grid-template-columns: 1fr;
      }

      body.theme-sunset-blush .item:first-child {
        grid-template-columns: 1fr !important;
        grid-template-rows: auto auto auto !important;
        min-height: 0;
      }

      body.theme-sunset-blush .item:first-child .item-thumb {
        grid-column: 1;
        grid-row: 1;
        min-height: 220px;
        clip-path: none;
      }

      body.theme-sunset-blush .item:first-child .item-price-action {
        grid-column: 1;
        grid-row: 1;
      }

      body.theme-sunset-blush .item:first-child .item-info {
        grid-column: 1;
        grid-row: 2;
        padding: 16px !important;
      }
    }

    @media (max-width: 768px) {
      body.theme-sunset-blush .header {
        flex-wrap: wrap;
        gap: 12px;
      }

      body.theme-sunset-blush .item {
        display: grid !important;
        flex-direction: unset !important;
        flex-wrap: nowrap !important;
      }

      body.theme-sunset-blush .footer {
        grid-template-columns: 1fr;
        text-align: center;
      }

      body.theme-sunset-blush .footer-info {
        text-align: center;
      }

      body.theme-sunset-blush .footer img {
        justify-self: center;
      }

      body.theme-sunset-blush .section-name {
        font-size: 2rem;
      }
    }

    @media(max-width:900px) {

      .container { padding: 18px; }
      .header { padding: 32px 16px; }
      .section { padding: 20px; }
      .item-price { margin-left: 0; }
      .header h1 { font-size: 2em; }
    }

    @media(max-width:768px) {
      body { font-size: 15px; }
      .header { padding: 28px 14px; }
      .header h1 { font-size: 1.8em; line-height: 1.2; }
      .header p { font-size: .95em; line-height: 1.6; }
      .container { padding: 16px; width: calc(100% - 32px); }
      .category-strip { width: calc(100% - 32px); }
      .section { border-radius: 16px; padding: 18px; margin-bottom: 18px; }
      .section-title { font-size: 1.3em; margin-bottom: 16px; }
      .item { flex-direction: column; gap: 12px; padding: 16px 0; }
      .item:last-child { border-bottom: none; }
      .item-info { flex: 0 1 auto; min-width: auto; width: 100%; }
      .item-name { font-size: 1em; margin-bottom: 6px; }
      .item-desc { font-size: .9em; margin-bottom: 8px; }
      .item-badge { font-size: .75em; padding: 4px 10px; }
      .item-price { font-size: 1.1em; margin-left: 0; margin-top: 0; }
      .item-price-action {
        display: flex !important;
        flex-direction: row !important;
        justify-content: space-between !important;
        align-items: center !important;
        width: 100% !important;
        margin-top: 8px !important;
      }
      body.theme-advanced .header { width: calc(100% - 28px); margin-top: 14px; border-radius: 22px; }
      body.theme-advanced .category-chip { min-width: 128px; min-height: 84px; border-radius: 18px; }
      body.theme-advanced .item { flex-wrap: wrap; align-items: flex-start; }
      body.theme-advanced .item-price { margin-left: 0; }
      .footer { padding: 16px; margin-top: 20px; }
      .footer-info p { margin: 6px 0; font-size: .9em; }
      .currency { font-size: .85em; }
    }

    @media(max-width:600px) {
      body { font-size: 14px; }
      .header { padding: 24px 12px; }
      .header h1 { font-size: 1.6em; margin-bottom: 8px; }
      .header p { font-size: .9em; }
      .container { padding: 12px; width: calc(100% - 24px); }
      .category-strip { width: calc(100% - 24px); }
      .section { border-radius: 14px; padding: 14px; margin-bottom: 14px; }
      .section-title { font-size: 1.15em; margin-bottom: 12px; }
      .item { padding: 12px 0; gap: 8px; }
      .item-name { font-size: .95em; }
      .item-desc { font-size: .85em; }
      .item-price { font-size: 1.05em; }
      .footer { padding: 14px; }
      .footer-info p { margin: 5px 0; font-size: .85em; }
    }

    @media(max-width:480px) {
      body { font-size: 13px; }
      .header { padding: 20px 10px; }
      .header h1 { font-size: 1.45em; margin-bottom: 6px; }
      .header p { font-size: .85em; }
      .container { padding: 10px; width: calc(100% - 20px); }
      .category-strip { width: calc(100% - 20px); }
      .section { border-radius: 12px; padding: 12px; margin-bottom: 12px; }
      .section-title { font-size: 1.15em; margin-bottom: 10px; }
      .item { padding: 10px 0; gap: 6px; }
      .item-name { font-size: .9em; margin-bottom: 4px; }
      .item-desc { font-size: .8em; margin-bottom: 6px; line-height: 1.5; }
      .item-badge { font-size: .7em; padding: 3px 8px; }
      .item-price { font-size: 1em; }
      .footer { padding: 12px; margin-top: 16px; }
      .footer-info p { margin: 4px 0; font-size: .8em; }
      .currency { font-size: .75em; }
    }

    /* Extra small - support for devices like iPhone SE */
    @media(max-width:375px) {
      body { font-size: 12px; }
      .header { padding: 18px 8px; }
      .header h1 { font-size: 1.35em; }
      .container { padding: 8px; width: calc(100% - 16px); }
      .section { padding: 10px; }
      .section-title { font-size: 1.05em; }
      .item { padding: 8px 0; }
      .item-name { font-size: .85em; }
      .item-desc { font-size: .75em; }
      .item-price { font-size: .95em; }
    }

    /* Premium advanced menu */
    body.theme-advanced {
      --adv-ink: #0f0f14;
      --adv-muted: #6b6460;
      --adv-soft: #faf8f3;
      --adv-gold: #d4a574;
      --adv-line: rgba(15,15,20,.12);
      background:
        radial-gradient(circle at 14% 6%, rgba(212,165,116,.22), transparent 32%),
        linear-gradient(180deg, #fefcf8 0%, #fffaf5 52%, #fefdf9 100%);
      color: var(--adv-ink);
      padding-bottom: 28px;
    }
    body.theme-advanced .header {
      width: min(900px, calc(100% - 56px));
      max-width: 900px;
      margin: 18px auto 0;
      padding: 32px 28px 26px;
      border: 1px solid rgba(255,255,255,.92);
      border-radius: 34px 34px 24px 24px;
      background:
        linear-gradient(180deg, rgba(255,255,255,.98), rgba(255,253,248,.94)),
        linear-gradient(135deg, rgba(212,165,116,.18), rgba(255,255,255,0));
      color: var(--adv-ink);
      box-shadow: 0 28px 70px rgba(15,15,20,.12);
      text-align: left;
    }
    body.theme-advanced .header::before {
      content: "Digital Menu";
      display: inline-flex;
      align-items: center;
      min-height: 26px;
      padding: 5px 12px;
      border-radius: 999px;
      background: #ffe8c7;
      color: #8b5a2b;
      font-size: 12px;
      font-weight: 900;
      letter-spacing: .04em;
      text-transform: uppercase;
      margin-bottom: 12px;
    }
    body.theme-advanced .header h1 {
      color: var(--adv-ink);
      font-size: clamp(32px, 7vw, 46px);
      line-height: 1.04;
      letter-spacing: 0;
      margin-bottom: 10px;
    }
    body.theme-advanced .header p {
      color: var(--adv-muted);
      font-size: 14px;
      line-height: 1.65;
      margin: 0;
      max-width: 720px;
    }
    body.theme-advanced .menu-nav-wrap {
      top: 0;
      margin-top: 12px;
      background: rgba(255,248,232,.88);
      border-bottom: 1px solid rgba(91,68,27,.08);
      backdrop-filter: blur(18px);
    }
    body.theme-advanced .category-strip {
      width: min(900px, calc(100% - 56px));
      max-width: 900px;
      padding: 14px 0;
      gap: 14px;
      overflow-x: auto;
      scroll-padding: 16px;
    }
    body.theme-advanced .category-chip {
      appearance: none;
      border: 0;
      min-width: 150px;
      min-height: 108px;
      border-radius: 28px;
      padding: 18px;
      cursor: pointer;
      color: #fff;
      text-align: left;
      background:
        linear-gradient(180deg, rgba(15,15,20,.12) 0%, rgba(15,15,20,.68) 100%),
        linear-gradient(135deg, #6b4d8f 0%, #d4a574 100%);
      box-shadow: 0 18px 38px rgba(15,15,20,.18);
      transition: transform .18s ease, box-shadow .18s ease, outline-color .18s ease;
    }
    body.theme-advanced .category-chip:nth-child(2n) {
      background:
        linear-gradient(180deg, rgba(15,15,20,.08), rgba(15,15,20,.64)),
        linear-gradient(135deg, #2d5a4f 0%, #c17d3a 100%);
    }
    body.theme-advanced .category-chip:nth-child(3n) {
      background:
        linear-gradient(180deg, rgba(15,15,20,.08), rgba(15,15,20,.68)),
        linear-gradient(135deg, #8b3a42 0%, #e89b6b 100%);
    }
    body.theme-advanced .category-chip strong {
      white-space: normal;
      color: #fff;
      font-family: 'Playfair Display', serif;
      font-size: 20px;
      line-height: 1.08;
      text-shadow: 0 1px 18px rgba(0,0,0,.22);
    }
    body.theme-advanced .category-chip span {
      color: rgba(255,255,255,.82);
      font-size: 11px;
      font-weight: 800;
      letter-spacing: .04em;
      text-transform: uppercase;
      margin-top: 8px;
    }
    body.theme-advanced .category-chip.active {
      transform: translateY(-3px);
      box-shadow: 0 26px 48px rgba(15,15,20,.24);
      outline: 3px solid rgba(212,165,116,.32);
      outline-offset: 4px;
    }
    body.theme-advanced .container {
      width: min(900px, calc(100% - 56px));
      max-width: 900px;
      padding: 14px 0 0;
    }
    body.theme-advanced .section {
      border: 1px solid var(--adv-line);
      border-radius: 30px;
      background: rgba(255,255,255,.97);
      box-shadow: 0 22px 54px rgba(15,15,20,.1);
      padding: 0;
      margin-bottom: 18px;
      overflow: hidden;
    }
    body.theme-advanced details.section[open] { padding-bottom: 8px; }
    body.theme-advanced .section-title {
      min-height: 76px;
      margin: 0;
      padding: 22px 20px;
      color: var(--adv-ink);
      font-family: 'Playfair Display', serif;
      font-size: 24px;
      line-height: 1.08;
      border-bottom: 1px solid transparent;
    }
    body.theme-advanced details[open] .section-title {
      border-bottom-color: var(--adv-line);
    }
    body.theme-advanced .section-count {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      color: var(--adv-muted);
      font-size: 11px;
      letter-spacing: .06em;
      text-transform: uppercase;
    }
    body.theme-advanced .chevron {
      width: 34px;
      height: 34px;
      background: #ffe8c7;
      color: #8b5a2b;
      font-size: 13px;
      font-weight: 900;
    }
    body.theme-advanced .section-items {
      gap: 0;
      padding: 4px 16px 16px;
    }
    body.theme-advanced .item {
      display: grid;
      grid-template-columns: 70px minmax(0,1fr) auto;
      align-items: center;
      gap: 16px;
      padding: 16px 0;
      border-bottom: 1px solid var(--adv-line);
    }
    body.theme-advanced .item:last-child { border-bottom: none; }
    body.theme-advanced .item-thumb {
      display: flex;
      width: 66px;
      height: 66px;
      border-radius: 22px;
      align-items: center;
      justify-content: center;
      background:
        radial-gradient(circle at 30% 22%, rgba(255,255,255,.92), transparent 28%),
        linear-gradient(135deg, #d4a574 0%, #c17d3a 100%);
      color: #fff;
      font-size: 22px;
      font-weight: 900;
      box-shadow: 0 16px 30px rgba(212,165,116,.26);
      text-transform: uppercase;
    }
    body.theme-advanced .item-info {
      min-width: 0;
      width: auto;
      border-left: 0;
      padding-left: 0;
      flex: none;
    }
    body.theme-advanced .item-name {
      color: var(--adv-ink);
      font-family: 'Playfair Display', serif;
      font-size: 18px;
      line-height: 1.18;
      margin-bottom: 6px;
    }
    body.theme-advanced .item-desc {
      max-width: 100%;
      color: var(--adv-muted);
      font-size: 13px;
      line-height: 1.6;
      margin-bottom: 0;
      white-space: normal;
      overflow: visible;
      text-overflow: unset;
    }
    body.theme-advanced .item-badge {
      margin-top: 8px;
      padding: 5px 10px;
      border-radius: 999px;
      background: #ffe8c7;
      color: #8b5a2b;
      font-size: 10px;
      letter-spacing: .03em;
      text-transform: uppercase;
      border: 1px solid rgba(212,165,116,.24);
    }
    body.theme-advanced .item-price {
      align-self: center;
      min-width: 88px;
      margin: 0;
      padding: 10px 12px;
      border-radius: 18px;
      border: 1px solid rgba(212,165,116,.28);
      background: #fef8ef;
      color: var(--adv-ink);
      font-size: 1.05em;
      font-weight: 900;
      text-align: right;
      box-shadow: 0 9px 20px rgba(212,165,116,.12);
    }
    body.theme-advanced .footer {
      margin-top: 18px;
      border: 1px solid var(--adv-line);
      border-radius: 30px;
      background: rgba(255,255,255,.95);
      box-shadow: 0 18px 44px rgba(15,15,20,.08);
    }

    /* Table Ordering Premium Styles */
    .hidden {
      display: none !important;
    }
    .item-price-action {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
      flex-shrink: 0;
    }
    .order-action-btn-wrap {
      min-width: 80px;
      display: flex;
      justify-content: flex-end;
    }
    .add-to-cart-btn {
      background: #fff;
      color: ${categoryColor};
      border: 1.5px solid ${categoryColor};
      border-radius: 20px;
      padding: 6px 16px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 4px 10px rgba(0,0,0,0.05);
    }
    .add-to-cart-btn:hover {
      background: ${categoryColor};
      color: #fff;
      transform: scale(1.04);
    }
    .qty-adjuster {
      display: flex;
      align-items: center;
      background: ${categoryColor};
      color: #fff;
      border-radius: 20px;
      padding: 3px 6px;
      gap: 8px;
      box-shadow: 0 4px 12px ${categoryColor}3d;
    }
    .qty-btn {
      border: none;
      background: rgba(255, 255, 255, 0.2);
      color: #fff;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.2s;
    }
    .qty-btn:hover {
      background: rgba(255, 255, 255, 0.35);
    }
    .qty-val {
      font-weight: 700;
      font-size: 13px;
      min-width: 14px;
      text-align: center;
    }
    .cart-bar {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%) translateY(100px);
      width: calc(100% - 48px);
      max-width: 500px;
      background: rgba(255, 255, 255, 0.85);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(255, 255, 255, 0.4);
      border-radius: 24px;
      padding: 16px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 500;
      box-shadow: 0 20px 40px rgba(0,0,0,0.15);
      transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s;
      opacity: 0;
    }
    .cart-bar.visible {
      transform: translateX(-50%) translateY(0);
      opacity: 1;
    }
    body.theme-dark .cart-bar {
      background: rgba(17, 27, 40, 0.85);
      border-color: rgba(255, 255, 255, 0.08);
      color: #fff;
    }
    .cart-bar-info {
      font-size: 14px;
      font-weight: 600;
      color: #1c1a18;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    body.theme-dark .cart-bar-info {
      color: #e8eff9;
    }
    .cart-bar-sep {
      opacity: 0.4;
    }
    .cart-view-btn {
      background: ${categoryColor};
      color: #fff;
      border: none;
      border-radius: 16px;
      padding: 10px 20px;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
      transition: all 0.2s;
      box-shadow: 0 8px 20px ${categoryColor}4d;
    }
    .cart-view-btn:hover {
      transform: scale(1.03);
      box-shadow: 0 12px 24px ${categoryColor}66;
    }
    .drawer-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.5);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      z-index: 1000;
      display: flex;
      justify-content: flex-end;
      transition: opacity 0.3s;
    }
    .drawer-overlay.hidden {
      opacity: 0;
      pointer-events: none;
    }
    .cart-drawer {
      width: 100%;
      max-width: 480px;
      background: #fff;
      height: 100%;
      display: flex;
      flex-direction: column;
      box-shadow: -10px 0 40px rgba(0,0,0,0.15);
      transform: translateX(100%);
      transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
    }
    body.theme-dark .cart-drawer {
      background: #0b131e;
      color: #e8eff9;
    }
    .drawer-overlay:not(.hidden) .cart-drawer {
      transform: translateX(0);
    }
    .drawer-header {
      padding: 24px;
      border-bottom: 1px solid rgba(0,0,0,0.06);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    body.theme-dark .drawer-header {
      border-bottom-color: rgba(255,255,255,0.08);
    }
    .drawer-header h3 {
      font-family: 'Playfair Display', serif;
      font-size: 22px;
      font-weight: 800;
      color: ${categoryColor};
    }
    .close-drawer-btn {
      background: none;
      border: none;
      font-size: 32px;
      color: #8b8680;
      cursor: pointer;
      transition: color 0.2s;
      line-height: 1;
    }
    .close-drawer-btn:hover {
      color: #1c1a18;
    }
    body.theme-dark .close-drawer-btn:hover {
      color: #fff;
    }
    .drawer-items {
      flex: 0 0 auto;
      padding: 24px;
    }
    .drawer-item {
      display: flex;
      flex-direction: column;
      padding: 16px 0;
      border-bottom: 1px solid rgba(0,0,0,0.05);
    }
    body.theme-dark .drawer-item {
      border-bottom-color: rgba(255,255,255,0.05);
    }
    .drawer-item-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      width: 100%;
    }
    .drawer-item-info {
      flex: 1;
      padding-right: 16px;
    }
    .drawer-item-name {
      font-weight: 700;
      font-size: 15px;
      margin-bottom: 4px;
    }
    .drawer-item-price {
      color: ${categoryColor};
      font-weight: 700;
      font-size: 14px;
    }
    .item-notes-input {
      width: 100%;
      border: 1px solid rgba(0,0,0,0.1);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12px;
      margin-top: 8px;
      outline: none;
      font-family: inherit;
      box-sizing: border-box;
    }
    body.theme-dark .item-notes-input {
      background: rgba(255,255,255,0.03);
      border-color: rgba(255,255,255,0.08);
      color: #fff;
    }
    .checkout-form-container {
      padding: 24px;
      background: rgba(0,0,0,0.02);
      border-top: 1px solid rgba(0,0,0,0.06);
    }
    body.theme-dark .checkout-form-container {
      background: rgba(255,255,255,0.01);
      border-top-color: rgba(255,255,255,0.08);
    }
    .form-title {
      font-family: 'Playfair Display', serif;
      font-size: 18px;
      font-weight: 800;
      margin-bottom: 16px;
      color: ${categoryColor};
    }
    .input-group {
      margin-bottom: 14px;
      text-align: left;
    }
    .input-group label {
      display: block;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 6px;
      opacity: 0.8;
    }
    .input-group input, .input-group select {
      width: 100%;
      border: 1px solid rgba(0,0,0,0.12);
      border-radius: 12px;
      padding: 10px 14px;
      font-size: 14px;
      outline: none;
      font-family: inherit;
      transition: border-color 0.2s;
      box-sizing: border-box;
    }
    body.theme-dark .input-group input, body.theme-dark .input-group select {
      background: #111b28;
      border-color: rgba(255,255,255,0.1);
      color: #fff;
    }
    .input-group input:focus, .input-group select:focus {
      border-color: ${categoryColor};
    }
    .checkout-error {
      background: #fee2e2;
      color: #ef4444;
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 16px;
      text-align: center;
      border: 1.5px solid rgba(239,68,68,0.1);
    }
    .place-order-btn {
      width: 100%;
      background: ${categoryColor};
      color: #fff;
      border: none;
      border-radius: 16px;
      padding: 14px;
      font-weight: 700;
      font-size: 15px;
      cursor: pointer;
      transition: all 0.2s;
      box-shadow: 0 8px 24px ${categoryColor}4d;
    }
    .place-order-btn:hover {
      transform: translateY(-1px);
      box-shadow: 0 12px 30px ${categoryColor}66;
    }
    .drawer-empty {
      padding: 40px 24px;
      text-align: center;
      color: #8b8680;
    }
    .drawer-empty-ico {
      font-size: 48px;
      margin-bottom: 12px;
    }
    
    /* Order tracking / confirmation overlay */
    .tracking-card-container {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.5);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      z-index: 2000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .tracking-card-container.hidden {
      display: none !important;
    }
    .tracking-card {
      width: 100%;
      max-width: 480px;
      background: #fff;
      border-radius: 32px;
      padding: 28px;
      box-shadow: 0 30px 60px rgba(0,0,0,0.25);
      text-align: center;
      overflow-y: auto;
      max-height: 90vh;
      box-sizing: border-box;
    }
    body.theme-dark .tracking-card {
      background: #111b28;
      color: #e8eff9;
    }
    .tracking-header h3 {
      font-family: 'Playfair Display', serif;
      font-size: 22px;
      font-weight: 800;
      color: #16a34a;
      margin-top: 16px;
      margin-bottom: 8px;
    }
    .tracking-header p {
      font-size: 13px;
      color: #5f5b52;
      margin-bottom: 20px;
    }
    body.theme-dark .tracking-header p {
      color: #a9b1c0;
    }
    .order-summary-box {
      background: rgba(0,0,0,0.02);
      border: 1px dashed rgba(0,0,0,0.1);
      border-radius: 20px;
      padding: 18px;
      margin-bottom: 20px;
      text-align: left;
    }
    body.theme-dark .order-summary-box {
      background: rgba(255,255,255,0.02);
      border-color: rgba(255,255,255,0.08);
    }
    .summary-line {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
      font-size: 13px;
      color: #5f5b52;
    }
    body.theme-dark .summary-line {
      color: #a9b1c0;
    }
    .summary-line strong {
      color: #1c1a18;
    }
    body.theme-dark .summary-line strong {
      color: #fff;
    }
    .summary-line.total {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed rgba(0,0,0,0.1);
      font-size: 15px;
      font-weight: 800;
      color: #1c1a18;
    }
    body.theme-dark .summary-line.total {
      border-top-color: rgba(255,255,255,0.08);
      color: #fff;
    }
    .summary-line.total strong {
      color: ${categoryColor};
    }
    .status-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .status-badge.pending { background: #ffe8c7; color: #8b5a2b; }
    .status-badge.preparing { background: #dbeafe; color: #1e40af; }
    .status-badge.ready { background: #dcfce7; color: #15803d; }
    .status-badge.served { background: #f3f4f6; color: #4b5563; }
    .status-badge.unpaid { background: #fee2e2; color: #b91c1c; }
    .status-badge.paid { background: #dcfce7; color: #15803d; }
    
    .summary-items {
      text-align: left;
      margin-bottom: 20px;
      max-height: 120px;
      overflow-y: auto;
    }
    .summary-item-row {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      padding: 6px 0;
      border-bottom: 1px solid rgba(0,0,0,0.04);
    }
    body.theme-dark .summary-item-row {
      border-bottom-color: rgba(255,255,255,0.04);
    }
    
    .payment-section {
      background: #f0fdf4;
      border: 1.5px solid rgba(22,163,74,0.15);
      border-radius: 20px;
      padding: 16px;
      margin-bottom: 20px;
    }
    body.theme-dark .payment-section {
      background: rgba(22,163,74,0.05);
      border-color: rgba(22,163,74,0.15);
    }
    .pay-now-btn {
      width: 100%;
      background: #16a34a;
      color: #fff;
      border: none;
      border-radius: 14px;
      padding: 12px;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
      transition: all 0.2s;
      box-shadow: 0 6px 18px rgba(22,163,74,0.3);
    }
    .pay-now-btn:hover {
      transform: translateY(-1px);
      box-shadow: 0 10px 22px rgba(22,163,74,0.45);
    }
    .payment-note {
      font-size: 11px;
      color: #16a34a;
      margin-top: 8px;
      font-weight: 600;
    }
    .back-to-menu-btn {
      background: none;
      border: 1.5px solid rgba(0,0,0,0.1);
      border-radius: 14px;
      padding: 10px 20px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      color: #5f5b52;
      transition: all 0.2s;
      width: 100%;
      box-sizing: border-box;
    }
    body.theme-dark .back-to-menu-btn {
      border-color: rgba(255,255,255,0.1);
      color: #a9b1c0;
    }
    .back-to-menu-btn:hover {
      background: rgba(0,0,0,0.03);
      color: #1c1a18;
    }
    body.theme-dark .back-to-menu-btn:hover {
      background: rgba(255,255,255,0.03);
      color: #fff;
    }
    
    /* Success checkmark animation */
    .success-checkmark {
      width: 80px;
      height: 80px;
      margin: 0 auto;
    }
    .success-checkmark .check-icon {
      width: 80px;
      height: 80px;
      position: relative;
      border-radius: 50%;
      box-sizing: content-box;
      border: 4px solid #4CAF50;
    }
    .success-checkmark .check-icon::before, .success-checkmark .check-icon::after {
      content: '';
      height: 100px;
      position: absolute;
      background: #FFFFFF;
      transform: rotate(-45deg);
    }
    body.theme-dark .success-checkmark .check-icon::before, body.theme-dark .success-checkmark .check-icon::after {
      background: #111b28;
    }
    .success-checkmark .check-icon::before {
      width: 30px;
      top: 37px;
      left: -2px;
      transform-origin: 100% 50%;
      border-radius: 100px 0 0 100px;
    }
    .success-checkmark .check-icon::after {
      width: 60px;
      top: 15px;
      left: 30px;
      transform-origin: 0 50%;
      border-radius: 0 100px 100px 0;
    }
    .success-checkmark .check-icon .icon-circle {
      width: 80px;
      height: 80px;
      border-radius: 50%;
      box-sizing: content-box;
      position: absolute;
      left: -4px;
      top: -4px;
      z-index: 10;
      border: 4px solid rgba(76, 175, 80, 0.5);
    }
    .success-checkmark .check-icon .icon-fix {
      width: 5px;
      height: 90px;
      position: absolute;
      top: 8px;
      left: 28px;
      z-index: 1;
      background: #FFFFFF;
      transform: rotate(-45deg);
    }
    body.theme-dark .success-checkmark .check-icon .icon-fix {
      background: #111b28;
    }
    .success-checkmark .check-icon .icon-line {
      height: 5px;
      background-color: #4CAF50;
      display: block;
      border-radius: 2px;
      position: absolute;
      z-index: 10;
    }
    .success-checkmark .check-icon .icon-line.line-tip {
      width: 25px;
      left: 14px;
      top: 46px;
      transform: rotate(45deg);
    }
    .success-checkmark .check-icon .icon-line.line-long {
      width: 47px;
      right: 8px;
      top: 38px;
      transform: rotate(-45deg);
    }

    /* Premium Editorial & Signature Themes */
    /* Imperial Onyx (White Onyx / Luxury Light Alabaster) */
    body.theme-imperial-onyx {
      background: #fbfbf8 !important; /* Elegant light cream-white Onyx */
      color: #3a322d !important;
      font-family: 'Cormorant Garamond', serif;
    }
    body.theme-imperial-onyx .header {
      background: transparent;
      border-bottom: 2px solid #dfb76c;
      padding: 60px 24px;
      text-align: center;
    }
    body.theme-imperial-onyx .header h1 {
      color: #a17f4e; /* Luxury polished gold-bronze */
      font-family: 'Playfair Display', serif;
      font-size: 3em;
      letter-spacing: 3px;
      text-transform: uppercase;
      text-shadow: 1px 1px 0px #fff;
    }
    body.theme-imperial-onyx .header p {
      font-style: italic;
      color: #8b7355;
      font-size: 1.15em;
      letter-spacing: 0.5px;
    }
    body.theme-imperial-onyx .section {
      background: #ffffff;
      border: 1px solid rgba(223, 183, 108, 0.45);
      border-radius: 12px;
      box-shadow: 0 10px 35px rgba(184,151,102,0.08), inset 0 0 30px rgba(223,183,108,0.02);
      padding: 35px;
      margin-bottom: 40px;
    }
    body.theme-imperial-onyx .section-title {
      color: #a17f4e;
      font-family: 'Playfair Display', serif;
      border-bottom: 1.5px solid rgba(223,183,108,0.3);
      padding-bottom: 14px;
      font-size: 1.6em;
      letter-spacing: 1.5px;
    }
    body.theme-imperial-onyx .item {
      border-bottom: 1px solid rgba(223,183,108,0.12);
      padding: 22px 0;
    }
    body.theme-imperial-onyx .item-name {
      color: #8b7355;
      font-family: 'Playfair Display', serif;
      font-size: 1.35em;
      font-weight: 700;
      letter-spacing: 0.5px;
    }
    body.theme-imperial-onyx .item-desc {
      color: #6e5e54;
      font-size: 1.02em;
      line-height: 1.6;
    }
    body.theme-imperial-onyx .item-price {
      color: #a17f4e;
      font-size: 1.35em;
      font-weight: 800;
      font-family: 'Playfair Display', serif;
      text-shadow: 1px 1px 0px #fff;
    }
    body.theme-imperial-onyx .item-price .currency { color: #a17f4e; font-weight: 500; }
    body.theme-imperial-onyx .item-badge { background: #dfb76c; color: #fff; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; border-radius: 4px; }
    body.theme-imperial-onyx .footer { background: #fdfbf7; border-top: 1px solid #dfb76c; }
    body.theme-imperial-onyx .add-to-cart-btn { background: #dfb76c; color: #fff; border: 1px solid #dfb76c; font-weight: 700; border-radius: 4px; box-shadow: 0 4px 10px rgba(184,151,102,0.15); }
    body.theme-imperial-onyx .add-to-cart-btn:hover { background: #8b7355; border-color: #8b7355; }

    /* Arabian Nights */
    body.theme-arabian-nights { background: #071c24; color: #fbf6e9; font-family: 'Amiri', serif; }
    body.theme-arabian-nights .header { background: #071c24; color: #ffd54f; border-bottom: 2px dashed #ffd54f; text-align: center; padding: 45px 20px; }
    body.theme-arabian-nights .header h1 { font-family: 'Playfair Display', serif; font-size: 2.8em; color: #ffd54f; letter-spacing: 1px; }
    body.theme-arabian-nights .section { background: #0d303b; border: 1.5px solid #ffd54f; box-shadow: 0 15px 35px rgba(0,0,0,0.4), inset 0 0 15px rgba(255,213,79,0.08); border-radius: 16px; margin-bottom: 35px; padding: 30px; }
    body.theme-arabian-nights .section-title { color: #ffd54f; font-size: 1.6em; border-bottom: 1px dashed rgba(255,213,79,0.3); padding-bottom: 12px; }
    body.theme-arabian-nights .item-name { color: #ffd54f; font-size: 1.3em; }
    body.theme-arabian-nights .item-desc { color: #e2ecf0; font-size: 1em; opacity: 0.9; }
    body.theme-arabian-nights .item-price { color: #ffd54f; font-size: 1.35em; font-weight: 700; text-shadow: 0 0 8px rgba(255,213,79,0.3); }
    body.theme-arabian-nights .item-price .currency { color: #ffd54f; opacity: 0.95; }
    body.theme-arabian-nights .item-badge { background: #ffd54f; color: #071c24; font-weight: 700; border-radius: 3px; }
    body.theme-arabian-nights .footer { background: #071c24; }
    body.theme-arabian-nights .add-to-cart-btn { background: #ffd54f; color: #071c24; border: 1px solid #ffd54f; font-weight: 700; border-radius: 6px; }

    /* Cafe Bistro */
    body.theme-cafe-bistro { background: #111a15; color: #fbf6ea; font-family: 'DM Sans', sans-serif; }
    body.theme-cafe-bistro .header { background: #111a15; border-bottom: 2px solid #f5b041; padding: 45px 20px; text-align: center; }
    body.theme-cafe-bistro .header h1 { font-family: 'Caveat', cursive; color: #f5b041; font-size: 3.5em; text-shadow: 2px 2px 0px rgba(0,0,0,0.15); }
    body.theme-cafe-bistro .section { background: #1a2720; border: 1px solid rgba(245,176,65,0.3); border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.25); margin-bottom: 35px; padding: 30px; }
    body.theme-cafe-bistro .section-title { color: #f5b041; font-family: 'Karla', sans-serif; font-weight: 800; border-bottom: 1.5px solid rgba(245,176,65,0.2); padding-bottom: 10px; }
    body.theme-cafe-bistro .item-name { color: #f5b041; font-family: 'Karla', sans-serif; font-weight: 700; font-size: 1.2em; }
    body.theme-cafe-bistro .item-desc { color: #dcd4c9; font-size: 0.95em; line-height: 1.6; }
    body.theme-cafe-bistro .item-price { color: #f5b041; font-size: 1.25em; font-weight: 700; background: rgba(245,176,65,0.08); padding: 4px 10px; border-radius: 6px; border: 1px solid rgba(245,176,65,0.15); }
    body.theme-cafe-bistro .item-price .currency { color: #f5b041; }
    body.theme-cafe-bistro .item-badge { background: #f5b041; color: #111a15; font-weight: 700; border-radius: 12px; }
    body.theme-cafe-bistro .footer { background: #111a15; }
    body.theme-cafe-bistro .add-to-cart-btn { background: #f5b041; color: #111a15; border: 1px solid #f5b041; font-weight: 700; border-radius: 8px; }

    /* Ember Crust — Warm Ivory & Deep Burgundy Editorial Theme (Distinct Layout) */
    body.theme-ember-crust { background: #faf6f1; color: #1f1416; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }
    body.theme-ember-crust .menu-container,
    body.theme-ember-crust main { max-width: 840px; margin: 0 auto; padding: 0 20px; }
    body.theme-ember-crust .header { background: radial-gradient(80% 70% at 50% -10%, rgba(142, 27, 42, 0.20), transparent 70%), #faf6f1; border-bottom: none; padding: 52px 20px 28px; text-align: left; max-width: 840px; margin: 0 auto; }
    body.theme-ember-crust .header h1 { font-family: 'Cormorant Garamond', Georgia, serif; color: #1f1416; font-size: clamp(2.6rem, 7vw, 4.2rem); font-weight: 600; line-height: 0.98; letter-spacing: -0.02em; margin: 0; }
    body.theme-ember-crust .header .tagline { color: #7a6a6c; font-style: italic; font-size: 1.05rem; margin-top: 10px; }
    body.theme-ember-crust .search-bar-wrap,
    body.theme-ember-crust .menu-search-wrap { max-width: 840px; margin: 0 auto 16px; padding: 0 20px; }
    body.theme-ember-crust .search-bar-wrap input,
    body.theme-ember-crust .menu-search-wrap input { background: rgba(255,255,255,0.85); border: 1px solid rgba(80, 20, 30, 0.14); border-radius: 999px; color: #1f1416; }
    body.theme-ember-crust .section { background: transparent; border: none; box-shadow: none; margin-bottom: 42px; padding: 0; }
    body.theme-ember-crust .section-title { color: #1f1416; font-family: 'Cormorant Garamond', Georgia, serif; font-size: 1.9rem; font-weight: 600; border-bottom: 1px solid rgba(80, 20, 30, 0.12); padding-bottom: 10px; margin-bottom: 20px; }
    body.theme-ember-crust .section-items { display: grid; grid-template-columns: 1fr; gap: 20px; }
    @media (min-width: 640px) {
      body.theme-ember-crust .section-items { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
    }
    body.theme-ember-crust .menu-item { background: #ffffff; border: 1px solid rgba(80, 20, 30, 0.12); border-radius: 24px; padding: 20px; display: flex; flex-direction: column; justify-content: space-between; box-shadow: 0 4px 20px rgba(31, 20, 22, 0.04); transition: transform 0.25s ease, box-shadow 0.25s ease; margin: 0; }
    body.theme-ember-crust .menu-item:hover { transform: translateY(-3px); box-shadow: 0 24px 48px -24px rgba(142, 27, 42, 0.32); }
    body.theme-ember-crust .item-image,
    body.theme-ember-crust .menu-item img { width: 100%; aspect-ratio: 5 / 4; object-fit: cover; border-radius: 16px; margin-bottom: 14px; }
    body.theme-ember-crust .item-name { color: #1f1416; font-family: 'Cormorant Garamond', Georgia, serif; font-weight: 600; font-size: 1.4rem; line-height: 1.1; }
    body.theme-ember-crust .item-desc { color: #7a6a6c; font-size: 0.9rem; line-height: 1.55; margin-top: 6px; }
    body.theme-ember-crust .item-price { background: linear-gradient(135deg, #c2303f, #ea580c); color: #ffffff; font-size: 0.9rem; font-weight: 600; padding: 6px 14px; border-radius: 999px; border: none; font-variant-numeric: tabular-nums; display: inline-block; }
    body.theme-ember-crust .item-price .currency { color: #ffffff; }
    body.theme-ember-crust .item-badge { background: #8e1b2a; color: #ffffff; font-weight: 600; border-radius: 999px; font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; }
    body.theme-ember-crust .footer { background: #faf6f1; color: #7a6a6c; border-top: 1px solid rgba(80, 20, 30, 0.12); max-width: 840px; margin: 0 auto; }
    body.theme-ember-crust .add-to-cart-btn { background: linear-gradient(135deg, #c2303f, #ea580c); color: #ffffff; border: none; font-weight: 600; border-radius: 999px; padding: 9px 18px; }

    /* Coastal Resort */
    body.theme-coastal-resort { background: #f4fbfb; color: #0b313d; font-family: 'Karla', sans-serif; }
    body.theme-coastal-resort .header { background: #3fa1a6; color: #fff; border-bottom: 4px solid #f3704b; text-align: center; padding: 50px 20px; }
    body.theme-coastal-resort .header h1 { font-family: 'Marcellus', serif; color: #fff; font-size: 3em; letter-spacing: 2px; }
    body.theme-coastal-resort .section { background: #ffffff; border: 1px solid #e0f2f3; border-radius: 16px; box-shadow: 0 12px 30px rgba(63,161,166,0.06); margin-bottom: 35px; padding: 30px; }
    body.theme-coastal-resort .section-title { color: #f3704b; font-family: 'Marcellus', serif; font-weight: 700; border-bottom: 2px solid #e0f2f3; padding-bottom: 12px; }
    body.theme-coastal-resort .item-name { color: #0b313d; font-family: 'Marcellus', serif; font-weight: 700; font-size: 1.25em; }
    body.theme-coastal-resort .item-desc { color: #405d66; font-size: 0.98em; line-height: 1.6; }
    body.theme-coastal-resort .item-price { color: #f3704b; font-size: 1.3em; font-weight: 800; background: #fff3ee; padding: 4px 12px; border-radius: 8px; }
    body.theme-coastal-resort .item-price .currency { color: #f3704b; }
    body.theme-coastal-resort .item-badge { background: #f3704b; color: #fff; font-weight: 700; border-radius: 20px; }
    body.theme-coastal-resort .footer { background: #3fa1a6; color: #fff; }
    body.theme-coastal-resort .add-to-cart-btn { background: #f3704b; color: #fff; border: 1px solid #f3704b; font-weight: 700; border-radius: 8px; }

    /* Grand Hotel */
    body.theme-grand-hotel { background: #faf8f2; color: #222222; font-family: 'Cormorant Garamond', serif; }
    body.theme-grand-hotel .header { background: #520b13; color: #ffd700; border-bottom: 3px double #ffd700; text-align: center; padding: 55px 20px; }
    body.theme-grand-hotel .header h1 { color: #ffffff; font-family: 'Playfair Display', serif; font-weight: 700; font-size: 2.8em; letter-spacing: 2px; }
    body.theme-grand-hotel .section { background: #ffffff; border: 1px solid rgba(82,11,19,0.15); box-shadow: 0 10px 30px rgba(0,0,0,0.04); border-radius: 0; margin-bottom: 35px; padding: 30px; position: relative; }
    body.theme-grand-hotel .section::before { content: ''; position: absolute; top: 4px; left: 4px; right: 4px; bottom: 4px; border: 1px solid rgba(82,11,19,0.06); pointer-events: none; }
    body.theme-grand-hotel .section-title { color: #520b13; font-family: 'Playfair Display', serif; border-bottom: 1.5px solid #520b13; padding-bottom: 10px; font-weight: 700; }
    body.theme-grand-hotel .item-name { color: #520b13; font-family: 'Playfair Display', serif; font-weight: 700; font-size: 1.25em; }
    body.theme-grand-hotel .item-desc { color: #4a4a4a; font-size: 1.02em; font-family: 'Cormorant Garamond', serif; font-weight: 500; }
    body.theme-grand-hotel .item-price { color: #520b13; font-size: 1.3em; font-weight: 700; font-family: 'Playfair Display', serif; border-left: 2px solid #520b13; padding-left: 8px; }
    body.theme-grand-hotel .item-price .currency { color: #520b13; opacity: 0.85; }
    body.theme-grand-hotel .item-badge { background: #520b13; color: #ffffff; font-weight: 700; text-transform: uppercase; border-radius: 0; font-size: 0.75em; padding: 4px 8px; }
    body.theme-grand-hotel .footer { background: #faf8f2; border-top: 1px solid rgba(82,11,19,0.15); }
    body.theme-grand-hotel .add-to-cart-btn { background: #520b13; color: #ffffff; border: 1px solid #520b13; font-weight: 700; border-radius: 0; text-transform: uppercase; letter-spacing: 0.5px; }

    /* Tokyo Izakaya */
    body.theme-tokyo-izakaya { background: #0c0b0a; color: #f5f2eb; font-family: 'Karla', sans-serif; }
    body.theme-tokyo-izakaya .header { background: #af1f24; color: #fff; text-align: center; padding: 45px 20px; border-bottom: 3px solid #f39c12; }
    body.theme-tokyo-izakaya .header h1 { font-family: 'Playfair Display', serif; font-weight: 800; color: #fff; font-size: 2.8em; letter-spacing: 1px; }
    body.theme-tokyo-izakaya .section { background: #161513; border: 1.5px solid #af1f24; border-radius: 8px; box-shadow: 0 12px 30px rgba(0,0,0,0.35); margin-bottom: 35px; padding: 30px; }
    body.theme-tokyo-izakaya .section-title { color: #af1f24; font-family: 'Playfair Display', serif; font-weight: 700; border-bottom: 1.5px solid rgba(175,31,36,0.3); padding-bottom: 10px; }
    body.theme-tokyo-izakaya .item-name { color: #f39c12; font-family: 'Playfair Display', serif; font-weight: 700; font-size: 1.25em; }
    body.theme-tokyo-izakaya .item-desc { color: #cfcbc2; font-size: 0.95em; line-height: 1.6; }
    body.theme-tokyo-izakaya .item-price { color: #ff9f43; font-size: 1.3em; font-weight: 700; background: rgba(255,159,67,0.06); padding: 4px 10px; border-radius: 4px; border: 1.5px solid rgba(255,159,67,0.2); }
    body.theme-tokyo-izakaya .item-price .currency { color: #ff9f43; }
    body.theme-tokyo-izakaya .item-badge { background: #af1f24; color: #fff; font-weight: 700; border-radius: 4px; }
    body.theme-tokyo-izakaya .footer { background: #0c0b0a; border-top: 2px solid #af1f24; }
    body.theme-tokyo-izakaya .add-to-cart-btn { background: #ff9f43; color: #0c0b0a; border: 1px solid #ff9f43; font-weight: 700; border-radius: 4px; }

    /* French Patisserie */
    body.theme-french-patisserie { background: #fffaf0; color: #4f3c30; font-family: 'Karla', sans-serif; }
    body.theme-french-patisserie .header { background: #fdf3e2; color: #c46363; border-bottom: 2px dashed #c46363; text-align: center; padding: 50px 20px; }
    body.theme-french-patisserie .header h1 { font-family: 'Marck Script', cursive; color: #4f3c30; font-size: 3.5em; text-shadow: 1px 1px 0 #fff; }
    body.theme-french-patisserie .section { background: #ffffff; border: 1px dashed #d1b4a4; border-radius: 16px; box-shadow: 0 10px 25px rgba(196,99,99,0.03); margin-bottom: 35px; padding: 30px; }
    body.theme-french-patisserie .section-title { color: #c46363; font-family: 'Playfair Display', serif; font-weight: 700; border-bottom: 2px solid #fdf3e2; padding-bottom: 12px; }
    body.theme-french-patisserie .item-name { color: #c46363; font-family: 'Playfair Display', serif; font-weight: 700; font-size: 1.25em; }
    body.theme-french-patisserie .item-desc { color: #766355; font-size: 0.98em; line-height: 1.6; }
    body.theme-french-patisserie .item-price { color: #b33939; font-size: 1.3em; font-weight: 800; background: #fff0f0; padding: 4px 12px; border-radius: 20px; display: inline-block; }
    body.theme-french-patisserie .item-price .currency { color: #b33939; }
    body.theme-french-patisserie .item-badge { background: #c46363; color: #fff; font-weight: 700; border-radius: 14px; }
    body.theme-french-patisserie .footer { background: #fdf3e2; }
    body.theme-french-patisserie .add-to-cart-btn { background: #c46363; color: #fff; border: 1px solid #c46363; font-weight: 700; border-radius: 12px; }

    /* Aurora Glass */
    body.theme-aurora-glass { background: #0a0a18; color: #fff; font-family: 'DM Sans', sans-serif; background-image: radial-gradient(circle at 30% 30%,rgba(91,33,182,0.4),transparent 60%),radial-gradient(circle at 70% 70%,rgba(219,39,119,0.4),transparent 60%); }
    body.theme-aurora-glass .header { background: rgba(255,255,255,0.05); backdrop-filter: blur(10px); border-bottom: 1px solid rgba(255,255,255,0.1); }
    body.theme-aurora-glass .header h1 { color: #fff; }
    body.theme-aurora-glass .section { background: rgba(255,255,255,0.05); backdrop-filter: blur(10px); border: 1px solid rgba(255,255,255,0.1); border-radius: 24px; box-shadow: 0 8px 32px rgba(0,0,0,0.2); }
    body.theme-aurora-glass .section-title, body.theme-aurora-glass .item-name { color: #fff; }
    body.theme-aurora-glass .item-badge { background: rgba(255,255,255,0.2); color: #fff; }
    body.theme-aurora-glass .footer { background: transparent; }

    /* Premium Editorial Category Chip & Navigation Overrides */
    body.theme-imperial-onyx .menu-nav-wrap { background: rgba(11,11,15,0.95); border-bottom: 1px solid rgba(184,151,102,0.25); }
    body.theme-imperial-onyx .category-chip { background: #131317; color: #f3ecde; border: 1px solid rgba(184,151,102,0.3); }
    body.theme-imperial-onyx .category-chip.active, body.theme-imperial-onyx .category-chip:hover { background: #ffd700; color: #0b0b0f; border-color: #ffd700; }
    body.theme-imperial-onyx .category-chip span { color: #b89766; }
    body.theme-imperial-onyx .category-chip.active span, body.theme-imperial-onyx .category-chip:hover span { color: #0b0b0f; }

    body.theme-arabian-nights .menu-nav-wrap { background: rgba(7,28,36,0.95); border-bottom: 1px dashed rgba(255,213,79,0.3); }
    body.theme-arabian-nights .category-chip { background: #0d303b; color: #fbf6e9; border: 1.5px solid rgba(255,213,79,0.25); }
    body.theme-arabian-nights .category-chip.active, body.theme-arabian-nights .category-chip:hover { background: #ffd54f; color: #071c24; border-color: #ffd54f; }
    body.theme-arabian-nights .category-chip span { color: #ffd54f; opacity: 0.8; }
    body.theme-arabian-nights .category-chip.active span, body.theme-arabian-nights .category-chip:hover span { color: #071c24; opacity: 1; }

    body.theme-cafe-bistro .menu-nav-wrap { background: rgba(17,26,21,0.95); border-bottom: 1.5px solid rgba(245,176,65,0.2); }
    body.theme-cafe-bistro .category-chip { background: #1a2720; color: #fbf6ea; border: 1px solid rgba(245,176,65,0.2); }
    body.theme-cafe-bistro .category-chip.active, body.theme-cafe-bistro .category-chip:hover { background: #f5b041; color: #111a15; border-color: #f5b041; }
    body.theme-cafe-bistro .category-chip span { color: #f5b041; opacity: 0.8; }
    body.theme-cafe-bistro .category-chip.active span, body.theme-cafe-bistro .category-chip:hover span { color: #111a15; opacity: 1; }
    body.theme-ember-crust .menu-nav-wrap { background: rgba(250, 246, 241, 0.85); backdrop-filter: blur(16px); border-top: 1px solid rgba(80, 20, 30, 0.12); border-bottom: 1px solid rgba(80, 20, 30, 0.12); }
    body.theme-ember-crust .category-chip { background: transparent; color: #7a6a6c; border: none; border-bottom: 2px solid transparent; border-radius: 0; font-weight: 500; padding: 10px 14px; }
    body.theme-ember-crust .category-chip.active, body.theme-ember-crust .category-chip:hover { background: transparent; color: #1f1416; border-bottom: 2px solid #8e1b2a; }
    body.theme-ember-crust .category-chip span { color: #8e1b2a; opacity: 0.8; }

    body.theme-coastal-resort .menu-nav-wrap { background: rgba(244,251,251,0.95); border-bottom: 2px solid #3fa1a6; }
    body.theme-coastal-resort .category-chip { background: #ffffff; color: #0b313d; border: 1px solid #e0f2f3; }
    body.theme-coastal-resort .category-chip.active, body.theme-coastal-resort .category-chip:hover { background: #f3704b; color: #fff; border-color: #f3704b; }
    body.theme-coastal-resort .category-chip span { color: #3fa1a6; }
    body.theme-coastal-resort .category-chip.active span, body.theme-coastal-resort .category-chip:hover span { color: #fff; }

    body.theme-grand-hotel .menu-nav-wrap { background: rgba(250,248,242,0.95); border-bottom: 1.5px double #520b13; }
    body.theme-grand-hotel .category-chip { background: #ffffff; color: #222222; border: 1px solid rgba(82,11,19,0.15); border-radius: 0; }
    body.theme-grand-hotel .category-chip.active, body.theme-grand-hotel .category-chip:hover { background: #520b13; color: #ffffff; border-color: #520b13; }
    body.theme-grand-hotel .category-chip span { color: #520b13; opacity: 0.8; }
    body.theme-grand-hotel .category-chip.active span, body.theme-grand-hotel .category-chip:hover span { color: #ffffff; opacity: 1; }

    body.theme-tokyo-izakaya .menu-nav-wrap { background: rgba(12,11,10,0.95); border-bottom: 1.5px solid #af1f24; }
    body.theme-tokyo-izakaya .category-chip { background: #161513; color: #f5f2eb; border: 1px solid rgba(175,31,36,0.3); }
    body.theme-tokyo-izakaya .category-chip.active, body.theme-tokyo-izakaya .category-chip:hover { background: #ff9f43; color: #0c0b0a; border-color: #ff9f43; }
    body.theme-tokyo-izakaya .category-chip span { color: #ff9f43; }
    body.theme-tokyo-izakaya .category-chip.active span, body.theme-tokyo-izakaya .category-chip:hover span { color: #0c0b0a; }

    body.theme-french-patisserie .menu-nav-wrap { background: rgba(255,250,240,0.95); border-bottom: 2px dashed #d1b4a4; }
    body.theme-french-patisserie .category-chip { background: #ffffff; color: #4f3c30; border: 1px dashed #d1b4a4; }
    body.theme-french-patisserie .category-chip.active, body.theme-french-patisserie .category-chip:hover { background: #c46363; color: #fff; border-color: #c46363; }
    body.theme-french-patisserie .category-chip span { color: #d1b4a4; }
    body.theme-french-patisserie .category-chip.active span, body.theme-french-patisserie .category-chip:hover span { color: #fff; }

    /* Gallery Grid */
    body.theme-gallery-grid { background: #f5f5f5; color: #222; font-family: 'DM Sans', sans-serif; }
    body.theme-gallery-grid .header { background: #fff; color: #222; border-bottom: 1px solid #ddd; }
    body.theme-gallery-grid .section { background: #fff; border: 1px solid #eee; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); display: flex; flex-direction: column; }
    body.theme-gallery-grid .section-title { color: #222; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; }
    body.theme-gallery-grid .item-name { color: #222; font-weight: 800; }
    body.theme-gallery-grid .item-badge { background: #222; color: #fff; }
    body.theme-gallery-grid .footer { background: #fff; }

    /* Bento Mosaic */
    body.theme-bento-mosaic { background: #f4f1ec; color: #333; font-family: 'DM Sans', sans-serif; }
    body.theme-bento-mosaic .header { background: #ff5a36; color: #fff; border-radius: 0 0 24px 24px; margin-bottom: 20px; }
    body.theme-bento-mosaic .header h1 { color: #fff; }
    body.theme-bento-mosaic .section { background: #fff; border: 1px solid #e7e2da; border-radius: 24px; box-shadow: 4px 4px 0px rgba(0,0,0,0.05); }
    body.theme-bento-mosaic .section-title { color: #ff5a36; font-weight: 800; }
    body.theme-bento-mosaic .item-name { color: #333; font-weight: 700; }
    body.theme-bento-mosaic .item-badge { background: #fb923c; color: #fff; border-radius: 12px; }
    body.theme-bento-mosaic .footer { background: #f4f1ec; }

    /* Magazine Spread */
    body.theme-magazine-spread { background: #faf6ee; color: #181410; font-family: 'Playfair Display', serif; }
    body.theme-magazine-spread .header { background: #faf6ee; color: #181410; border-bottom: 4px solid #181410; padding-bottom: 20px; }
    body.theme-magazine-spread .header h1 { font-weight: 800; font-size: 3em; text-transform: uppercase; }
    body.theme-magazine-spread .section { background: #fff; border: 1px solid #181410; border-radius: 0; box-shadow: 8px 8px 0px #181410; }
    body.theme-magazine-spread .section-title { color: #181410; font-weight: 800; text-transform: uppercase; font-size: 2em; border-bottom: 2px solid #181410; }
    body.theme-magazine-spread .item-name { color: #181410; font-weight: 800; }
    body.theme-magazine-spread .item-badge { background: #c33d3d; color: #fff; font-family: 'DM Sans', sans-serif; text-transform: uppercase; }
    body.theme-magazine-spread .footer { background: #faf6ee; border-top: 2px solid #181410; }

    /* Bistro Bookfold */
    body.theme-bistro-bookfold {
      background: linear-gradient(135deg, #faf6f0 0%, #f5ede3 100%);
      color: #2a2a2a;
      font-family: 'Inter', sans-serif;
      min-height: 100vh;
    }
    body.theme-bistro-bookfold .header {
      background: linear-gradient(180deg, #fff8f0 0%, #fef5eb 100%);
      color: #2a2a2a;
      border-bottom: 1px solid rgba(0,0,0,0.06);
      padding: 80px 60px;
      text-align: center;
      position: relative;
      box-shadow: 0 1px 3px rgba(0,0,0,0.02);
    }
    body.theme-bistro-bookfold .header::before {
      content: "✦ ✦ ✦";
      display: block;
      font-size: 1.2em;
      color: rgba(0,0,0,0.3);
      letter-spacing: 4px;
      margin-bottom: 8px;
    }
    body.theme-bistro-bookfold .header h1 {
      font-family: 'Inter', sans-serif;
      font-size: 3.8em;
      font-weight: 200;
      color: #2a2a2a;
      letter-spacing: 3px;
      text-shadow: none;
      text-transform: uppercase;
    }
    body.theme-bistro-bookfold .header p {
      color: rgba(0,0,0,0.4);
      font-style: normal;
      font-size: 0.85em;
      margin-top: 0;
      letter-spacing: 1.5px;
      font-weight: 300;
    }
    body.theme-bistro-bookfold .menu-nav-wrap { display: none !important; }
    body.theme-bistro-bookfold .io-toolbar-wrap { display: none !important; }
    body.theme-bistro-bookfold .section { display: none !important; }
    body.theme-bistro-bookfold .search-filter-container { display: none !important; }
    body.theme-bistro-bookfold .category-strip { display: none !important; }
    body.theme-bistro-bookfold .item-badge { background: #2a1e15; color: #f3eadb; }
    body.theme-bistro-bookfold .footer {
      background: linear-gradient(180deg, #fff8f0 0%, #fef5eb 100%);
      color: rgba(0,0,0,0.6);
      border-top: 1px solid rgba(0,0,0,0.06);
    }
    /* Bistro Bookfold - bookfold element overrides */
    body.theme-bistro-bookfold .bookfold-category-title { color: #3a0f14; }
    body.theme-bistro-bookfold .bookfold-item-name { color: #3a0f14; }
    body.theme-bistro-bookfold .bookfold-item-price { color: #6b1a1a; }
    body.theme-bistro-bookfold .bookfold-item-desc { color: #8a7060; }
    body.theme-bistro-bookfold .bookfold-nav-btn {
      background: linear-gradient(135deg, #4c0519 0%, #6b1a1a 100%);
      color: #dfb76c;
      border-color: rgba(201,165,90,0.4);
    }
    body.theme-bistro-bookfold .bookfold-nav-btn:hover { background: linear-gradient(135deg, #dfb76c 0%, #c9a55a 100%); color: #3a0f14; }
    body.theme-bistro-bookfold .bookfold-add-btn { background: linear-gradient(135deg, #4c0519 0%, #6b1a1a 100%); color: #dfb76c; }
    body.theme-bistro-bookfold .bookfold-add-btn:hover { background: linear-gradient(135deg, #dfb76c 0%, #c9a55a 100%); color: #3a0f14; }
    body.theme-bistro-bookfold .bookfold-tab { color: #c9a55a; background: rgba(76,5,25,0.8); border-color: rgba(201,165,90,0.6); }
    body.theme-bistro-bookfold .bookfold-tab.active, body.theme-bistro-bookfold .bookfold-tab:hover { background: linear-gradient(135deg, #c9a55a 0%, #dfb76c 100%); color: #0f0a05; }
    body.theme-bistro-bookfold .bookfold-page-counter { color: #6b5a4e; }

    /* Elegant Noir Bookfold */
    body.theme-elegant-noir-bookfold {
      background:
        repeating-linear-gradient(45deg, transparent 0px, transparent 80px, rgba(30,90,160,0.04) 80px, rgba(30,90,160,0.04) 82px),
        repeating-linear-gradient(-45deg, transparent 0px, transparent 80px, rgba(30,90,160,0.04) 80px, rgba(30,90,160,0.04) 82px),
        radial-gradient(circle at 20% 50%, rgba(30,90,160,0.12) 0%, transparent 50%),
        radial-gradient(circle at 80% 80%, rgba(30,90,160,0.08) 0%, transparent 50%),
        linear-gradient(135deg, #f8fafc 0%, #f0f4f8 50%, #e8f0f7 100%);
      color: #1e3a5f;
      font-family: 'Playfair Display', serif;
      min-height: 100vh;
    }
    body.theme-elegant-noir-bookfold .header {
      background: linear-gradient(135deg, #f8fafc 0%, #f0f4f8 100%);
      color: #1e5aa0;
      border-bottom: 2px solid #1e5aa0;
      padding: 56px 20px 40px;
      text-align: center;
      position: relative;
    }
    body.theme-elegant-noir-bookfold .header::before {
      content: "✦ ✦ ✦";
      display: block;
      font-size: 0.7em;
      color: #1e5aa0;
      letter-spacing: 0.6em;
      margin-bottom: 16px;
    }
    body.theme-elegant-noir-bookfold .header h1 {
      font-family: 'Playfair Display', serif;
      font-size: 3.4em;
      font-weight: 700;
      color: #1e5aa0;
      letter-spacing: 0.14em;
      text-shadow: 0 2px 8px rgba(30,90,160,0.2);
    }
    body.theme-elegant-noir-bookfold .header p {
      color: #3d6fa0;
      font-style: italic;
      font-size: 1em;
      margin-top: 10px;
      letter-spacing: 0.08em;
    }
    body.theme-elegant-noir-bookfold .menu-nav-wrap { display: none !important; }
    body.theme-elegant-noir-bookfold .io-toolbar-wrap { display: none !important; }
    body.theme-elegant-noir-bookfold .section { display: none !important; }
    body.theme-elegant-noir-bookfold .search-filter-container { display: none !important; }
    body.theme-elegant-noir-bookfold .category-strip { display: none !important; }
    body.theme-elegant-noir-bookfold .item-badge { background: #1e5aa0; color: #ffffff; font-weight: 700; }
    body.theme-elegant-noir-bookfold .footer {
      background: linear-gradient(135deg, #f8fafc 0%, #f0f4f8 100%);
      color: #3d6fa0;
      border-top: 2px solid #1e5aa0;
    }
    /* Elegant Noir Bookfold - bookfold element overrides */
    body.theme-elegant-noir-bookfold .bookfold-page-base,
    body.theme-elegant-noir-bookfold .bookfold-page-flip {
      background:
        repeating-linear-gradient(0deg, rgba(30,90,160,0.02) 0px, rgba(30,90,160,0.02) 2px, transparent 2px, transparent 4px),
        repeating-linear-gradient(90deg, rgba(30,90,160,0.02) 0px, rgba(30,90,160,0.02) 2px, transparent 2px, transparent 4px),
        repeating-linear-gradient(45deg, transparent 0px, transparent 2px, rgba(30,90,160,0.015) 2px, rgba(30,90,160,0.015) 4px),
        radial-gradient(ellipse at 50% 0%, rgba(30,90,160,0.04) 0%, transparent 60%),
        linear-gradient(170deg, #ffffff 0%, #f5f8fb 40%, #f0f4f8 80%, #e8f0f7 100%);
      border: 2px solid #1e5aa0;
    }
    body.theme-elegant-noir-bookfold .bookfold-page-base::after,
    body.theme-elegant-noir-bookfold .bookfold-page-flip::after {
      background: repeating-linear-gradient(to bottom, #1e5aa0 0px, #2d7bc4 5px, transparent 5px, transparent 16px);
    }
    body.theme-elegant-noir-bookfold .bookfold-arch-container::before {
      background: radial-gradient(ellipse, rgba(30,90,160,0.08) 0%, transparent 70%);
    }
    body.theme-elegant-noir-bookfold .bookfold-category-title { color: #1e5aa0; }
    body.theme-elegant-noir-bookfold .bookfold-arch-ornament { color: #1e5aa0; }
    body.theme-elegant-noir-bookfold .bookfold-item { border-bottom-color: rgba(30,90,160,0.2); }
    body.theme-elegant-noir-bookfold .bookfold-item-name { color: #0d3a5c; font-weight: 800; }
    body.theme-elegant-noir-bookfold .bookfold-item-price { color: #1e5aa0; font-weight: 800; }
    body.theme-elegant-noir-bookfold .bookfold-item-desc { color: #2d5a7a; font-weight: 500; }
    body.theme-elegant-noir-bookfold .bookfold-item-img { border-color: rgba(30,90,160,0.6); box-shadow: 0 8px 20px rgba(30,90,160,0.15), 0 0 0 3px rgba(30,90,160,0.1); }
    body.theme-elegant-noir-bookfold .bookfold-tab { color: #3d6fa0; border-color: rgba(30,90,160,0.2); background: transparent; }
    body.theme-elegant-noir-bookfold .bookfold-tab.active, body.theme-elegant-noir-bookfold .bookfold-tab:hover { background: #1e5aa0; color: #ffffff; border-color: #1e5aa0; }
    body.theme-elegant-noir-bookfold .bookfold-nav-btn { background: #1e5aa0; color: #ffffff; border-color: #1e5aa0; }
    body.theme-elegant-noir-bookfold .bookfold-nav-btn:hover { background: #0d3a5c; }
    body.theme-elegant-noir-bookfold .bookfold-page-counter { color: #1e5aa0; }
    body.theme-elegant-noir-bookfold .bookfold-add-btn { background: #1e5aa0; color: #ffffff; border-color: #1e5aa0; }
    body.theme-elegant-noir-bookfold .bookfold-add-btn:hover { background: #0d3a5c; }

    /* Warm Cream Bookfold */
    body.theme-warm-cream-bookfold {
      background:
        repeating-linear-gradient(45deg, transparent 0px, transparent 100px, rgba(160,120,80,0.06) 100px, rgba(160,120,80,0.06) 102px),
        repeating-linear-gradient(-45deg, transparent 0px, transparent 100px, rgba(160,120,80,0.06) 100px, rgba(160,120,80,0.06) 102px),
        radial-gradient(circle at 15% 30%, rgba(210,180,140,0.15) 0%, transparent 40%),
        radial-gradient(circle at 85% 70%, rgba(210,180,140,0.1) 0%, transparent 45%),
        linear-gradient(135deg, #faf6f0 0%, #f5ede3 50%, #f0e6d8 100%);
      color: #4a3f35;
      font-family: 'Playfair Display', serif;
      min-height: 100vh;
    }
    body.theme-warm-cream-bookfold .header {
      background: linear-gradient(135deg, #faf6f0 0%, #f5ede3 100%);
      color: #8b6f47;
      border-bottom: 2px solid #a0785c;
      padding: 56px 20px 40px;
      text-align: center;
      position: relative;
    }
    body.theme-warm-cream-bookfold .header::before {
      content: "✦ ✦ ✦";
      display: block;
      font-size: 0.7em;
      color: #a0785c;
      letter-spacing: 0.6em;
      margin-bottom: 16px;
    }
    body.theme-warm-cream-bookfold .header h1 {
      font-family: 'Playfair Display', serif;
      font-size: 3.4em;
      font-weight: 700;
      color: #8b6f47;
      letter-spacing: 0.14em;
    }
    body.theme-warm-cream-bookfold .header p {
      color: #9d8b7a;
      font-style: italic;
      font-size: 1em;
      margin-top: 10px;
      letter-spacing: 0.08em;
    }
    body.theme-warm-cream-bookfold .menu-nav-wrap { display: none !important; }
    body.theme-warm-cream-bookfold .io-toolbar-wrap { display: none !important; }
    body.theme-warm-cream-bookfold .section { display: none !important; }
    body.theme-warm-cream-bookfold .search-filter-container { display: none !important; }
    body.theme-warm-cream-bookfold .category-strip { display: none !important; }
    body.theme-warm-cream-bookfold .item-badge { background: #8c6e51; color: #faf6f0; }
    body.theme-warm-cream-bookfold .footer {
      background: linear-gradient(135deg, #faf6f0 0%, #f5ede3 100%);
      color: #9d8b7a;
      border-top: 2px solid #a0785c;
    }
    /* Warm Cream Bookfold - bookfold element overrides */
    body.theme-warm-cream-bookfold .bookfold-page-base,
    body.theme-warm-cream-bookfold .bookfold-page-flip {
      background:
        repeating-linear-gradient(0deg, rgba(160,120,80,0.02) 0px, rgba(160,120,80,0.02) 2px, transparent 2px, transparent 4px),
        repeating-linear-gradient(90deg, rgba(160,120,80,0.02) 0px, rgba(160,120,80,0.02) 2px, transparent 2px, transparent 4px),
        repeating-linear-gradient(45deg, transparent 0px, transparent 2px, rgba(160,120,80,0.015) 2px, rgba(160,120,80,0.015) 4px),
        radial-gradient(ellipse at 50% 0%, rgba(210,180,140,0.06) 0%, transparent 60%),
        linear-gradient(170deg, #fdfbf7 0%, #faf6f0 40%, #f5ede3 80%, #f0e6d8 100%);
      border: 2px solid #a0785c;
    }
    body.theme-warm-cream-bookfold .bookfold-page-base::after,
    body.theme-warm-cream-bookfold .bookfold-page-flip::after {
      background: repeating-linear-gradient(to bottom, #a0785c 0px, #b8956a 5px, transparent 5px, transparent 16px);
    }
    body.theme-warm-cream-bookfold .bookfold-arch-container::before {
      background: radial-gradient(ellipse, rgba(160,120,80,0.08) 0%, transparent 70%);
    }
    body.theme-warm-cream-bookfold .bookfold-category-title { color: #8b6f47; }
    body.theme-warm-cream-bookfold .bookfold-arch-ornament { color: #a0785c; }
    body.theme-warm-cream-bookfold .bookfold-item { border-bottom-color: rgba(160,120,80,0.2); }
    body.theme-warm-cream-bookfold .bookfold-item-name { color: #6b5a47; font-weight: 800; }
    body.theme-warm-cream-bookfold .bookfold-item-price { color: #8b6f47; font-weight: 800; }
    body.theme-warm-cream-bookfold .bookfold-item-desc { color: #9d8b7a; font-weight: 500; }
    body.theme-warm-cream-bookfold .bookfold-item-img { border-color: rgba(160,120,80,0.6); box-shadow: 0 8px 20px rgba(160,120,80,0.15), 0 0 0 3px rgba(160,120,80,0.1); }
    body.theme-warm-cream-bookfold .bookfold-tab { color: #9d8b7a; border-color: rgba(160,120,80,0.2); background: transparent; }
    body.theme-warm-cream-bookfold .bookfold-tab.active, body.theme-warm-cream-bookfold .bookfold-tab:hover { background: #a0785c; color: #ffffff; border-color: #a0785c; }
    body.theme-warm-cream-bookfold .bookfold-nav-btn { background: #a0785c; color: #ffffff; border-color: #a0785c; }
    body.theme-warm-cream-bookfold .bookfold-nav-btn:hover { background: #6b5a47; }
    body.theme-warm-cream-bookfold .bookfold-page-counter { color: #a0785c; }
    body.theme-warm-cream-bookfold .bookfold-add-btn { background: #a0785c; color: #ffffff; border-color: #a0785c; }
    body.theme-warm-cream-bookfold .bookfold-add-btn:hover { background: #6b5a47; }

    /* Street Food Pop */
    body.theme-street-food-pop { background: #fff8e7; color: #1a1a1a; font-family: 'Karla', sans-serif; }
    body.theme-street-food-pop .header { background: #ffcd00; color: #1a1a1a; border-bottom: 6px solid #1a1a1a; }
    body.theme-street-food-pop .header h1 { font-family: 'Karla', sans-serif; font-weight: 800; text-transform: uppercase; font-size: 3em; }
    body.theme-street-food-pop .section { background: #fff; border: 4px solid #1a1a1a; border-radius: 12px; box-shadow: 6px 6px 0px #ff3d00; }
    body.theme-street-food-pop .section-title { color: #ff3d00; font-weight: 900; text-transform: uppercase; font-size: 2em; -webkit-text-stroke: 1px #1a1a1a; }
    body.theme-street-food-pop .item-name { color: #1a1a1a; font-weight: 900; font-size: 1.4em; }
    body.theme-street-food-pop .item-badge { background: #ff3d00; color: #fff; font-weight: 900; box-shadow: 2px 2px 0px #1a1a1a; border: 2px solid #1a1a1a; }
    body.theme-street-food-pop .footer { background: #ffcd00; border-top: 4px solid #1a1a1a; }

    /* ─── DYNAMIC LAYOUTS CSS OVERRIDES ─── */
    /* 1. MINIMAL / SUNSET BLUSH (2-Column Cards Grid) */
    body.theme-minimal .section-items,
    body.theme-sunset-blush .section-items,
    body.theme-street-food-pop .section-items,
    body.theme-gallery-grid .section-items,
    body.theme-bento-mosaic .section-items {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 20px;
    }
    
    .theme-minimal-card {
      display: flex;
      flex-direction: column;
      background: #ffffff;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(0,0,0,0.06);
      box-shadow: 0 4px 15px rgba(0,0,0,0.02);
      transition: transform 0.2s ease, box-shadow 0.2s ease;
      padding: 0 !important;
      height: 100%;
    }
    body.theme-dark .theme-minimal-card,
    body.theme-imperial-onyx .theme-minimal-card {
      background: #1e1e1e;
      border: 1px solid rgba(255,255,255,0.08);
    }
    .theme-minimal-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 8px 25px rgba(0,0,0,0.08);
    }
    .item-card-image-wrap {
      width: 100%;
      height: 160px;
      position: relative;
      background: #f7f7f7;
    }
    .item-card-image {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .item-card-badge {
      position: absolute;
      top: 10px;
      right: 10px;
      background: rgba(0,0,0,0.75);
      color: #fff;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 0.75em;
      font-weight: 600;
    }
    .item-card-content {
      padding: 15px;
      display: flex;
      flex-direction: column;
      flex-grow: 1;
    }
    .item-card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 8px;
    }
    .item-card-header .item-name {
      margin: 0;
      font-size: 1.15em;
      font-weight: 700;
      color: #111;
    }
    body.theme-dark .item-card-header .item-name,
    body.theme-imperial-onyx .item-card-header .item-name {
      color: #fff;
    }
    .item-card-header .item-price {
      font-weight: 700;
      color: #e23744;
      font-size: 1.1em;
      white-space: nowrap;
    }
    body.theme-dark .item-card-header .item-price,
    body.theme-imperial-onyx .item-card-header .item-price {
      color: #00ffcc;
    }
    .theme-minimal-card .item-desc {
      font-size: 0.85em;
      color: #666;
      line-height: 1.4;
      margin-bottom: 15px;
      flex-grow: 1;
    }
    body.theme-dark .theme-minimal-card .item-desc,
    body.theme-imperial-onyx .theme-minimal-card .item-desc {
      color: #b0b0b0;
    }
    .item-card-footer {
      display: flex;
      justify-content: flex-end;
      align-items: center;
    }

    /* 2. CLASSIC / GRAND HOTEL (Fine Dining Leader Lines) */
    .theme-classic-row {
      display: flex;
      align-items: center;
      gap: 15px;
      padding: 15px 0 !important;
      border-bottom: 1px dotted rgba(0,0,0,0.1);
      width: 100%;
    }
    .item-classic-thumb {
      width: 75px;
      height: 75px;
      border-radius: 50%;
      overflow: hidden;
      flex-shrink: 0;
      border: 2px solid #fff;
      box-shadow: 0 3px 10px rgba(0,0,0,0.1);
    }
    .item-classic-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .item-classic-main {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
    }
    .item-classic-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      width: 100%;
    }
    .item-classic-header .item-name {
      margin: 0;
      font-size: 1.1em;
      font-weight: 600;
      color: inherit;
    }
    .item-leader-dots {
      flex-grow: 1;
      border-bottom: 2px dotted rgba(0,0,0,0.15);
      margin: 0 10px;
    }
    body.theme-dark .item-leader-dots,
    body.theme-imperial-onyx .item-leader-dots {
      border-bottom: 2px dotted rgba(255,255,255,0.15);
    }
    .item-classic-header .item-price {
      font-weight: 700;
      font-size: 1.1em;
    }
    .theme-classic-row .item-desc {
      font-size: 0.85em;
      color: #666;
      margin: 5px 0;
    }
    body.theme-dark .theme-classic-row .item-desc {
      color: #aaa;
    }
    .item-classic-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 5px;
    }

    /* 3. RUSTIC / CAFE BISTRO (Alternating polaroid items) */
    body.theme-rustic .section-items,
    body.theme-cafe-bistro .section-items,
    body.theme-bistro-bookfold .section-items,
    body.theme-elegant-noir-bookfold .section-items,
    body.theme-warm-cream-bookfold .section-items,
    body.theme-forest-lodge .section-items {
      display: flex;
      flex-direction: column;
      gap: 30px;
    }
    .theme-rustic-polaroid {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 25px;
      background: rgba(255,255,255,0.4);
      padding: 20px !important;
      border-radius: 12px;
      border: 1px solid rgba(0,0,0,0.05);
      box-shadow: 0 6px 20px rgba(0,0,0,0.02);
    }
    .theme-rustic-polaroid:nth-child(even) {
      flex-direction: row-reverse;
    }
    .polaroid-wrapper {
      background: #ffffff;
      padding: 10px 10px 20px 10px;
      box-shadow: 0 4px 15px rgba(0,0,0,0.15);
      border-radius: 2px;
      transform: rotate(-2deg);
      transition: transform 0.3s ease;
      width: 140px;
      flex-shrink: 0;
    }
    .theme-rustic-polaroid:nth-child(even) .polaroid-wrapper {
      transform: rotate(3deg);
    }
    .polaroid-wrapper:hover {
      transform: scale(1.05) rotate(0deg);
    }
    .polaroid-photo {
      width: 120px;
      height: 120px;
      object-fit: cover;
      border: 1px solid #ddd;
    }
    .polaroid-caption {
      display: block;
      text-align: center;
      font-size: 0.75em;
      color: #333;
      margin-top: 8px;
      font-family: 'Kalam', cursive, sans-serif;
      text-overflow: ellipsis;
      overflow: hidden;
      white-space: nowrap;
    }
    .rustic-details {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
    }
    .rustic-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 6px;
    }
    .rustic-header .item-name {
      margin: 0;
      font-size: 1.25em;
      font-weight: 700;
    }
    .rustic-details .item-desc {
      font-size: 0.9em;
      color: #444;
      line-height: 1.4;
      margin-bottom: 12px;
    }
    .rustic-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .rustic-footer .item-price {
      font-size: 1.25em;
      font-weight: 700;
    }

    /* 4. MODERN DARK (Sleek rows, rounded right image) */
    .theme-modern-dark-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
      padding: 15px 0 !important;
      border-bottom: 1px solid rgba(255,255,255,0.08);
      width: 100%;
    }
    .modern-dark-left {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
    }
    .modern-dark-left .item-name {
      margin: 0;
      font-size: 1.2em;
      font-weight: 700;
      color: #ffffff;
    }
    .modern-dark-left .item-desc {
      font-size: 0.85em;
      color: #b0b0b0;
      margin: 6px 0;
      line-height: 1.4;
    }
    .modern-dark-meta {
      display: flex;
      align-items: center;
      gap: 15px;
    }
    .modern-dark-meta .item-price {
      font-size: 1.1em;
      font-weight: 700;
      color: #00ffcc;
    }
    .modern-dark-right {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .modern-dark-thumb-wrap {
      width: 90px;
      height: 90px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.15);
      position: relative;
    }
    .modern-dark-thumb {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    /* ════════════════════════════════════════
       SEARCH, FILTER, AND SORT STYLING
       ════════════════════════════════════════ */
    .search-filter-container {
      width: 100%;
      max-width: 800px;
      margin: 0 auto 25px auto;
      padding: 0 16px;
      display: flex;
      flex-direction: column;
      gap: 15px;
    }
    .search-box-wrap {
      position: relative;
      width: 100%;
    }
    .search-box-wrap .search-icon-svg {
      position: absolute;
      left: 15px;
      top: 50%;
      transform: translateY(-50%);
      font-size: 18px;
      line-height: 1;
      pointer-events: none;
    }
    .veg-indicator {
      width: 14px;
      height: 14px;
      border: 2px solid #24963f;
      padding: 2px;
      display: inline-block;
      background: #fff;
      box-sizing: border-box;
      margin-right: 6px;
      vertical-align: middle;
      position: relative;
    }
    .veg-indicator::after {
      content: "";
      display: block;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #24963f;
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
    }
    .nonveg-indicator {
      width: 14px;
      height: 14px;
      border: 2px solid #d63031;
      padding: 2px;
      display: inline-block;
      background: #fff;
      box-sizing: border-box;
      margin-right: 6px;
      vertical-align: middle;
      position: relative;
    }
    .nonveg-indicator::after {
      content: "";
      display: block;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #d63031;
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
    }
    #menu-search-input {
      width: 100%;
      padding: 14px 16px 14px 45px;
      border-radius: 12px;
      border: 1.5px solid rgba(0,0,0,0.08);
      background: #ffffff;
      color: #111;
      font-family: 'DM Sans', sans-serif;
      font-size: 0.95em;
      font-weight: 500;
      box-shadow: 0 4px 15px rgba(0,0,0,0.02);
      transition: all 0.25s ease;
    }
    #menu-search-input:focus {
      outline: none;
      border-color: ${categoryColor};
      box-shadow: 0 4px 20px rgba(0,0,0,0.06);
    }
    body.theme-dark #menu-search-input,
    body.theme-imperial-onyx #menu-search-input,
    body.theme-modern-dark #menu-search-input,
    body.theme-cyber-punk #menu-search-input,
    body.theme-arabian-nights #menu-search-input {
      background: #1e1e1e;
      color: #fff;
      border-color: rgba(255,255,255,0.08);
    }
    body.theme-dark #menu-search-input:focus,
    body.theme-imperial-onyx #menu-search-input:focus,
    body.theme-modern-dark #menu-search-input:focus,
    body.theme-cyber-punk #menu-search-input:focus,
    body.theme-arabian-nights #menu-search-input:focus {
      border-color: ${categoryColor};
    }
    .filters-sort-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 15px;
      flex-wrap: wrap;
    }
    .filter-pills {
      display: flex;
      gap: 8px;
    }
    .filter-btn {
      padding: 8px 16px;
      border-radius: 20px;
      border: 1px solid rgba(0,0,0,0.08);
      background: #ffffff;
      color: #555;
      font-family: 'DM Sans', sans-serif;
      font-size: 0.85em;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .filter-btn.active, .filter-btn:hover {
      background: ${categoryColor};
      color: #ffffff;
      border-color: ${categoryColor};
      box-shadow: 0 4px 12px ${categoryColor}33;
    }
    body.theme-dark .filter-btn,
    body.theme-imperial-onyx .filter-btn,
    body.theme-modern-dark .filter-btn,
    body.theme-cyber-punk .filter-btn,
    body.theme-arabian-nights .filter-btn {
      background: #1e1e1e;
      color: #ccc;
      border-color: rgba(255,255,255,0.08);
    }
    body.theme-dark .filter-btn.active,
    body.theme-imperial-onyx .filter-btn.active,
    body.theme-modern-dark .filter-btn.active,
    body.theme-cyber-punk .filter-btn.active,
    body.theme-arabian-nights .filter-btn.active {
      background: ${categoryColor};
      color: #fff;
    }
    .sort-dropdown-wrap {
      position: relative;
      display: flex;
      align-items: center;
      background: #ffffff;
      border: 1px solid rgba(0,0,0,0.08);
      border-radius: 10px;
      padding: 6px 12px;
      gap: 6px;
    }
    body.theme-dark .sort-dropdown-wrap,
    body.theme-imperial-onyx .sort-dropdown-wrap,
    body.theme-modern-dark .sort-dropdown-wrap,
    body.theme-cyber-punk .sort-dropdown-wrap,
    body.theme-arabian-nights .sort-dropdown-wrap {
      background: #1e1e1e;
      border-color: rgba(255,255,255,0.08);
    }
    .sort-dropdown-wrap .sort-icon {
      font-size: 18px;
      color: rgba(0,0,0,0.5);
    }
    body.theme-dark .sort-dropdown-wrap .sort-icon,
    body.theme-imperial-onyx .sort-dropdown-wrap .sort-icon,
    body.theme-modern-dark .sort-dropdown-wrap .sort-icon,
    body.theme-cyber-punk .sort-dropdown-wrap .sort-icon,
    body.theme-arabian-nights .sort-dropdown-wrap .sort-icon {
      color: rgba(255,255,255,0.5);
    }
    #menu-sort-select {
      border: none;
      background: transparent;
      color: inherit;
      font-family: 'DM Sans', sans-serif;
      font-size: 0.85em;
      font-weight: 600;
      cursor: pointer;
      outline: none;
    }

    /* ════════════════════════════════════════
       NEW HIGH-FIDELITY THEME LAYOUTS
       ════════════════════════════════════════ */

    /* 5. SWIGGY/ZOMATO FOOD-DELIVERY THEME (theme-delivery-card) */
    .theme-delivery-card {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding: 20px !important;
      background: #ffffff;
      border-radius: 16px;
      border: 1px solid rgba(0,0,0,0.06);
      box-shadow: 0 4px 15px rgba(0,0,0,0.03);
      width: 100%;
      margin-bottom: 16px;
      transition: all 0.25s ease;
      position: relative;
    }
    body.theme-dark .theme-delivery-card,
    body.theme-imperial-onyx .theme-delivery-card,
    body.theme-modern-dark .theme-delivery-card,
    body.theme-cyber-punk .theme-delivery-card,
    body.theme-arabian-nights .theme-delivery-card {
      background: #1a1a24;
      border-color: rgba(255,255,255,0.06);
    }
    .theme-delivery-card:hover {
      box-shadow: 0 8px 24px rgba(0,0,0,0.06);
    }
    .delivery-left {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
    }
    .delivery-veg-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      margin-bottom: 8px;
    }
    .delivery-veg-badge.veg { color: #24963f; }
    .delivery-veg-badge.nonveg { color: #d63031; }
    .delivery-left .item-name {
      margin: 0 0 6px 0;
      font-size: 1.15em;
      font-weight: 700;
      color: #2d3436;
    }
    body.theme-dark .delivery-left .item-name,
    body.theme-imperial-onyx .delivery-left .item-name,
    body.theme-modern-dark .delivery-left .item-name,
    body.theme-cyber-punk .delivery-left .item-name,
    body.theme-arabian-nights .delivery-left .item-name {
      color: #ffffff;
    }
    .delivery-left .item-price {
      font-size: 1.1em;
      font-weight: 700;
      color: #2d3436;
      margin-bottom: 8px;
    }
    body.theme-dark .delivery-left .item-price,
    body.theme-imperial-onyx .delivery-left .item-price,
    body.theme-modern-dark .delivery-left .item-price,
    body.theme-cyber-punk .delivery-left .item-price,
    body.theme-arabian-nights .delivery-left .item-price {
      color: #00ffcc;
    }
    .delivery-left .item-desc {
      font-size: 0.85em;
      color: #636e72;
      line-height: 1.4;
      margin-bottom: 8px;
    }
    body.theme-dark .delivery-left .item-desc,
    body.theme-imperial-onyx .delivery-left .item-desc,
    body.theme-modern-dark .delivery-left .item-desc,
    body.theme-cyber-punk .delivery-left .item-desc,
    body.theme-arabian-nights .delivery-left .item-desc {
      color: #b2bec3;
    }
    .delivery-right {
      position: relative;
      width: 120px;
      height: 120px;
      flex-shrink: 0;
    }
    .delivery-thumb {
      width: 100%;
      height: 100%;
      border-radius: 12px;
      object-fit: cover;
      box-shadow: 0 4px 12px rgba(0,0,0,0.08);
    }
    .delivery-action-wrap {
      position: absolute;
      bottom: -10px;
      left: 50%;
      transform: translateX(-50%);
      background: #ffffff;
      border: 1.5px solid #24963f;
      border-radius: 8px;
      box-shadow: 0 4px 10px rgba(0,0,0,0.1);
      width: 85px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2;
    }
    body.theme-dark .delivery-action-wrap,
    body.theme-imperial-onyx .delivery-action-wrap,
    body.theme-modern-dark .delivery-action-wrap,
    body.theme-cyber-punk .delivery-action-wrap,
    body.theme-arabian-nights .delivery-action-wrap {
      background: #1e1e1e;
    }
    .delivery-action-wrap .add-to-cart-btn {
      background: transparent !important;
      color: #24963f !important;
      border: none !important;
      box-shadow: none !important;
      width: 100%;
      height: 100%;
      font-weight: 700;
      font-size: 12px;
      text-transform: uppercase;
      padding: 0 !important;
      margin: 0 !important;
    }
    .delivery-action-wrap .qty-adjuster {
      width: 100%;
      height: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0 4px;
      background: transparent;
    }
    .delivery-action-wrap .qty-btn {
      background: transparent !important;
      color: #24963f !important;
      border: none !important;
      font-size: 14px;
      font-weight: 700;
      width: 24px;
      height: 24px;
      cursor: pointer;
    }
    .delivery-action-wrap .qty-val {
      font-weight: 700;
      font-size: 12px;
      color: #24963f;
    }

    /* 6. CLASSIC ARCHED MENU SPREAD (theme-bookfold-spread) */
    .theme-bookfold-spread {
      background: #fcfaf5 !important; /* Authentic warm cream parchment */
      color: #3a2212 !important;
      border: 1.5px solid #dfb76c;
      border-radius: 140px 140px 16px 16px !important; /* Striking Gothic Arched architecture */
      padding: 35px 24px 24px 35px !important; /* Left padded for binding spirals */
      box-shadow: 0 15px 35px rgba(58,34,18,0.06), inset 0 0 35px rgba(223,183,108,0.15) !important;
      width: 100%;
      margin-bottom: 25px;
      display: flex;
      gap: 20px;
      align-items: center;
      position: relative;
      overflow: hidden;
    }
    /* Inner Golden double-arched frame */
    .theme-bookfold-spread .arched-inner-frame {
      position: absolute;
      top: 6px; left: 6px; right: 6px; bottom: 6px;
      border: 1px solid #dfb76c;
      border-radius: 134px 134px 10px 10px;
      pointer-events: none;
      opacity: 0.8;
      z-index: 1;
    }
    /* Antique brass spiral rings along the left edge */
    .theme-bookfold-spread::before {
      content: "";
      position: absolute;
      top: 30px;
      bottom: 30px;
      left: 10px;
      width: 6px;
      background-image: repeating-linear-gradient(to bottom, #b8945a 0px, #dfb76c 4px, transparent 4px, transparent 12px);
      border-radius: 3px;
      box-shadow: 1px 1px 2px rgba(0,0,0,0.12);
      z-index: 2;
    }
    .bookfold-left {
      width: 120px;
      height: 120px;
      border-radius: 80px 80px 8px 8px; /* Arched thumb frame */
      overflow: hidden;
      flex-shrink: 0;
      border: 1.5px solid #dfb76c;
      transform: rotate(-0.5deg);
      box-shadow: 0 6px 15px rgba(58,34,18,0.1);
      z-index: 2;
    }
    .bookfold-left img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .bookfold-right {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
      z-index: 2;
    }
    .bookfold-right .item-name {
      margin: 0;
      font-family: 'Playfair Display', serif;
      font-size: 1.35em;
      font-weight: 700;
      color: #4c0519; /* Royal Gothic Crimson */
      border-bottom: 1.5px solid rgba(223,183,108,0.3);
      padding-bottom: 6px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .bookfold-right .item-price {
      font-family: 'Playfair Display', serif;
      font-style: italic;
      font-size: 0.95em;
      font-weight: 800;
      color: #4c0519; /* High-contrast crimson price */
      margin-left: 12px;
    }
    .bookfold-right .item-desc {
      font-family: 'Cormorant Garamond', serif;
      font-size: 1.05em;
      font-weight: 500;
      color: #3a2212; /* Rich warm wood text */
      margin: 10px 0;
      line-height: 1.6;
    }
    .bookfold-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 5px;
    }

    /* 7. HORIZONTAL CAROUSEL THEME (theme-horizontal-slider) */
    body.theme-coastal-resort .section-items,
    body.theme-aurora-glass .section-items {
      display: flex !important;
      flex-direction: row !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      gap: 20px;
      padding: 10px 4px 20px 4px !important;
      scroll-snap-type: x mandatory;
      -webkit-overflow-scrolling: touch;
    }
    body.theme-coastal-resort .section-items::-webkit-scrollbar,
    body.theme-aurora-glass .section-items::-webkit-scrollbar {
      height: 6px;
    }
    body.theme-coastal-resort .section-items::-webkit-scrollbar-thumb,
    body.theme-aurora-glass .section-items::-webkit-scrollbar-thumb {
      background: rgba(0,0,0,0.1);
      border-radius: 4px;
    }
    .theme-horizontal-slider {
      flex: 0 0 280px;
      width: 280px;
      scroll-snap-align: start;
      display: flex;
      flex-direction: column;
      background: rgba(255,255,255,0.8);
      backdrop-filter: blur(12px);
      border-radius: 16px;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.4);
      box-shadow: 0 8px 24px rgba(0,0,0,0.04);
      transition: transform 0.2s ease;
    }
    body.theme-aurora-glass .theme-horizontal-slider {
      background: rgba(255,255,255,0.12);
      border-color: rgba(255,255,255,0.15);
      box-shadow: 0 8px 32px rgba(31,38,135,0.15);
    }
    .theme-horizontal-slider:hover {
      transform: translateY(-4px);
    }
    .slider-img-wrap {
      width: 100%;
      height: 140px;
      position: relative;
    }
    .slider-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .slider-content {
      padding: 16px;
      display: flex;
      flex-direction: column;
      flex-grow: 1;
    }
    .slider-content .item-name {
      margin: 0 0 6px 0;
      font-size: 1.1em;
      font-weight: 700;
    }
    body.theme-aurora-glass .slider-content .item-name {
      color: #ffffff;
    }
    .slider-content .item-desc {
      font-size: 0.8em;
      color: #666;
      line-height: 1.4;
      margin-bottom: 12px;
      flex-grow: 1;
    }
    body.theme-aurora-glass .slider-content .item-desc {
      color: #cccccc;
    }
    .slider-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .slider-footer .item-price {
      font-weight: 700;
      font-size: 1.05em;
    }
    body.theme-aurora-glass .slider-footer .item-price {
      color: #00ffcc;
    }

    /* Classic Arched - hide sections, show booklet */
    body.theme-classic-arched .menu-nav-wrap { display: none !important; }
    body.theme-classic-arched .io-toolbar-wrap { display: none !important; }
    body.theme-classic-arched .search-filter-container { display: none !important; }
    body.theme-classic-arched .category-strip { display: none !important; }
    body.theme-classic-arched .section { display: none !important; }

    /* ==========================================
       BOOKFOLD ARCH CONTAINER — New Implementation
       ========================================== */

    /* Container overrides for bookfold themes */
    body.theme-bistro-bookfold .container,
    body.theme-elegant-noir-bookfold .container,
    body.theme-warm-cream-bookfold .container,
    body.theme-classic-arched .container {
      max-width: 100% !important;
      width: 100% !important;
      padding: 0 !important;
    }

    .bookfold-arch-container {
      display: none;
      width: 100%;
      max-width: 660px;
      margin: 0 auto;
      padding: 24px 16px 56px;
      position: relative;
    }
    body.theme-bistro-bookfold .bookfold-arch-container,
    body.theme-elegant-noir-bookfold .bookfold-arch-container,
    body.theme-warm-cream-bookfold .bookfold-arch-container,
    body.theme-classic-arched .bookfold-arch-container { display: block; }

    /* Ambient glow behind the book */
    .bookfold-arch-container::before {
      content: "";
      position: absolute;
      top: 60px; left: 50%; transform: translateX(-50%);
      width: 80%;
      height: 60%;
      background: radial-gradient(ellipse, rgba(201,165,90,0.12) 0%, transparent 70%);
      pointer-events: none;
      z-index: 0;
      filter: blur(30px);
    }

    /* Book Scene (3D perspective wrapper) */
    .bookfold-book {
      position: relative;
      z-index: 1;
      width: 100%;
      height: 1000px;
      perspective: 1600px;
      transform-style: preserve-3d;
    }

    /* Shared page styles */
    .bookfold-page-base,
    .bookfold-page-flip {
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 1000px;
      background:
        repeating-linear-gradient(0deg, rgba(139,115,85,0.04) 0px, rgba(139,115,85,0.04) 2px, transparent 2px, transparent 4px),
        repeating-linear-gradient(90deg, rgba(139,115,85,0.04) 0px, rgba(139,115,85,0.04) 2px, transparent 2px, transparent 4px),
        repeating-linear-gradient(45deg, transparent 0px, transparent 2px, rgba(201,165,90,0.03) 2px, rgba(201,165,90,0.03) 4px),
        radial-gradient(ellipse at 50% 0%, rgba(223,183,108,0.08) 0%, transparent 60%),
        linear-gradient(170deg, #fefcf5 0%, #f9f4e8 40%, #f4edd8 80%, #ede4cc 100%);
      border: 2px solid rgba(201,165,90,0.7);
      border-radius: 220px 220px 24px 24px;
      overflow: hidden;
      padding: 88px 48px 36px 60px;
    }

    /* Base page (always underneath) */
    .bookfold-page-base {
      z-index: 1;
      box-shadow:
        0 50px 100px rgba(0,0,0,0.6),
        0 20px 40px rgba(0,0,0,0.3),
        inset 0 0 60px rgba(201,165,90,0.05);
    }

    /* Flip page (sits on top, rotates away) */
    .bookfold-page-flip {
      z-index: 2;
      transform-origin: left center;
      transform-style: preserve-3d;
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
      box-shadow:
        0 50px 100px rgba(0,0,0,0.6),
        0 20px 40px rgba(0,0,0,0.3),
        inset 0 0 60px rgba(201,165,90,0.05);
      transition: none;
    }
    .bookfold-page-flip.is-flipping {
      transition: transform 1.5s cubic-bezier(0.68, -0.55, 0.265, 1.55),
                  box-shadow 1.5s ease-in-out;
      transform-origin: left center;
      transform: rotateY(-180deg);
      box-shadow: -40px 0 100px rgba(0,0,0,0.7), inset -20px 0 40px rgba(0,0,0,0.3);
      opacity: 1;
    }

    /* Inner arch frame */
    .bookfold-page-base::before,
    .bookfold-page-flip::before {
      content: "";
      position: absolute;
      top: 10px; left: 10px; right: 10px; bottom: 10px;
      border: 1px solid rgba(201,165,90,0.3);
      border-radius: 210px 210px 18px 18px;
      pointer-events: none;
      z-index: 0;
    }

    /* Spine binding */
    .bookfold-page-base::after,
    .bookfold-page-flip::after {
      content: "";
      position: absolute;
      top: 50px; bottom: 50px; left: 14px;
      width: 2px;
      background: linear-gradient(
        to bottom,
        rgba(201,165,90,0.1) 0%,
        rgba(201,165,90,0.4) 25%,
        rgba(201,165,90,0.6) 50%,
        rgba(201,165,90,0.4) 75%,
        rgba(201,165,90,0.1) 100%
      );
      border-radius: 1px;
      box-shadow: 1px 0 3px rgba(0,0,0,0.2), -1px 0 3px rgba(255,255,255,0.3);
      z-index: 10;
    }

    /* Page content wrapper */
    .bookfold-page-content {
      position: relative;
      z-index: 5;
      height: 100%;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    /* Ornament */
    .bookfold-arch-ornament {
      text-align: center;
      color: #c9a55a;
      font-size: 0.85em;
      letter-spacing: 0.5em;
      opacity: 0.5;
      margin-bottom: 10px;
      flex-shrink: 0;
    }

    /* Category title */
    .bookfold-category-title {
      text-align: center;
      font-family: 'Playfair Display', serif;
      font-size: 1.5em;
      font-weight: 700;
      color: #3a0f14;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      padding-bottom: 14px;
      border-bottom: 1px solid rgba(201,165,90,0.35);
      margin-bottom: 20px;
      flex-shrink: 0;
      position: relative;
    }
    .bookfold-category-title::after {
      content: "✦";
      display: block;
      font-size: 0.45em;
      color: rgba(201,165,90,0.6);
      margin-top: 8px;
      letter-spacing: 0.6em;
    }

    /* Items list (scrollable) */
    .bookfold-items-scroll {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      scrollbar-width: thin;
      scrollbar-color: rgba(201,165,90,0.3) transparent;
      padding-right: 4px;
    }
    .bookfold-items-scroll::-webkit-scrollbar { width: 4px; }
    .bookfold-items-scroll::-webkit-scrollbar-thumb { background: rgba(201,165,90,0.3); border-radius: 2px; }

    /* Individual item */
    .bookfold-item {
      display: flex;
      align-items: flex-start;
      gap: 18px;
      padding: 18px 0;
      border-bottom: 1px solid rgba(201,165,90,0.15);
      position: relative;
      margin-top: 12px;
    }
    .bookfold-item::before {
      content: "";
      position: absolute;
      top: -12px;
      left: 10%;
      right: 10%;
      height: 12px;
      border: 2px solid rgba(201,165,90,0.4);
      border-bottom: none;
      border-radius: 100% 100% 0 0 / 100% 100% 0 0;
      background: linear-gradient(to bottom, rgba(201,165,90,0.08), transparent);
    }
    .bookfold-item:first-child::before { display: none; }
    .bookfold-item:last-child { border-bottom: none; }
    .bookfold-item:hover { background: rgba(201,165,90,0.03); border-radius: 10px; padding-left: 6px; padding-right: 6px; }

    .bookfold-item-img {
      width: 90px;
      height: 90px;
      border-radius: 70px 70px 10px 10px;
      object-fit: cover;
      border: 2px solid rgba(201,165,90,0.6);
      flex-shrink: 0;
      box-shadow: 0 8px 20px rgba(0,0,0,0.15), 0 0 0 3px rgba(201,165,90,0.1);
      transform: rotate(-0.5deg);
      transition: transform 0.2s ease;
    }
    .bookfold-item:hover .bookfold-item-img { transform: rotate(0deg) scale(1.02); }
    .bookfold-item-details { flex: 1; min-width: 0; padding-top: 2px; }
    .bookfold-item-name-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      margin-bottom: 6px;
    }
    .bookfold-item-name {
      font-family: 'Playfair Display', serif;
      font-size: 1em;
      font-weight: 700;
      color: #3a0f14;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .bookfold-item-price {
      font-family: 'Playfair Display', serif;
      font-style: italic;
      font-size: 0.95em;
      font-weight: 700;
      color: #6b1a1a;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .bookfold-item-desc {
      font-size: 0.82em;
      color: #8a7060;
      line-height: 1.55;
      font-style: italic;
      font-family: 'Cormorant Garamond', serif;
      margin-bottom: 8px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .bookfold-item-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .bookfold-item-tags {
      display: flex;
      gap: 5px;
      flex-wrap: wrap;
    }
    .bookfold-item-tag {
      font-size: 0.62em;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 999px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .bookfold-item-tag.veg { background: rgba(46,125,50,0.08); color: #2e7d32; border: 1px solid rgba(46,125,50,0.18); }
    .bookfold-item-tag.chef { background: rgba(184,148,90,0.1); color: #7a5c1e; border: 1px solid rgba(184,148,90,0.22); }
    .bookfold-item-tag.popular { background: rgba(107,26,26,0.07); color: #6b1a1a; border: 1px solid rgba(107,26,26,0.12); }

    /* Add to cart button inside book */
    .bookfold-add-btn {
      background: linear-gradient(135deg, #4c0519 0%, #6b1a1a 100%);
      color: #dfb76c;
      border: 1px solid rgba(201,165,90,0.4);
      border-radius: 8px;
      padding: 6px 14px;
      font-family: 'Playfair Display', serif;
      font-size: 0.74em;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
      letter-spacing: 0.06em;
      box-shadow: 0 3px 10px rgba(76,5,25,0.25);
    }
    .bookfold-add-btn:hover {
      background: linear-gradient(135deg, #dfb76c 0%, #c9a55a 100%);
      color: #3a0f14;
      border-color: #dfb76c;
      transform: translateY(-1px);
      box-shadow: 0 6px 16px rgba(201,165,90,0.3);
    }
    .bookfold-add-btn:active { transform: translateY(0); }

    /* Category tabs (below the book) */
    .bookfold-tabs {
      display: flex;
      justify-content: center;
      gap: 12px;
      margin-top: 32px;
      flex-wrap: wrap;
    }
    .bookfold-tab {
      padding: 12px 28px;
      border: 2px solid rgba(201,165,90,0.6);
      border-radius: 999px;
      font-family: 'Playfair Display', serif;
      font-size: 0.9em;
      font-weight: 700;
      color: #c9a55a;
      background: rgba(15,10,5,0.8);
      cursor: pointer;
      transition: all 0.3s ease;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .bookfold-tab.active,
    .bookfold-tab:hover {
      background: linear-gradient(135deg, #c9a55a 0%, #dfb76c 100%);
      color: #0f0a05;
      border-color: #dfb76c;
      box-shadow: 0 6px 20px rgba(201,165,90,0.35);
      transform: translateY(-2px);
    }

    /* Page counter */
    .bookfold-page-counter {
      text-align: center;
      font-family: 'Playfair Display', serif;
      font-size: 0.85em;
      color: #6b5a4e;
      font-style: italic;
      margin-top: 0;
      letter-spacing: 0.12em;
    }

    /* Navigation buttons */
    .bookfold-nav-btn {
      background: linear-gradient(135deg, #4c0519 0%, #6b1a1a 100%);
      color: #dfb76c;
      border: 1.5px solid rgba(201,165,90,0.4);
      border-radius: 8px;
      padding: 10px 20px;
      font-family: 'Playfair Display', serif;
      font-size: 0.9em;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 3px 10px rgba(76,5,25,0.25);
    }
    .bookfold-nav-btn:hover {
      background: linear-gradient(135deg, #dfb76c 0%, #c9a55a 100%);
      color: #3a0f14;
      border-color: #dfb76c;
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(201,165,90,0.3);
    }
    .bookfold-nav-btn:active { transform: translateY(0); }

    /* Corner peel */
    .bookfold-corner-peel {
      position: absolute;
      bottom: 20px;
      right: 20px;
      width: 40px;
      height: 40px;
      cursor: pointer;
      z-index: 20;
      opacity: 0;
      transform: scale(0);
      transform-origin: bottom right;
      transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .bookfold-corner-peel.visible { opacity: 1; transform: scale(1); }
    .bookfold-corner-peel::before {
      content: "";
      position: absolute;
      inset: 0;
      background: linear-gradient(135deg, transparent 50%, rgba(201,165,90,0.4) 50%);
      border-radius: 0 0 8px 0;
    }
    .bookfold-corner-peel::after {
      content: "›";
      position: absolute;
      bottom: 4px; right: 8px;
      font-size: 1.1em;
      color: #c9a55a;
      font-weight: 700;
      line-height: 1;
    }
    .bookfold-corner-peel:hover::before {
      background: linear-gradient(135deg, transparent 40%, rgba(201,165,90,0.7) 40%);
    }

    .no-items-page {
      text-align: center;
      font-style: italic;
      color: #8b7d75;
      padding: 40px 10px;
    }

    /* Bookfold responsive */
    @media (max-width: 700px) {
      .bookfold-arch-container { max-width: 100%; padding: 12px 8px 40px; }
      .bookfold-book { height: 800px; }
      .bookfold-page-base, .bookfold-page-flip {
        height: 800px;
        padding: 60px 24px 24px 36px;
        border-radius: 140px 140px 18px 18px;
      }
      .bookfold-page-base::before, .bookfold-page-flip::before {
        border-radius: 130px 130px 14px 14px;
      }
      .bookfold-category-title { font-size: 1.2em; letter-spacing: 0.1em; }
      .bookfold-item { gap: 12px; }
      .bookfold-item-img { width: 60px !important; height: 60px !important; }
      .bookfold-item-name { font-size: 0.9em; }
      .bookfold-item-price { font-size: 0.85em; }
      .bookfold-item-desc { font-size: 0.8em; }
      .bookfold-tab { padding: 8px 16px; font-size: 0.8em; }
      .bookfold-nav-btn { padding: 8px 14px; font-size: 0.8em; }
    }
    @media (max-width: 480px) {
      .bookfold-book { height: 700px; }
      .bookfold-page-base, .bookfold-page-flip {
        height: 700px;
        padding: 50px 16px 20px 28px;
        border-radius: 100px 100px 14px 14px;
      }
      .bookfold-page-base::before, .bookfold-page-flip::before {
        border-radius: 90px 90px 10px 10px;
      }
      .bookfold-page-base::after, .bookfold-page-flip::after {
        left: 8px;
      }
      .bookfold-item-img { width: 50px !important; height: 50px !important; }
      .bookfold-category-title { font-size: 1em; }
    }

    /* Classic Flip — matches the homepage arched paper menu */
    body.theme-classic-arched { background: #eae4d5 !important; color: #3a2212; }
    body.theme-classic-arched .header,
    body.theme-classic-arched footer { display: none !important; }
    body.theme-classic-arched .container { width: 100% !important; min-height: 100dvh; display: grid; place-items: stretch center; padding: 0 !important; overflow: hidden; background: #eae4d5; }
    body.theme-classic-arched .bookfold-arch-container { width: min(100%, 480px); max-width: 480px; height: 100dvh; margin: 0 auto; padding: 10px 4px 52px; overflow: hidden; border-radius: 0; background: #eae4d5; }
    body.theme-classic-arched .bookfold-arch-container::before { display: none; }
    body.theme-classic-arched .bookfold-book { height: calc(100dvh - 64px); min-height: 510px; cursor: pointer; perspective: 1200px; }
    body.theme-classic-arched .bookfold-page-base,
    body.theme-classic-arched .bookfold-page-flip { height: 100%; padding: 88px clamp(48px,13%,62px) 40px; overflow: hidden; border: 1px solid rgba(120,92,39,.22); border-radius: 158px 158px 18px 18px; color: #3a2212; background: #fcfaf5; box-shadow: inset 0 0 32px rgba(184,148,90,.08),0 12px 28px rgba(58,34,18,.15); }
    body.theme-classic-arched .bookfold-page-base::before,
    body.theme-classic-arched .bookfold-page-flip::before { inset: 7px; border: 1px solid rgba(184,148,90,.55); border-radius: 151px 151px 12px 12px; box-shadow: inset 0 0 0 6px #fcfaf5,inset 0 0 0 7px rgba(184,148,90,.28); }
    body.theme-classic-arched .bookfold-page-base::after,
    body.theme-classic-arched .bookfold-page-flip::after { top: 48px; bottom: 40px; left: 7px; width: 8px; background: repeating-linear-gradient(to bottom,#785c27 0,#a8853b 5px,transparent 5px,transparent 54px); border-radius: 4px; box-shadow: 1px 1px 2px rgba(0,0,0,.12); }
    body.theme-classic-arched .bookfold-page-content { position: relative; z-index: 2; height: 100%; display: flex; flex-direction: column; padding-bottom: 26px; }
    body.theme-classic-arched .classic-flip-frame { position: absolute; z-index: 1; inset: 0; width: 100%; height: 100%; padding: 4px; pointer-events: none; }
    body.theme-classic-arched .classic-flip-coils { position: absolute; z-index: 8; top: 42px; bottom: 42px; left: -8px; display: flex; flex-direction: column; justify-content: space-around; pointer-events: none; }
    body.theme-classic-arched .classic-flip-coils i { width: 17px; height: 7px; border: 1px solid rgba(64,46,17,.3); border-radius: 999px; background: linear-gradient(90deg,#785c27,#a8853b,#402e11); box-shadow: 0 2px 4px rgba(0,0,0,.25); }
    body.theme-classic-arched .classic-flip-footer { position: absolute; z-index: 3; left: 0; right: 0; bottom: 18px; display: flex; flex-direction: column; align-items: center; color: rgba(58,34,18,.48); font: 800 .46rem/1 'Cormorant Garamond',serif; letter-spacing: .14em; text-transform: uppercase; }
    body.theme-classic-arched .classic-flip-footer i { margin-top: 5px; color: rgba(184,148,90,.35); font-size: .4rem; font-style: normal; letter-spacing: .3em; }
    body.theme-classic-arched .classic-flip-brand { position: relative !important; z-index: 4; flex: 0 0 auto; margin: 12px 8px 6px; padding: 0 4px 12px; display: flex !important; flex-direction: column; align-items: center; text-align: center; visibility: visible !important; opacity: 1 !important; border-bottom: 1px solid rgba(184,148,90,.2); }
    body.theme-classic-arched .classic-flip-brand > span { color: #b8945a; font-size: 20px; line-height: 1; }
    body.theme-classic-arched .classic-flip-brand strong { max-width: 100%; margin-top: 5px; overflow: hidden; color: #6b1d0f; font: 700 1.08rem/1.08 'Cormorant Garamond',serif; letter-spacing: .13em; text-overflow: ellipsis; text-transform: uppercase; white-space: nowrap; }
    body.theme-classic-arched .classic-flip-brand small { max-width: 260px; margin-top: 5px; overflow: hidden; color: rgba(184,148,90,.92); font-size: .52rem; font-weight: 700; letter-spacing: .12em; text-overflow: ellipsis; text-transform: uppercase; white-space: nowrap; }
    body.theme-classic-arched .classic-flip-brand i { width: 52px; height: 1px; margin-top: 10px; background: linear-gradient(90deg,transparent,rgba(184,148,90,.45),transparent); }
    body.theme-classic-arched .bookfold-arch-ornament { display: none; }
    body.theme-classic-arched .bookfold-category-title { margin: 8px 0 16px; color: #4c0519; font: italic 700 1.05rem/1.1 'Cormorant Garamond',serif; letter-spacing: .03em; text-align: center; text-transform: none; }
    body.theme-classic-arched .bookfold-items-scroll { flex: 1; display: flex; flex-direction: column; gap: 8px; padding: 0 3px 10px; overflow-y: auto; scrollbar-width: none; }
    body.theme-classic-arched .bookfold-items-scroll::-webkit-scrollbar { display: none; }
    body.theme-classic-arched .classic-flip-item { position: relative; width: 84%; max-width: 300px; margin: 0 auto; padding: 5px 0 7px; border-bottom: 1px solid rgba(184,148,90,.12); }
    body.theme-classic-arched .classic-flip-item-line { width: 100%; min-width: 0; display: flex; align-items: baseline; gap: 6px; }
    body.theme-classic-arched .classic-flip-item-line span,
    body.theme-classic-arched .classic-flip-item-line b { color: #3a2212; font: 700 .8rem/1.15 'Cormorant Garamond',serif; white-space: nowrap; }
    body.theme-classic-arched .classic-flip-item-line span { min-width: 0; max-width: 68%; overflow: hidden; text-overflow: ellipsis; }
    body.theme-classic-arched .classic-flip-item-line b { flex: 0 0 auto; color: #6b1d0f; }
    body.theme-classic-arched .classic-flip-item-line i { min-width: 12px; flex: 1 1 auto; border-bottom: 1px dotted rgba(184,148,90,.58); transform: translateY(-2px); }
    body.theme-classic-arched .classic-flip-item p { width: 100%; margin: 3px 0 0; overflow: hidden; color: rgba(92,69,48,.76); font: italic 500 .6rem/1.45 'Cormorant Garamond',serif; letter-spacing: .02em; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    body.theme-classic-arched .classic-flip-action { width: 100%; min-height: 24px; display: flex; justify-content: flex-end; margin-top: 4px; }
    body.theme-classic-arched .classic-flip-action .bookfold-add-btn { min-width: 58px; padding: 5px 10px; border: 1px solid rgba(184,148,90,.55); border-radius: 7px; color: #6b1d0f; background: #fcfaf5; font: 800 .52rem/1 'DM Sans',sans-serif; letter-spacing: .06em; text-transform: uppercase; box-shadow: 0 2px 5px rgba(58,34,18,.1); }
    body.theme-classic-arched .classic-flip-action .bookfold-add-btn:hover { color: #fcfaf5; background: #6b1d0f; }
    body.theme-classic-arched .bookfold-tabs { position: absolute; z-index: 8; left: 10px; right: 10px; bottom: 6px; display: flex; gap: 5px; padding: 7px; overflow-x: auto; border-top: 1px solid rgba(184,148,90,.25); border-radius: 0 0 16px 16px; background: #dfd9c7; }
    body.theme-classic-arched .bookfold-tab { flex: 1 0 auto; min-width: 72px; padding: 7px 9px; border: 1px solid transparent; border-radius: 7px; color: rgba(92,69,48,.68); background: transparent; font: 800 .56rem/1 'DM Sans',sans-serif; letter-spacing: .08em; text-transform: uppercase; }
    body.theme-classic-arched .bookfold-tab.active { color: #6b1d0f; border-color: rgba(184,148,90,.55); background: #fcfaf5; box-shadow: 0 1px 3px rgba(58,34,18,.12); }
    body.theme-classic-arched .bookfold-arch-container > div:last-child { display: none !important; }
    body.theme-classic-arched .classic-flip-prompt { position: absolute; left: 0; right: 0; bottom: 45px; z-index: 7; margin: 0; color: rgba(92,69,48,.62); font-size: .52rem; font-weight: 900; letter-spacing: .12em; text-align: center; text-transform: uppercase; }
    body.theme-classic-arched .bookfold-corner-peel { right: 18px; bottom: 18px; width: 25px; height: 25px; border-radius: 8px 0 8px 0; }
    @media (min-width: 481px) {
      body.theme-classic-arched .bookfold-category-title { margin-top: 123px; }
    }
    @media (max-width: 480px) {
      body.theme-classic-arched .bookfold-arch-container { width: calc(100% - 12px); height: 100dvh; padding: 12px 3px 52px; }
      body.theme-classic-arched .bookfold-book { height: calc(100dvh - 66px); min-height: 470px; }
      body.theme-classic-arched .bookfold-page-base,
      body.theme-classic-arched .bookfold-page-flip { height: 100%; padding: 88px 42px 36px; border-radius: 126px 126px 16px 16px; }
      body.theme-classic-arched .bookfold-page-base::before,
      body.theme-classic-arched .bookfold-page-flip::before { border-radius: 119px 119px 10px 10px; }
      body.theme-classic-arched .classic-flip-item-line span,
      body.theme-classic-arched .classic-flip-item-line b { font-size: .7rem; }
    }

    /* ==========================================
       OLD BOOKLET CSS (kept for classic-arched fallback)
       ========================================== */
    .booklet-wrapper {
      width: 100%;
      max-width: 480px;
      margin: 25px auto 40px auto;
      perspective: 1200px;
    }
    .booklet-container {
      width: 100%;
      min-height: 520px;
      background: #faf6eb; /* Rich warm antique paper base */
      border-radius: 120px 120px 24px 24px;
      box-shadow: 
        0 30px 70px rgba(0,0,0,0.45), 
        0 10px 30px rgba(0,0,0,0.3),
        inset 0 0 40px rgba(184,151,102,0.12);
      border: 4px solid #1c140e;
      position: relative;
      transform-style: preserve-3d; /* Enable 3D layers rendering */
      padding: 0;
      overflow: visible;
    }
    /* Gold Spinal Hinge Spine Coil Binder Rings */
    .booklet-spinal-spine {
      width: 24px;
      height: calc(100% - 10px);
      background: linear-gradient(to right, #403024 0%, #1a120e 50%, #403024 100%);
      position: absolute;
      top: 5px;
      left: 10px;
      z-index: 100;
      border-radius: 6px;
      box-shadow: 2px 0 10px rgba(0,0,0,0.5);
      border: 1.5px solid #dfb76c;
    }
    /* Coils repeating down the spinal hinge */
    .booklet-spinal-spine::before {
      content: "";
      width: 100%;
      height: 100%;
      position: absolute;
      top: 0;
      left: 0;
      background-image: repeating-linear-gradient(
        0deg,
        transparent,
        transparent 28px,
        #dfb76c 28px,
        #f5d393 32px,
        #dfb76c 36px,
        transparent 36px,
        transparent 60px
      );
      opacity: 0.95;
    }
    /* Base Layer (Bottom Left Static Page) */
    .booklet-page {
      width: 100%;
      height: 100%;
      position: absolute;
      top: 0;
      left: 0;
      background: #faf6eb;
      border-radius: 120px 120px 24px 24px;
      padding: 30px 24px 35px 44px; /* Room on left side for spinal gold ring coil binding */
      backface-visibility: hidden; /* Hide the back side when turning over */
      box-sizing: border-box;
    }
    .booklet-page-base {
      z-index: 10;
    }
    /* Flippable Front Layer (Rotates Leftwards around Left Hinge Hinge Origin) */
    .booklet-page-flip {
      z-index: 20;
      transform-origin: left center;
      transition: transform 0.85s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.8s ease, filter 0.8s ease;
      box-shadow: -10px 10px 40px rgba(0,0,0,0.15);
    }
    /* Double arched gold leaf line framing */
    .booklet-page .arched-inner-frame {
      width: 100%;
      height: 100%;
      border: 2px solid rgba(161,127,78,0.55);
      outline: 1px solid rgba(161,127,78,0.25);
      outline-offset: -5px;
      border-radius: 105px 105px 16px 16px;
      padding: 110px 18px 24px 18px; /* High space at top for cathedral arch curvature */
      box-sizing: border-box;
      position: relative;
      display: flex;
      flex-direction: column;
    }
    /* Arched Book Filigree Corner Accents */
    .arched-book-corner-filigree {
      width: 14px;
      height: 14px;
      border: 1.5px solid rgba(161,127,78,0.45);
      position: absolute;
      pointer-events: none;
    }
    .arched-book-corner-filigree.top-left { top: 90px; left: 14px; border-right: none; border-bottom: none; border-radius: 4px 0 0 0; }
    .arched-book-corner-filigree.top-right { top: 90px; right: 14px; border-left: none; border-bottom: none; border-radius: 0 4px 0 0; }
    .arched-book-corner-filigree.bottom-left { bottom: 14px; left: 14px; border-right: none; border-top: none; border-radius: 0 0 0 4px; }
    .arched-book-corner-filigree.bottom-right { bottom: 14px; right: 14px; border-left: none; border-top: none; border-radius: 0 0 4px 0; }
    
    /* Arched Booklet Typography */
    .arched-book-title {
      font-family: 'Playfair Display', serif;
      font-weight: 900;
      color: #7a1f1d; /* Deep regal crimson heading */
      font-size: 1.6em;
      text-align: center;
      text-transform: uppercase;
      letter-spacing: 2px;
      margin: 0 0 16px 0;
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }
    .arch-page-number {
      font-family: 'DM Sans', sans-serif;
      font-size: 9px;
      font-weight: 700;
      color: #a17f4e;
      letter-spacing: 1px;
      text-transform: uppercase;
    }
    .arched-book-items {
      display: flex;
      flex-direction: column;
      gap: 16px;
      overflow-y: auto;
      flex-grow: 1;
      padding-right: 4px;
    }
    .arched-book-items::-webkit-scrollbar {
      width: 4px;
    }
    .arched-book-items::-webkit-scrollbar-thumb {
      background: rgba(161,127,78,0.25);
      border-radius: 2px;
    }
    
    /* Elegant Arched Booklet Items Rows */
    .book-menu-item {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      border-bottom: 1px dotted rgba(161,127,78,0.25);
      padding-bottom: 12px;
    }
    .book-menu-item:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }
    .book-item-image-frame {
      width: 54px;
      height: 54px;
      border-radius: 50% 50% 12px 12px; /* Cute arched individual food framing inside */
      border: 1.5px solid #a17f4e;
      overflow: hidden;
      flex-shrink: 0;
      box-shadow: 0 4px 8px rgba(0,0,0,0.06);
    }
    .book-item-image-frame img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .book-item-details {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .book-item-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .book-item-badge-name {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .book-indicator {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      display: inline-block;
      flex-shrink: 0;
    }
    .book-indicator.veg { background: #2e7d32; box-shadow: 0 0 4px rgba(46,125,50,0.4); }
    .book-indicator.nonveg { background: #c62828; box-shadow: 0 0 4px rgba(198,40,40,0.4); }
    
    .book-item-name {
      font-family: 'Playfair Display', serif;
      font-weight: 700;
      font-size: 1.05em;
      color: #24221f;
      margin: 0;
    }
    .book-item-price {
      font-family: 'DM Sans', sans-serif;
      font-weight: 900;
      font-size: 0.95em;
      color: #851c00; /* Luxury lining price crimson */
      flex-shrink: 0;
    }
    .book-item-desc {
      font-family: 'Cormorant Garamond', serif;
      font-style: italic;
      font-size: 0.9em;
      color: #55504c;
      line-height: 1.35;
      margin: 0;
    }
    .book-item-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 4px;
    }
    
    /* Interactive Corner-Peel Page Turner */
    .book-corner-peel {
      width: 48px;
      height: 48px;
      background: linear-gradient(135deg, transparent 50%, rgba(161,127,78,0.25) 50%, rgba(161,127,78,0.45) 100%);
      position: absolute;
      bottom: 0;
      right: 0;
      border-radius: 0 0 16px 0;
      cursor: pointer;
      display: flex;
      align-items: flex-end;
      justify-content: flex-end;
      padding: 4px;
      box-sizing: border-box;
      transform: scale(1);
      transform-origin: bottom right;
      transition: transform 0.2s ease;
    }
    .book-corner-peel:hover {
      transform: scale(1.1);
    }
    .corner-peel-text {
      font-family: 'DM Sans', sans-serif;
      font-size: 6px;
      font-weight: 800;
      color: #7a1f1d;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      opacity: 0.85;
    }
    
    /* Floating Navigation Booklet Controls */
    .booklet-nav-controls {
      display: flex;
      justify-content: space-between;
      align-items: center;
      width: 100%;
      max-width: 480px;
      margin: 16px auto 0 auto;
      gap: 12px;
    }
    .booklet-nav-btn {
      background: #faf6eb;
      color: #7a1f1d;
      border: 1.5px solid rgba(161,127,78,0.4);
      padding: 10px 18px;
      border-radius: 20px;
      font-family: 'Playfair Display', serif;
      font-weight: 700;
      font-size: 0.9em;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s ease;
      box-shadow: 0 4px 10px rgba(0,0,0,0.06);
    }
    .booklet-nav-btn:hover {
      background: #7a1f1d;
      color: #fff;
      border-color: #7a1f1d;
    }
    .no-items-page {
      text-align: center;
      font-style: italic;
      color: #8b7d75;
      padding: 40px 10px;
    }
    .success-checkmark .check-icon {
      display: grid !important;
      place-items: center !important;
      overflow: hidden !important;
      box-sizing: border-box !important;
      background: rgba(34, 197, 94, 0.08) !important;
      border: 4px solid #22c55e !important;
      box-shadow: 0 0 0 8px rgba(34, 197, 94, 0.08) !important;
    }
    .success-checkmark .check-icon::before {
      content: "✓" !important;
      display: block !important;
      position: static !important;
      width: auto !important;
      height: auto !important;
      color: #16a34a !important;
      background: transparent !important;
      border: 0 !important;
      border-radius: 0 !important;
      font: 900 42px/1 system-ui, sans-serif !important;
      transform: none !important;
    }
    .success-checkmark .check-icon::after,
    .success-checkmark .check-icon .icon-circle,
    .success-checkmark .check-icon .icon-fix,
    .success-checkmark .check-icon .icon-line {
      display: none !important;
    }
  </style>
</head>
<body class="${themeClass}">
  <header class="header">
    ${restaurant.qr_logo_url ? `
      <div class="restaurant-logo-container">
        <img class="restaurant-logo" src="${escapeHtml(restaurant.qr_logo_url)}" alt="${escapeHtml(restaurant.name)} Logo">
      </div>
    ` : ''}
    ${theme === 'sunset-blush' ? `
    <div class="sb-header-text">
      <h1>${escapeHtml(restaurant.name)}</h1>
      <p class="sb-tagline">${escapeHtml(restaurant.tagline || 'Welcome to our digital menu')}</p>
    </div>
    ` : `
    <h1>${escapeHtml(restaurant.name)}</h1>
    <p>${escapeHtml(restaurant.tagline || 'Welcome to our digital menu')}</p>
    `}
  </header>

  <nav class="menu-nav-wrap">
    <div class="category-strip">
      ${categories.map(cat => `
        <a href="#cat-${cat.id}" class="category-chip">
          <strong>${escapeHtml(cat.name)}</strong>
          <span>${cat.items.length} Items</span>
        </a>
      `).join('')}
    </div>
  </nav>

  <main class="container">
    <div class="search-filter-container">
      <div class="search-box-wrap">
        <span class="search-icon-svg">🔍</span>
        <input type="text" id="menu-search-input" placeholder="Search delicious dishes..." oninput="sortAndFilterItems()">
      </div>
      <div class="filters-sort-row">
        <div class="filter-pills">
          <button class="filter-btn active" data-filter="all" onclick="setFilter(this)">All</button>
          <button class="filter-btn" data-filter="veg" onclick="setFilter(this)">Veg Only 🥦</button>
          <button class="filter-btn" data-filter="popular" onclick="setFilter(this)">Popular 🔥</button>
        </div>
        <div class="sort-dropdown-wrap">
          <span class="sort-icon-svg" style="font-size: 14px; color: inherit; pointer-events: none; margin-right: 4px;">⇅</span>
          <select id="menu-sort-select" onchange="sortAndFilterItems()">
            <option value="default">Default Sort</option>
            <option value="price-low">Price: Low to High</option>
            <option value="price-high">Price: High to Low</option>
          </select>
        </div>
      </div>
    </div>

    ${isClosed ? `
    <div class="closed-notice-banner" style="background: #fee2e2; border: 1px solid #fca5a5; color: #991b1b; padding: 16px; border-radius: 12px; margin-bottom: 25px; text-align: center; font-family: 'DM Sans', sans-serif; display: flex; align-items: center; justify-content: center; gap: 10px; box-shadow: 0 4px 12px rgba(220, 38, 38, 0.05);">
      <span style="font-size: 20px;">🚨</span>
      <div style="text-align: left;">
        <strong style="font-weight: 700; display: block; margin-bottom: 2px;">Restaurant is currently closed</strong> 
        <span style="font-size: 0.9em; opacity: 0.95;">Operating hours: ${escapeHtml(restaurant.hours || 'Closed')}. Online ordering is currently disabled.</span>
      </div>
    </div>
    ` : ''}

    ${['classic-arched', 'bistro-bookfold', 'elegant-noir-bookfold', 'warm-cream-bookfold'].includes(theme) ? `
      <!-- BOOKFOLD ARCH CONTAINER -->
      <div class="bookfold-arch-container" id="bookfold-arch-container">
        <div class="bookfold-book" id="bookfold-book">
          ${classicFlipCoils}
          <!-- Base page (revealed after flip) -->
          <div class="bookfold-page-base" id="bookfold-page-base">
            ${classicFlipFrame}
            <div class="bookfold-page-content">
              <div class="bookfold-arch-ornament">— ✦ —</div>
              ${theme === 'classic-arched' ? `<div class="classic-flip-brand"><span>⚜</span><strong>${escapeHtml(restaurant.name)}</strong><small>${escapeHtml(restaurant.tagline || `${restaurant.type || 'Restaurant'} · Digital Menu`)}</small><i></i></div>` : ''}
              <div class="bookfold-category-title" id="bookfold-base-title"></div>
              <div class="bookfold-items-scroll" id="bookfold-base-items"></div>
            </div>
            ${classicFlipFooter}
          </div>
          <!-- Flippable page -->
          <div class="bookfold-page-flip" id="bookfold-page-flip">
            ${classicFlipFrame}
            <div class="bookfold-page-content">
              <div class="bookfold-arch-ornament">— ✦ —</div>
              ${theme === 'classic-arched' ? `<div class="classic-flip-brand"><span>⚜</span><strong>${escapeHtml(restaurant.name)}</strong><small>${escapeHtml(restaurant.tagline || `${restaurant.type || 'Restaurant'} · Digital Menu`)}</small><i></i></div>` : ''}
              <div class="bookfold-category-title" id="bookfold-flip-title"></div>
              <div class="bookfold-items-scroll" id="bookfold-flip-items"></div>
            </div>
            ${classicFlipFooter}
            <!-- Corner peel trigger -->
            <div class="bookfold-corner-peel" id="bookfold-corner-peel" title="Next page →"></div>
          </div>
        </div>
        ${theme === 'classic-arched' ? '<p class="classic-flip-prompt">Tap menu card to flip pages</p>' : ''}
        <!-- Category tabs -->
        <div class="bookfold-tabs" id="bookfold-tabs"></div>
        
        <!-- Navigation controls -->
        <div style="display: flex; justify-content: center; align-items: center; gap: 20px; margin-top: 24px;">
          <button class="bookfold-nav-btn" id="bookfold-prev-btn">← Previous</button>
          <div class="bookfold-page-counter" id="bookfold-page-counter" style="min-width: 120px; text-align: center;"></div>
          <button class="bookfold-nav-btn" id="bookfold-next-btn">Next →</button>
        </div>
      </div>
    ` : `
      <!-- Standard Scrolling Layout -->
      ${categories.map(cat => `
        <section id="cat-${cat.id}" class="section">
          <h2 class="section-title">
            <span class="section-name">${escapeHtml(cat.name)}</span>
            <span class="section-count">${cat.items.length} Items</span>
          </h2>
          <div class="section-items">
            ${cat.items.map((item, idx) => {
              const imageUrl = safeImageUrl(item.image_url) || getFoodPlaceholder(item.name, cat.name);
              const itemId = safeIdentifier(item.id);
              const itemPrice = Number(item.price) || 0;
              const escapedName = escapeHtml(item.name);
              const escapedDesc = escapeHtml(item.description);
              const escapedBadge = item.badge ? `<span class="item-badge">${escapeHtml(item.badge)}</span>` : '';
              const currencySymbol = menuCurrency;
              const escapedPrice = `<span class="currency">${escapeHtml(currencySymbol)}</span>${itemPrice}`;
              
              const dietaryType = normalizeDietaryType(item.dietary_type);
              const isVeg = dietaryType === 'veg' || dietaryType === 'vegan';
              const isNonVeg = dietaryType === 'non_veg' || dietaryType === 'egg';
              const isPopular = (item.badge || '').toLowerCase().includes('popular') || (item.badge || '').toLowerCase().includes('special');

              const actionBtn = isTableOrderingActive ? `
                <div class="order-action-btn-wrap" data-item-id="${itemId}" data-item-price="${itemPrice}">
                  <button class="add-to-cart-btn" onclick="addToCartById('${itemId}')">+ Add</button>
                  <div class="qty-adjuster hidden">
                    <button class="qty-btn minus" onclick="adjustQty('${itemId}', -1)" aria-label="Remove one ${escapedName}">−</button>
                    <span class="qty-val">0</span>
                    <button class="qty-btn plus" onclick="adjustQty('${itemId}', 1)" aria-label="Add one ${escapedName}">+</button>
                  </div>
                </div>
              ` : '';

              // ─── SWIGGY/ZOMATO DELIVERY LAYOUT (tokyo-izakaya / street-food-pop / french-patisserie) ───
              if (theme === 'street-food-pop' || theme === 'tokyo-izakaya' || theme === 'french-patisserie') {
                const vegBadge = isVeg ? `
                  <div class="delivery-veg-badge veg">
                    <span class="veg-indicator"></span>${dietaryType === 'vegan' ? 'Vegan' : 'Veg'}
                  </div>
                ` : isNonVeg ? `
                  <div class="delivery-veg-badge nonveg">
                    <span class="nonveg-indicator"></span>${dietaryType === 'egg' ? 'Contains Egg' : 'Non-Veg'}
                  </div>
                ` : `
                  <div class="delivery-veg-badge">
                    Dietary info unavailable
                  </div>
                `;
                
                const deliveryActionBtn = isTableOrderingActive ? `
                  <div class="delivery-action-wrap order-action-btn-wrap" data-item-id="${itemId}" data-item-price="${itemPrice}">
                    <button class="add-to-cart-btn" onclick="addToCartById('${itemId}')">ADD</button>
                    <div class="qty-adjuster hidden">
                      <button class="qty-btn minus" onclick="adjustQty('${itemId}', -1)" aria-label="Remove one ${escapedName}">−</button>
                      <span class="qty-val">0</span>
                      <button class="qty-btn plus" onclick="adjustQty('${itemId}', 1)" aria-label="Add one ${escapedName}">+</button>
                    </div>
                  </div>
                ` : '';

                return `
                  <div class="menu-item theme-delivery-card" data-index="${idx}" data-name="${escapedName}" data-desc="${escapedDesc}" data-price="${itemPrice}" data-veg="${isVeg ? 'true' : 'false'}" data-popular="${isPopular ? 'true' : 'false'}">
                    <div class="delivery-left">
                      ${vegBadge}
                      <h3 class="item-name">${escapedName}</h3>
                      <div class="item-price">${escapedPrice}</div>
                      <p class="item-desc">${escapedDesc}</p>
                      ${escapedBadge}
                    </div>
                    <div class="delivery-right">
                      <img src="${escapeHtml(imageUrl)}" alt="${escapedName}" class="delivery-thumb" loading="lazy">
                      ${deliveryActionBtn}
                    </div>
                  </div>
                `;
              }

              // ─── CAFE OPEN BOOK / SPREAD THEME (bistro-bookfold) ───
              if (['bistro-bookfold', 'elegant-noir-bookfold', 'warm-cream-bookfold'].includes(theme)) {
                return `
                  <div class="menu-item theme-bookfold-spread" data-index="${idx}" data-name="${escapedName}" data-desc="${escapedDesc}" data-price="${itemPrice}" data-veg="${isVeg ? 'true' : 'false'}" data-popular="${isPopular ? 'true' : 'false'}">
                    <div class="arched-inner-frame"></div>
                    <div class="bookfold-left">
                      <img src="${escapeHtml(imageUrl)}" alt="${escapedName}" loading="lazy">
                    </div>
                    <div class="bookfold-right">
                      <h3 class="item-name">
                        <span>${escapedName}</span>
                        <span class="item-price">${escapedPrice}</span>
                      </h3>
                      <p class="item-desc">${escapedDesc}</p>
                      <div class="bookfold-meta">
                        ${escapedBadge}
                        ${actionBtn}
                      </div>
                    </div>
                  </div>
                `;
              }

              // ─── HORIZONTAL SLIDER CAROUSEL (coastal-resort / aurora-glass) ───
              if (theme === 'coastal-resort' || theme === 'aurora-glass') {
                return `
                  <div class="menu-item theme-horizontal-slider" data-index="${idx}" data-name="${escapedName}" data-desc="${escapedDesc}" data-price="${itemPrice}" data-veg="${isVeg ? 'true' : 'false'}" data-popular="${isPopular ? 'true' : 'false'}">
                    <div class="slider-img-wrap">
                      <img src="${escapeHtml(imageUrl)}" alt="${escapedName}" class="slider-img" loading="lazy">
                      ${item.badge ? `<span class="item-card-badge">${escapeHtml(item.badge)}</span>` : ''}
                    </div>
                    <div class="slider-content">
                      <h3 class="item-name">${escapedName}</h3>
                      <p class="item-desc">${escapedDesc}</p>
                      <div class="slider-footer">
                        <div class="item-price">${escapedPrice}</div>
                        ${actionBtn}
                      </div>
                    </div>
                  </div>
                `;
              }

              // ─── CARD GRID THEMES (Modern Multi-column Cards Grid) ───
              if (theme === 'minimal' || theme === 'sunset-blush' || theme === 'gallery-grid' || theme === 'bento-mosaic' || theme === 'white-glass') {
                return `
                  <div class="menu-item theme-minimal-card" data-index="${idx}" data-name="${escapedName}" data-desc="${escapedDesc}" data-price="${itemPrice}" data-veg="${isVeg ? 'true' : 'false'}" data-popular="${isPopular ? 'true' : 'false'}">
                    <div class="item-card-image-wrap">
                      <img src="${escapeHtml(imageUrl)}" alt="${escapedName}" class="item-card-image" loading="lazy">
                      ${item.badge ? `<span class="item-card-badge">${escapeHtml(item.badge)}</span>` : ''}
                    </div>
                    <div class="item-card-content">
                      <div class="item-card-header">
                        <h3 class="item-name">${escapedName}</h3>
                        <div class="item-price">${escapedPrice}</div>
                      </div>
                      <p class="item-desc">${escapedDesc}</p>
                      <div class="item-card-footer">
                        ${actionBtn}
                      </div>
                    </div>
                  </div>
                `;
              }

              // ─── CLASSIC LINES THEMES (Circular Thumbnail + Fine-Dining Leader Lines) ───
              if (theme === 'classic' || theme === 'grand-hotel' || theme === 'luxury-cream' || theme === 'royal-gold' || theme === 'vintage-sage' || theme === 'premium-card' || theme === 'advanced') {
                return `
                  <div class="menu-item theme-classic-row" data-index="${idx}" data-name="${escapedName}" data-desc="${escapedDesc}" data-price="${itemPrice}" data-veg="${isVeg ? 'true' : 'false'}" data-popular="${isPopular ? 'true' : 'false'}">
                    <div class="item-classic-thumb">
                      <img src="${escapeHtml(imageUrl)}" alt="${escapedName}" loading="lazy">
                    </div>
                    <div class="item-classic-main">
                      <div class="item-classic-header">
                        <h3 class="item-name">${escapedName}</h3>
                        <span class="item-leader-dots"></span>
                        <div class="item-price">${escapedPrice}</div>
                      </div>
                      <p class="item-desc">${escapedDesc}</p>
                      <div class="item-classic-meta">
                        ${escapedBadge}
                        ${actionBtn}
                      </div>
                    </div>
                  </div>
                `;
              }

              // ─── POLAROID SCRAPBOOK THEMES (Chalkboard Polaroid Album) ───
              if (theme === 'rustic' || theme === 'cafe-bistro' || theme === 'forest-lodge' || theme === 'magazine-spread') {
                return `
                  <div class="menu-item theme-rustic-polaroid" data-index="${idx}" data-name="${escapedName}" data-desc="${escapedDesc}" data-price="${itemPrice}" data-veg="${isVeg ? 'true' : 'false'}" data-popular="${isPopular ? 'true' : 'false'}">
                    <div class="polaroid-wrapper">
                      <img src="${escapeHtml(imageUrl)}" alt="${escapedName}" class="polaroid-photo" loading="lazy">
                      <span class="polaroid-caption">${escapedName}</span>
                    </div>
                    <div class="rustic-details">
                      <div class="rustic-header">
                        <h3 class="item-name">${escapedName}</h3>
                        ${escapedBadge}
                      </div>
                      <p class="item-desc">${escapedDesc}</p>
                      <div class="rustic-footer">
                        <div class="item-price">${escapedPrice}</div>
                        ${actionBtn}
                      </div>
                    </div>
                  </div>
                `;
              }

              // ─── SLICK DARK ROW THEMES (Midnight High-Tech Right Rounded Container) ───
              if (theme === 'modern-dark' || theme === 'dark' || theme === 'imperial-onyx' || theme === 'cyber-punk' || theme === 'arabian-nights') {
                return `
                  <div class="menu-item theme-modern-dark-row" data-index="${idx}" data-name="${escapedName}" data-desc="${escapedDesc}" data-price="${itemPrice}" data-veg="${isVeg ? 'true' : 'false'}" data-popular="${isPopular ? 'true' : 'false'}">
                    <div class="modern-dark-left">
                      <h3 class="item-name">${escapedName}</h3>
                      <p class="item-desc">${escapedDesc}</p>
                      <div class="modern-dark-meta">
                        <div class="item-price">${escapedPrice}</div>
                        ${escapedBadge}
                      </div>
                    </div>
                    <div class="modern-dark-right">
                      <div class="modern-dark-thumb-wrap">
                        <img src="${escapeHtml(imageUrl)}" alt="${escapedName}" class="modern-dark-thumb" loading="lazy">
                      </div>
                      ${actionBtn}
                    </div>
                  </div>
                `;
              }

              // ─── DEFAULT FALLBACK (Standard layout with clean defaults) ───
              return `
                <div class="menu-item standard-theme-item" data-index="${idx}" data-name="${escapedName}" data-desc="${escapedDesc}" data-price="${itemPrice}" data-veg="${isVeg ? 'true' : 'false'}" data-popular="${isPopular ? 'true' : 'false'}">
                  <div class="item-thumb">
                    <img src="${escapeHtml(imageUrl)}" alt="${escapedName}" loading="lazy">
                  </div>
                  <div class="item-info">
                    <h3 class="item-name">${escapedName}</h3>
                    <p class="item-desc">${escapedDesc}</p>
                    ${escapedBadge}
                  </div>
                  <div class="item-price-action">
                    <div class="item-price">${escapedPrice}</div>
                    ${actionBtn}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      `).join('')}
    `}

    <footer class="footer">
      <div class="footer-info">
        <p><strong>${escapeHtml(restaurant.name)}</strong></p>
        <p>${escapeHtml(restaurant.address || '')}</p>
        <p>${escapeHtml(restaurant.phone || '')}</p>
      </div>
      <img src="${qrCode}" alt="Scan for menu" style="width: 120px; border-radius: 12px; margin: 15px 0;">
      <p style="font-size: 0.8em; color: #888;">Powered by DineWaves</p>
    </footer>
  </main>

  ${isTableOrderingActive ? `
  <!-- Floating Cart Bar -->
  <div id="floating-cart-bar" class="cart-bar">
    <div class="cart-bar-info">
      <span id="cart-item-count">0 Items</span>
      <span class="cart-bar-sep">•</span>
      <span id="cart-total-price">${escapeHtml(menuCurrency)}0</span>
    </div>
    <button class="cart-view-btn" aria-haspopup="dialog" aria-controls="cart-drawer" onclick="toggleCartDrawer(true)">View Cart 🛒</button>
  </div>

  <!-- Cart Drawer Overlay -->
  <div id="cart-drawer-overlay" class="drawer-overlay hidden" onclick="toggleCartDrawer(false)">
    <div id="cart-drawer" class="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title" tabindex="-1" onclick="event.stopPropagation()">
      <div class="drawer-header">
        <h3 id="cart-drawer-title">Your Cart</h3>
        <button class="close-drawer-btn" aria-label="Close cart" onclick="toggleCartDrawer(false)">&times;</button>
      </div>
      
      <div id="drawer-items-list" class="drawer-items">
        <!-- Dynamic list of items -->
      </div>
      
      <!-- Checkout Details Form -->
      <form id="checkout-form" class="checkout-form-container" onsubmit="event.preventDefault(); placeOrder();">
        <h4 class="form-title">Checkout & Order</h4>
        <div class="input-group">
          <label for="checkout-guest-name">Your Name *</label>
          <input type="text" id="checkout-guest-name" placeholder="Enter your name" required>
        </div>
        <div class="input-group">
          <label for="checkout-guest-phone">Phone Number *</label>
          <input type="tel" id="checkout-guest-phone" placeholder="Phone number" inputmode="tel" autocomplete="tel" required>
        </div>
        <div class="input-group">
          <label for="checkout-guest-email">Email Address (Optional)</label>
          <input type="email" id="checkout-guest-email" placeholder="guest@example.com">
        </div>
        <div class="input-group">
          <label for="checkout-guest-table">Table Number *</label>
          <select id="checkout-guest-table" required>
            <!-- Generated dynamically -->
          </select>
        </div>
        
        <div id="checkout-error-msg" class="checkout-error hidden" role="alert"></div>
        
        <button type="submit" class="place-order-btn">Confirm & Place Order ⚡</button>
      </form>
    </div>
  </div>

  <!-- Order Tracking & Confirmation Overlay -->
  <div id="order-tracking-overlay" class="tracking-card-container hidden">
    <div class="tracking-card" role="dialog" aria-modal="true" aria-labelledby="tracking-title" tabindex="-1">
      <div class="tracking-header" aria-live="polite">
        <div class="success-checkmark">
          <div class="check-icon">
            <span class="icon-line line-tip"></span>
            <span class="icon-line line-long"></span>
            <div class="icon-circle"></div>
            <div class="icon-fix"></div>
          </div>
        </div>
        <h3 id="tracking-title">Order Placed!</h3>
        <p>Kitchen is review-ready.</p>
      </div>
      
      <div class="order-summary-box">
        <div class="summary-line">
          <span>Order ID:</span>
          <strong id="track-order-id">—</strong>
        </div>
        <div class="summary-line">
          <span>Table Number:</span>
          <strong id="track-table-number">—</strong>
        </div>
        <div class="summary-line">
          <span>Customer Name:</span>
          <strong id="track-customer-name">—</strong>
        </div>
        <div class="summary-line">
          <span>Preparation Status:</span>
          <span class="status-badge pending" id="track-status">Pending</span>
        </div>
        <div class="summary-line">
          <span>Payment Status:</span>
          <span class="status-badge unpaid" id="track-payment-status">Unpaid</span>
        </div>
        <div class="summary-line total">
          <span>Total Amount:</span>
          <strong id="track-total-amount">${escapeHtml(menuCurrency)}0</strong>
        </div>
      </div>
      
      <div id="drawer-items-summary" class="summary-items">
        <!-- Summary of line items -->
      </div>
      
      <!-- Payments gate -->
      <div id="online-payment-section" class="payment-section hidden">
        <button class="pay-now-btn" id="pay-now-order-btn" onclick="payForOrder()">Pay Online with Razorpay 💳</button>
        <p class="payment-note">Secure Route split payouts powered by Razorpay</p>
      </div>
      
      <button class="back-to-menu-btn" onclick="resetAndBackToMenu()">Browse Menu & Order More</button>
    </div>
  </div>
  ` : ''}

  ${paymentScript}
  <script>
    // Searching, Filtering, and Sorting logic
    window.sortAndFilterItems = function() {
      const query = document.getElementById('menu-search-input').value.toLowerCase().trim();
      const filterType = document.querySelector('.filter-btn.active')?.dataset.filter || 'all';
      const sortBy = document.getElementById('menu-sort-select').value;

      document.querySelectorAll('.section').forEach(section => {
        const itemsContainer = section.querySelector('.section-items');
        if (!itemsContainer) return;

        const items = Array.from(itemsContainer.querySelectorAll('.menu-item'));
        let visibleCount = 0;

        items.forEach(item => {
          const name = item.dataset.name.toLowerCase();
          const desc = item.dataset.desc.toLowerCase();
          const isVeg = item.dataset.veg === 'true';
          const isPopular = item.dataset.popular === 'true';

          const matchesSearch = !query || name.includes(query) || desc.includes(query);
          const matchesVeg = filterType !== 'veg' || isVeg;
          const matchesPopular = filterType !== 'popular' || isPopular;

          if (matchesSearch && matchesVeg && matchesPopular) {
            item.style.setProperty('display', '', 'important');
            visibleCount++;
          } else {
            item.style.setProperty('display', 'none', 'important');
          }
        });

        // Hide section entirely if no visible items
        if (visibleCount > 0) {
          section.style.setProperty('display', '', 'important');
        } else {
          section.style.setProperty('display', 'none', 'important');
        }

        // Sorting
        if (sortBy === 'price-low' || sortBy === 'price-high') {
          items.sort((a, b) => {
            const priceA = parseFloat(a.dataset.price) || 0;
            const priceB = parseFloat(b.dataset.price) || 0;
            return sortBy === 'price-low' ? priceA - priceB : priceB - priceA;
          });
          items.forEach(item => itemsContainer.appendChild(item));
        } else {
          // Default sort (original indices)
          items.sort((a, b) => parseInt(a.dataset.index, 10) - parseInt(b.dataset.index, 10));
          items.forEach(item => itemsContainer.appendChild(item));
        }
      });
    };

    window.setFilter = function(btn) {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      sortAndFilterItems();
    };

    const THEME = "${theme}";
    const CURRENCY = "${escapeHtml(menuCurrency)}";
    const IS_CLOSED = ${isClosed};
    const IS_TABLE_ORDERING_ACTIVE = ${isTableOrderingActive};
    const IS_HOMEPAGE_PREVIEW = ${isHomepagePreview};
    const categoriesData = ${safeJsonForScript(categories.map(cat => ({
      id: safeIdentifier(cat.id),
      name: String(cat.name || ''),
      items: cat.items.map(item => ({
        id: safeIdentifier(item.id),
        name: String(item.name || ''),
        description: String(item.description || ''),
        badge: String(item.badge || ''),
        dietary_type: normalizeDietaryType(item.dietary_type),
        price: Number(item.price) || 0,
        image_url: safeImageUrl(item.image_url) || getFoodPlaceholder(item.name, cat.name)
      }))
    })))};

    // ── Bookfold Page Flip Implementation ──
    if (['classic-arched', 'bistro-bookfold', 'elegant-noir-bookfold', 'warm-cream-bookfold'].includes(THEME)) {
      (function() {
        let currentCategoryIndex = 0;
        let isFlipping = false;
        const bookfoldCart = {};
        const tagLabels = { veg: '🌿 Veg', chef: "👨‍🍳 Chef's Pick", popular: '⭐ Popular' };

        // Synthesized page flip sound
        function playPageFlipSound() {
          try {
            const audio = new Audio();
            audio.src = '/audio/page-flip.mp3';
            audio.volume = 0.6;
            audio.currentTime = 0.1;
            audio.play().catch(() => { playSynthPageFlip(); });
          } catch (_) { playSynthPageFlip(); }
        }
        function playSynthPageFlip() {
          try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const sr = ctx.sampleRate;
            const dur = 1.2;
            const buf = ctx.createBuffer(1, sr * dur, sr);
            const data = buf.getChannelData(0);
            for (let i = 0; i < data.length; i++) {
              const t = i / sr;
              let env = Math.exp(-t * 1.8);
              let noise = (Math.random() * 2 - 1) * 0.35;
              let bend = Math.sin(2 * Math.PI * 40 * t) * 0.08 * Math.exp(-t * 1.2);
              let texture = Math.sin(2 * Math.PI * 250 * t) * 0.1 * Math.exp(-t * 1.8);
              let whisper = Math.sin(2 * Math.PI * 800 * t) * 0.05 * Math.exp(-t * 2.5);
              data[i] = (noise + bend + texture + whisper) * env * 0.5;
            }
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const lpf = ctx.createBiquadFilter();
            lpf.type = 'lowpass';
            lpf.frequency.value = 3000;
            lpf.Q.value = 0.5;
            const hpf = ctx.createBiquadFilter();
            hpf.type = 'highpass';
            hpf.frequency.value = 100;
            const gain = ctx.createGain();
            gain.gain.value = 0.35;
            src.connect(hpf);
            hpf.connect(lpf);
            lpf.connect(gain);
            gain.connect(ctx.destination);
            src.start();
            setTimeout(() => ctx.close(), 1300);
          } catch (_) { /* fail silently */ }
        }

        function renderItems(containerId, categoryIndex) {
          const container = document.getElementById(containerId);
          if (!container) return;
          const cat = categoriesData[categoryIndex];
          if (!cat) {
            container.innerHTML = '<div class="no-items-page">No items in this category.</div>';
            return;
          }
          if (cat.items.length === 0) {
            container.innerHTML = '<div class="no-items-page">No items in this category.</div>';
            return;
          }
          container.innerHTML = cat.items.map((item, idx) => {
            const itemKey = \`bf-\${categoryIndex}-\${idx}\`;
            const qty = bookfoldCart[itemKey] || 0;
            const dietaryType = ['veg', 'vegan', 'non_veg', 'egg', 'unknown'].includes(item.dietary_type) ? item.dietary_type : 'unknown';
            const tags = [];
            if (dietaryType === 'veg' || dietaryType === 'vegan') tags.push('veg');
            if ((item.badge||'').toLowerCase().includes('chef')) tags.push('chef');
            if ((item.badge||'').toLowerCase().includes('popular')) tags.push('popular');
            const tagsHtml = tags.map(t => \`<span class="bookfold-item-tag \${t}">\${tagLabels[t]||t}</span>\`).join('');
            const addBtnHtml = IS_TABLE_ORDERING_ACTIVE
              ? (qty > 0
                  ? \`<div style="display:flex;align-items:center;gap:6px">
                      <button onclick="window.bfAdjust('\${itemKey}',-1)" style="background:#4c0519;color:#dfb76c;border:none;border-radius:4px;width:22px;height:22px;font-size:1em;cursor:pointer;font-weight:700">−</button>
                      <span style="font-family:'Playfair Display',serif;font-size:0.85em;color:#4c0519;font-weight:700;min-width:16px;text-align:center">\${qty}</span>
                      <button onclick="window.bfAdjust('\${itemKey}',1)" style="background:#4c0519;color:#dfb76c;border:none;border-radius:4px;width:22px;height:22px;font-size:1em;cursor:pointer;font-weight:700">+</button>
                    </div>\`
                  : \`<button class="bookfold-add-btn" onclick="window.bfAdd('\${itemKey}','\${containerId}',\${categoryIndex})">+ Add</button>\`)
              : '';
            if (THEME === 'classic-arched') {
              return \`<div class="classic-flip-item"><div class="classic-flip-item-line"><span>\${escapeHtml(item.name)}</span><i></i><b>\${CURRENCY}\${Number(item.price) || 0}</b></div><p>\${escapeHtml(item.description || '')}</p><div class="classic-flip-action">\${addBtnHtml}</div></div>\`;
            }
            return \`
              <div class="bookfold-item">
                <img class="bookfold-item-img" src="\${escapeHtml(item.image_url)}" alt="\${escapeHtml(item.name)}" loading="lazy" onerror="this.style.display='none'" style="width:90px;height:90px;border-radius:70px 70px 10px 10px;object-fit:cover;border:2px solid rgba(201,165,90,0.6);box-shadow:0 4px 12px rgba(0,0,0,0.1);">
                <div class="bookfold-item-details">
                  <div class="bookfold-item-name-row">
                    <span class="bookfold-item-name">\${escapeHtml(item.name)}</span>
                    <span class="bookfold-item-price">\${CURRENCY}\${Number(item.price) || 0}</span>
                  </div>
                  <div class="bookfold-item-desc">\${escapeHtml(item.description || '')}</div>
                  <div class="bookfold-item-footer">
                    <div class="bookfold-item-tags">\${tagsHtml}</div>
                    \${addBtnHtml}
                  </div>
                </div>
              </div>\`;
          }).join('');
        }

        window.bfAdd = function(key, containerId, catIdx) {
          bookfoldCart[key] = (bookfoldCart[key] || 0) + 1;
          // Also sync with main cart if table ordering active
          if (IS_TABLE_ORDERING_ACTIVE && window.addToCart) {
            const cat = categoriesData[catIdx];
            const itemIdx = parseInt(key.split('-')[2]);
            if (cat && cat.items[itemIdx]) {
              const item = cat.items[itemIdx];
              window.addToCart(item.id, item.name, item.price);
            }
          }
          renderItems(containerId, catIdx);
        };
        window.bfAdjust = function(key, delta) {
          const parts = key.split('-');
          const categoryIndex = Number(parts[1]);
          const itemIndex = Number(parts[2]);
          const item = categoriesData[categoryIndex]?.items[itemIndex];
          bookfoldCart[key] = Math.max(0, (bookfoldCart[key] || 0) + delta);
          if (IS_TABLE_ORDERING_ACTIVE && item && window.adjustQty) window.adjustQty(item.id, delta);
          renderItems('bookfold-flip-items', currentCategoryIndex);
          renderItems('bookfold-base-items', (currentCategoryIndex + 1) % categoriesData.length);
        };

        function renderTabs() {
          const tabsEl = document.getElementById('bookfold-tabs');
          if (!tabsEl) return;
          tabsEl.innerHTML = categoriesData.map((cat, i) => \`
            <button class="bookfold-tab \${i === currentCategoryIndex ? 'active' : ''}" onclick="window.bookfoldGoTo(\${i})">\${escapeHtml(cat.name)}</button>
          \`).join('');
          const counter = document.getElementById('bookfold-page-counter');
          if (counter) counter.textContent = \`Page \${currentCategoryIndex + 1} of \${categoriesData.length}\`;
        }

        window.bookfoldGoTo = function(targetIndex) {
          if (isFlipping || targetIndex === currentCategoryIndex) return;
          isFlipping = true;
          const pageFlip = document.getElementById('bookfold-page-flip');
          const peelEl = document.getElementById('bookfold-corner-peel');

          // Pre-load base page with target content
          renderItems('bookfold-base-items', targetIndex);
          const baseTitle = document.getElementById('bookfold-base-title');
          if (baseTitle) baseTitle.textContent = categoriesData[targetIndex] ? categoriesData[targetIndex].name : '';

          // Hide peel
          if (peelEl) peelEl.classList.remove('visible');

          // Play paper flip sound
          playPageFlipSound();

          // Trigger 3D flip
          if (pageFlip) pageFlip.classList.add('is-flipping');

          setTimeout(() => {
            if (pageFlip) {
              pageFlip.classList.remove('is-flipping');
              void pageFlip.offsetWidth;
            }
            renderItems('bookfold-flip-items', targetIndex);
            const flipTitle = document.getElementById('bookfold-flip-title');
            if (flipTitle) flipTitle.textContent = categoriesData[targetIndex] ? categoriesData[targetIndex].name : '';
            currentCategoryIndex = targetIndex;
            window.currentCategoryIndex = targetIndex;
            renderTabs();
            setTimeout(() => { if (peelEl) peelEl.classList.add('visible'); isFlipping = false; }, 200);
          }, 1250);
        };

        function initBookfold() {
          if (categoriesData.length === 0) {
            const flipItems = document.getElementById('bookfold-flip-items');
            if (flipItems) flipItems.innerHTML = '<div class="no-items-page">No menu items added yet.</div>';
            return;
          }
          window.currentCategoryIndex = currentCategoryIndex;
          window.bookfoldData = categoriesData;

          renderItems('bookfold-flip-items', 0);
          renderItems('bookfold-base-items', Math.min(1, categoriesData.length - 1));
          const flipTitle = document.getElementById('bookfold-flip-title');
          const baseTitle = document.getElementById('bookfold-base-title');
          if (flipTitle) flipTitle.textContent = categoriesData[0].name;
          if (baseTitle && categoriesData.length > 1) baseTitle.textContent = categoriesData[1].name;
          renderTabs();

          if (THEME === 'classic-arched') {
            const book = document.getElementById('bookfold-book');
            if (book) book.addEventListener('click', event => {
              if (event.target.closest('button')) return;
              window.bookfoldGoTo((currentCategoryIndex + 1) % categoriesData.length);
            });
          }

          const peelEl = document.getElementById('bookfold-corner-peel');
          if (peelEl) {
            peelEl.addEventListener('click', () => window.bookfoldGoTo((currentCategoryIndex + 1) % categoriesData.length));
            setTimeout(() => peelEl.classList.add('visible'), 800);
          }

          // Wire up nav buttons
          const prevBtn = document.getElementById('bookfold-prev-btn');
          const nextBtn = document.getElementById('bookfold-next-btn');
          if (prevBtn) prevBtn.addEventListener('click', () => window.bookfoldGoTo((currentCategoryIndex - 1 + categoriesData.length) % categoriesData.length));
          if (nextBtn) nextBtn.addEventListener('click', () => window.bookfoldGoTo((currentCategoryIndex + 1) % categoriesData.length));
        }

        // Initialize on DOM ready
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', initBookfold);
        } else {
          initBookfold();
        }
      })();
    }

    // Smooth scroll for category chips (non-bookfold themes)
    document.querySelectorAll('.category-chip').forEach((chip, index) => {
      chip.addEventListener('click', e => {
        e.preventDefault();
        if (['classic-arched', 'bistro-bookfold', 'elegant-noir-bookfold', 'warm-cream-bookfold'].includes(THEME)) {
          window.bookfoldGoTo && window.bookfoldGoTo(index);
          return;
        }
        const id = chip.getAttribute('href').substring(1);
        const el = document.getElementById(id);
        if (!el) return;
        const offset = 80;
        const bodyRect = document.body.getBoundingClientRect().top;
        const elementRect = el.getBoundingClientRect().top;
        const elementPosition = elementRect - bodyRect;
        const offsetPosition = elementPosition - offset;
        window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
      });
    });

    ${isTableOrderingActive ? `
    // Table Ordering Client Side Logic
    const REST_ID = "${restaurant.id}";
    const REST_NAME = "${escapeHtml(restaurant.name)}";
    const TABLE_COUNT = ${Number(restaurant.table_count) || 10};
    const IS_TABLE_QR_ENABLED = ${restaurant.is_table_qr_enabled !== false};
    // CURRENCY already declared above
    // IS_CLOSED already declared above
    
    let cart = [];
    let trackingInterval = null;
    let currentOrderId = null;

    // Load guest details from sessionStorage (privacy-safe, wiped on tab close)
    function loadCachedGuestDetails() {
      let cachedName = '';
      let cachedPhone = '';
      try {
        cachedName = sessionStorage.getItem('dw_guest_name') || '';
        cachedPhone = sessionStorage.getItem('dw_guest_phone') || '';
      } catch (_) {}
      
      const nameEl = document.getElementById('checkout-guest-name');
      const phoneEl = document.getElementById('checkout-guest-phone');
      
      if (nameEl) nameEl.value = cachedName;
      if (phoneEl) phoneEl.value = cachedPhone;
    }

    // Initialize table options from 1 to TABLE_COUNT
    function initTableSelector() {
      const select = document.getElementById('checkout-guest-table');
      if (!select) return;
      
      select.innerHTML = '';
      for (let i = 1; i <= TABLE_COUNT; i++) {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = 'Table ' + i;
        select.appendChild(opt);
      }
      
      // Auto-fill from URL query param ?table=X
      const params = new URLSearchParams(window.location.search);
      const urlTable = parseInt(params.get('table'), 10);
      if (IS_TABLE_QR_ENABLED && urlTable >= 1 && urlTable <= TABLE_COUNT) {
        select.value = urlTable;
        select.disabled = true; // Lock table number to prevent user changes
        select.style.borderColor = '#10b981'; // Emerald green border
        select.style.background = '#f0fdf4'; // Light green background
        select.style.color = '#065f46'; // Emerald text
        
        // Append a beautiful high-fidelity secure lock badge below the selector if not already present
        if (!document.getElementById('checkout-table-lock-badge')) {
          const indicator = document.createElement('div');
          indicator.id = 'checkout-table-lock-badge';
          indicator.style.display = 'flex';
          indicator.style.alignItems = 'center';
          indicator.style.gap = '6px';
          indicator.style.marginTop = '6px';
          indicator.style.fontSize = '11.5px';
          indicator.style.fontWeight = '700';
          indicator.style.color = '#059669'; // Emerald
          indicator.innerHTML = '🛡️ Securely Locked via DineWaves QR Scan';
          select.parentNode.appendChild(indicator);
        }
      }
    }

    let cartReturnFocus = null;

    // Toggle drawer visibility
    window.toggleCartDrawer = function(show) {
      const overlay = document.getElementById('cart-drawer-overlay');
      if (!overlay) return;
      
      if (show) {
        cartReturnFocus = document.activeElement;
        overlay.classList.remove('hidden');
        loadCachedGuestDetails();
        initTableSelector();
        renderCartDrawer();
        setTimeout(() => document.getElementById('cart-drawer')?.focus(), 0);
      } else {
        overlay.classList.add('hidden');
        if (cartReturnFocus && typeof cartReturnFocus.focus === 'function') cartReturnFocus.focus();
      }
    };

    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const cartOverlay = document.getElementById('cart-drawer-overlay');
      if (cartOverlay && !cartOverlay.classList.contains('hidden')) toggleCartDrawer(false);
      const trackingOverlay = document.getElementById('order-tracking-overlay');
      if (trackingOverlay && !trackingOverlay.classList.contains('hidden')) trackingOverlay.classList.add('hidden');
    });

    function findMenuItemById(itemId) {
      for (const category of categoriesData) {
        const item = category.items.find(candidate => candidate.id === itemId);
        if (item) return item;
      }
      return null;
    }

    window.addToCartById = function(itemId) {
      const item = findMenuItemById(itemId);
      if (!item) return;
      window.addToCart(item.id, item.name, Number(item.price) || 0);
    };

    // Add to cart
    window.addToCart = function(itemId, name, price) {
      if (IS_CLOSED) {
        alert("This restaurant is currently closed. Online ordering is paused.");
        return;
      }
      const existing = cart.find(i => i.itemId === itemId);
      if (existing) {
        existing.quantity++;
      } else {
        cart.push({ itemId, name, price, quantity: 1, notes: '' });
      }
      updateUI();
    };

    // Quantity adjuster
    window.adjustQty = function(itemId, change) {
      if (IS_CLOSED) {
        alert("This restaurant is currently closed. Online ordering is paused.");
        return;
      }
      const idx = cart.findIndex(i => i.itemId === itemId);
      if (idx === -1) {
        if (change > 0) {
          const item = findMenuItemById(itemId);
          if (item) {
            cart.push({ itemId: item.id, name: item.name, price: Number(item.price) || 0, quantity: change, notes: '' });
          }
        }
        updateUI();
        renderCartDrawer();
        return;
      }
      
      cart[idx].quantity += change;
      if (cart[idx].quantity <= 0) {
        cart.splice(idx, 1);
      }
      updateUI();
      renderCartDrawer();
    };

    // Update item notes in cart
    window.updateItemNotes = function(itemId, val) {
      const item = cart.find(i => i.itemId === itemId);
      if (item) {
        item.notes = val;
      }
    };

    // Synchronize Add button and +/- adjusters on the menu
    function updateUI() {
      const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
      const totalCost = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
      
      // Update floating cart bar
      const bar = document.getElementById('floating-cart-bar');
      if (bar) {
        if (totalCount > 0) {
          bar.classList.add('visible');
          document.getElementById('cart-item-count').textContent = totalCount + ' Item' + (totalCount !== 1 ? 's' : '');
          document.getElementById('cart-total-price').textContent = CURRENCY + totalCost;
        } else {
          bar.classList.remove('visible');
        }
      }
      
      // Update menu action wrappers
      document.querySelectorAll('.order-action-btn-wrap').forEach(wrap => {
        const itemId = wrap.dataset.itemId;
        const addBtn = wrap.querySelector('.add-to-cart-btn');
        const adjuster = wrap.querySelector('.qty-adjuster');
        const qtyVal = wrap.querySelector('.qty-val');
        
        const cartItem = cart.find(i => i.itemId === itemId);
        if (cartItem && cartItem.quantity > 0) {
          if (addBtn) addBtn.classList.add('hidden');
          if (adjuster) adjuster.classList.remove('hidden');
          if (qtyVal) qtyVal.textContent = cartItem.quantity;
        } else {
          if (addBtn) addBtn.classList.remove('hidden');
          if (adjuster) adjuster.classList.add('hidden');
        }
      });
    }

    // Render cart items inside cart drawer
    function renderCartDrawer() {
      const container = document.getElementById('drawer-items-list');
      if (!container) return;
      
      container.innerHTML = '';
      
      if (cart.length === 0) {
        container.innerHTML = \`
          <div class="drawer-empty">
            <div class="drawer-empty-ico">🛒</div>
            <div class="drawer-empty-txt">Your cart is empty</div>
          </div>
        \`;
        return;
      }
      
      cart.forEach(item => {
        const itemEl = document.createElement('div');
        itemEl.className = 'drawer-item';
        itemEl.innerHTML = \`
          <div class="drawer-item-row">
            <div class="drawer-item-info">
              <div class="drawer-item-name">\${escapeHtml(item.name)}</div>
              <div class="drawer-item-price">\${CURRENCY}\${item.price * item.quantity}</div>
            </div>
            <div class="qty-adjuster">
              <button class="qty-btn" onclick="adjustQty('\${item.itemId}', -1)">−</button>
              <span class="qty-val">\${item.quantity}</span>
              <button class="qty-btn" onclick="adjustQty('\${item.itemId}', 1)">+</button>
            </div>
          </div>
          <input type="text" class="item-notes-input" placeholder="Cooking requests (e.g. no onions)" value="\${escapeHtml(item.notes)}" onchange="updateItemNotes('\${item.itemId}', this.value)">
        \`;
        container.appendChild(itemEl);
      });
    }

    // Place Order API
    window.placeOrder = async function() {
      if (IS_HOMEPAGE_PREVIEW) {
        if (!cart.length) return;
        const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
        const demoOrder = {
          id: 'homepage-demo-order',
          table_number: 7,
          customer_name: 'Demo Guest',
          total_amount: totalAmount,
          status: 'confirmed',
          payment_status: 'unpaid',
          items: cart.map(item => ({ ...item }))
        };
        cart = [];
        updateUI();
        toggleCartDrawer(false);
        showOrderTracking(demoOrder, false);
        return;
      }

      const name = document.getElementById('checkout-guest-name').value.trim();
      const phone = document.getElementById('checkout-guest-phone').value.trim();
      const emailEl = document.getElementById('checkout-guest-email');
      const email = emailEl ? emailEl.value.trim() : null;
      const table = document.getElementById('checkout-guest-table').value;
      const errorEl = document.getElementById('checkout-error-msg');
      
      if (errorEl) {
        errorEl.classList.add('hidden');
        errorEl.textContent = '';
      }
      
      if (!name || !phone || !table) {
        showError('Please fill in all details.');
        return;
      }
      
      const normalizedPhone = phone.replace(/[^0-9]/g, '');
      if (!/^\\d{6,15}$/.test(normalizedPhone)) {
        showError('Please enter a valid phone number.');
        return;
      }
      
      // Verify email if provided
      if (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
        showError('Please enter a valid email address.');
        return;
      }
      
      const btn = document.querySelector('.place-order-btn');
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Placing Order…';
      
      try {
        const payload = {
          restaurantId: REST_ID,
          customerName: name,
          customerPhone: normalizedPhone,
          customerEmail: email,
          tableNumber: parseInt(table, 10),
          items: cart.map(i => ({ itemId: i.itemId, quantity: i.quantity, notes: i.notes }))
        };
        
        const response = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Server error placing order');
        }
        
        // Cache credentials when storage is available; sandboxed previews may block it.
        try {
          sessionStorage.setItem('dw_guest_name', name);
          sessionStorage.setItem('dw_guest_phone', normalizedPhone);
          if (email) sessionStorage.setItem('dw_guest_email', email);
        } catch (_) {}
        
        // Clear Cart
        cart = [];
        updateUI();
        toggleCartDrawer(false);
        
        // Load tracking overlay
        showOrderTracking(data.order, data.payment_enabled);
      } catch (err) {
        showError(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    };

    function showError(msg) {
      const errorEl = document.getElementById('checkout-error-msg');
      if (errorEl) {
        errorEl.classList.remove('hidden');
        errorEl.textContent = msg;
      }
    }

    // Render Order Tracking page
    function showOrderTracking(order, paymentEnabled) {
      currentOrderId = order.id;
      
      document.getElementById('track-order-id').textContent = '#' + order.id.substring(0, 8).toUpperCase();
      document.getElementById('track-table-number').textContent = 'Table ' + order.table_number;
      document.getElementById('track-customer-name').textContent = order.customer_name;
      document.getElementById('track-total-amount').textContent = CURRENCY + order.total_amount;
      
      updateStatusBadge('track-status', order.status);
      updateStatusBadge('track-payment-status', order.payment_status);
      
      // Render item breakdown
      const summaryList = document.getElementById('drawer-items-summary');
      if (summaryList) {
        summaryList.innerHTML = '';
        order.items.forEach(item => {
          const row = document.createElement('div');
          row.className = 'summary-item-row';
          row.innerHTML = \`
            <span>\${escapeHtml(item.name)} <strong>x \${item.quantity}</strong></span>
            <span>\${CURRENCY}\${item.price * item.quantity}</span>
          \`;
          summaryList.appendChild(row);
        });
      }
      
      // Online Payments Split Payouts Gated check
      const paymentSec = document.getElementById('online-payment-section');
      if (paymentSec) {
        if (paymentEnabled && order.payment_status === 'unpaid') {
          paymentSec.classList.remove('hidden');
        } else {
          paymentSec.classList.add('hidden');
        }
      }
      
      // Open overlay tracking card
      const overlay = document.getElementById('order-tracking-overlay');
      if (overlay) {
        overlay.classList.remove('hidden');
        setTimeout(() => overlay.querySelector('[role="dialog"]')?.focus(), 0);
      }
      if (IS_HOMEPAGE_PREVIEW) return;
      
      // Start dynamic status polling every 5 seconds
      if (trackingInterval) clearInterval(trackingInterval);
      trackingInterval = setInterval(() => pollOrderStatus(order.id, paymentEnabled), 5000);
    }

    // Poll Order Status from dynamic customer API
    async function pollOrderStatus(orderId, paymentEnabled) {
      try {
        const response = await fetch('/api/orders/status/' + orderId);
        if (!response.ok) return;
        
        const data = await response.json();
        if (data && data.success && data.order) {
          const o = data.order;
          
          updateStatusBadge('track-status', o.status);
          updateStatusBadge('track-payment-status', o.payment_status);
          
          // If payment succeeds, hide checkout button
          const paymentSec = document.getElementById('online-payment-section');
          if (paymentSec) {
            if (o.payment_status === 'paid' || !paymentEnabled) {
              paymentSec.classList.add('hidden');
            } else {
              paymentSec.classList.remove('hidden');
            }
          }
          
          // Stop polling if served / completed
          if (o.status === 'served') {
            clearInterval(trackingInterval);
            trackingInterval = null;
          }
        }
      } catch (e) {
        console.error('Polling status failed:', e);
      }
    }

    function updateStatusBadge(badgeId, val) {
      const badge = document.getElementById(badgeId);
      if (!badge) return;
      
      badge.textContent = val.toUpperCase();
      badge.className = 'status-badge ' + val;
    }

    // Pay online Razorpay splits
    window.payForOrder = async function() {
      if (!currentOrderId) return;
      
      const btn = document.getElementById('pay-now-order-btn');
      btn.disabled = true;
      btn.textContent = 'Initiating Checkout…';
      
      try {
        const response = await fetch('/api/payments/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: currentOrderId, restaurantId: REST_ID })
        });
        
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Failed to initialize payment');
        }
        
        const options = {
          key: data.keyId,
          amount: data.amount,
          currency: data.currency,
          name: REST_NAME,
          description: 'Table Order Check',
          order_id: data.razorpayOrderId,
          handler: function(resp) {
            // Payment success - refresh immediately
            pollOrderStatus(currentOrderId, true);
          },
          prefill: {
            name: document.getElementById('checkout-guest-name')?.value || '',
            contact: document.getElementById('checkout-guest-phone')?.value || ''
          },
          theme: { color: "${categoryColor}" }
        };
        
        const rzp = new Razorpay(options);
        rzp.open();
      } catch (err) {
        alert(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Pay Online with Razorpay 💳';
      }
    };

    window.resetAndBackToMenu = function() {
      if (trackingInterval) {
        clearInterval(trackingInterval);
        trackingInterval = null;
      }
      currentOrderId = null;
      document.getElementById('order-tracking-overlay').classList.add('hidden');
    };
    ` : ''}

    // Helper: secure escape strings on dynamic elements
    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
  </script>
</body>
</html>
    `;

    res.send(html);
  } catch (err) {
    res.status(500).send('<h1>Internal Server Error</h1>');
  }
});

module.exports = router;

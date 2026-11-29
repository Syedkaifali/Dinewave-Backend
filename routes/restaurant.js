const express = require('express');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const busboy = require('busboy');
const path = require('path');
const { db, logActivity } = require('../config/db');
const { requireAuth, requireRestaurantAccess } = require('../middleware/auth');
const { TEMPLATES } = require('../utils/templates');
const https = require('https');
const http = require('http');

const router = express.Router();

// SSRF protection: only allow proxying images from these trusted hosts.
const PROXY_IMAGE_ALLOWED_HOSTS = new Set([
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
  'images.unsplash.com',
  'lh3.googleusercontent.com',
  'media-assets.swiggy.com',
  'images.swiggy.com',
  'res.cloudinary.com',
  'b.zmtcdn.com',
  'im1.dineout.co.in'
]);

/** Reject private, loopback, link-local, and reserved IP literals to prevent SSRF to internal services. */
function isPrivateOrReservedHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '0.0.0.0' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  // IPv6 loopback / link-local / unique-local
  if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  // IPv4 literal ranges
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10) return true;                          // 10.0.0.0/8
    if (a === 127) return true;                         // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true;            // 169.254.0.0/16 link-local (cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
    if (a === 192 && b === 168) return true;            // 192.168.0.0/16
    if (a === 0) return true;                           // 0.0.0.0/8
  }
  return false;
}

/** Validate a candidate proxy URL against protocol, allow-list, and private-IP rules. */
function isAllowedProxyUrl(candidate) {
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return false;
  }
  // Force HTTPS only — all allow-listed hosts serve over TLS, and plain http
  // opens a downgrade / internal-plaintext-service vector.
  if (parsed.protocol !== 'https:') return false;
  if (isPrivateOrReservedHost(parsed.hostname)) return false;
  const h = parsed.hostname.toLowerCase();
  if (PROXY_IMAGE_ALLOWED_HOSTS.has(h)) return true;
  if (
    h.endsWith('.zmtcdn.com') ||
    h.endsWith('.swiggy.com') ||
    h.endsWith('.cloudinary.com') ||
    h.endsWith('.googleusercontent.com') ||
    h.endsWith('.dineout.co.in') ||
    h.endsWith('.unsplash.com')
  ) {
    return true;
  }
  return false;
}

function fetchImage(targetUrl, res, depth = 0) {
  // Re-validate on every hop so redirects cannot escape the allow-list.
  if (!isAllowedProxyUrl(targetUrl)) {
    return res.status(400).send('URL not allowed');
  }
  if (depth > 3) {
    return res.status(508).send('Too many redirects');
  }
  try {
    const parsedUrl = new URL(targetUrl);
    const client = parsedUrl.protocol === 'https:' ? https : http;
    const req = client.get(targetUrl, { timeout: 10000 }, (stream) => {
      if ([301, 302, 307, 308].includes(stream.statusCode)) {
        if (!stream.headers.location) {
          return res.status(502).send('Invalid redirect');
        }
        const redirectUrl = new URL(stream.headers.location, targetUrl).href;
        stream.resume(); // drain the redirect response
        return fetchImage(redirectUrl, res, depth + 1);
      }
      if (stream.statusCode !== 200) {
        return res.status(stream.statusCode).send('Failed to fetch image');
      }
      const contentType = stream.headers['content-type'] || 'image/png';
      // Only proxy image content — never HTML/JSON from an internal service.
      if (!contentType.startsWith('image/')) {
        stream.resume();
        return res.status(415).send('Not an image');
      }
      res.set('Access-Control-Allow-Origin', '*');
      res.set('Content-Type', contentType);
      res.set('Cache-Control', 'public, max-age=31536000');
      stream.pipe(res);
    });
    req.on('timeout', () => req.destroy(new Error('Request timed out')));
    req.on('error', (e) => {
      if (!res.headersSent) res.status(500).send(e.message);
    });
  } catch (err) {
    if (!res.headersSent) res.status(400).send('Invalid URL');
  }
}

router.get('/proxy-image', (req, res) => {
  if (!req.query.url) return res.status(400).send('No url');
  if (!isAllowedProxyUrl(req.query.url)) {
    return res.status(400).send('URL not allowed');
  }
  fetchImage(req.query.url, res);
});

// Hard upload ceiling (30MB) enforced at the parser level so oversized bodies are
// rejected while streaming instead of being fully buffered into memory first.
const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1
  }
});

const multipartParser = (req, res, next) => {
  if (req.rawBody) {
    try {
      // Enforce the same 30MB / single-file ceiling on the Cloud Functions (busboy) path
      // so an oversized upload is aborted instead of being buffered wholesale into memory.
      const busboyInstance = busboy({
        headers: req.headers,
        limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 }
      });
      const filePromises = [];
      let aborted = false;
      req.files = [];

      busboyInstance.on('file', (fieldname, file, info) => {
        const { filename, encoding, mimeType } = info;
        const chunks = [];

        const filePromise = new Promise((resolve, reject) => {
          file.on('limit', () => {
            // busboy fires 'limit' when fileSize is exceeded; reject the whole request.
            aborted = true;
            reject(Object.assign(new Error('File exceeds the 30MB upload limit.'), { status: 400 }));
          });
          file.on('data', (chunk) => {
            chunks.push(chunk);
          });
          file.on('end', () => {
            if (aborted) return;
            const buffer = Buffer.concat(chunks);
            const fileObj = {
              fieldname,
              originalname: filename,
              encoding,
              mimetype: mimeType,
              buffer: buffer,
              size: buffer.length
            };
            req.files.push(fileObj);
            if (!req.file) {
              req.file = fileObj;
            }
            resolve();
          });
          file.on('error', (err) => {
            reject(err);
          });
        });

        filePromises.push(filePromise);
      });

      busboyInstance.on('finish', () => {
        Promise.all(filePromises)
          .then(() => {
            next();
          })
          .catch((err) => {
            next(err);
          });
      });

      busboyInstance.on('error', (err) => {
        next(err);
      });

      busboyInstance.end(req.rawBody);
    } catch (err) {
      next(err);
    }
  } else {
    upload.single('file')(req, res, next);
  }
};

const THEMES = new Set([
  'classic', 'dark', 'minimal', 'rustic', 'advanced', 'modern-dark',
  'vintage-sage', 'premium-card', 'luxury-cream', 'white-glass', 'sunset-blush',
  'imperial-onyx', 'arabian-nights', 'cafe-bistro', 'coastal-resort', 'grand-hotel', 'ember-crust',
  'tokyo-izakaya', 'french-patisserie', 'aurora-glass', 'gallery-grid', 'bento-mosaic',
  'magazine-spread', 'bistro-bookfold', 'elegant-noir-bookfold', 'warm-cream-bookfold', 'street-food-pop', 'classic-arched'
]);

function cleanText(value, max = 255) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function isHexColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function parsePrice(value) {
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? price : null;
}

function normalizeDietaryType(value) {
  const type = cleanText(value, 20).toLowerCase().replace('-', '_');
  return ['veg', 'non_veg', 'vegan', 'egg', 'unknown'].includes(type) ? type : 'unknown';
}

function sanitizeMenuImageUrl(value) {
  const url = cleanText(value, 1000);
  if (!url) return null;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  return isAllowedProxyUrl(url) ? url : null;
}

function canEditRestaurant(req, res) {
  if (!req.user || req.user.role === 'staff') {
    res.status(403).json({ error: 'Staff users do not have edit permissions' });
    return false;
  }
  return true;
}

function restaurantAccess(req, res, next) {
  requireRestaurantAccess(req, res, next);
}

// Get restaurant menu (categories & items formatted for frontend)
router.get('/:id/menu', async (req, res) => {
  try {
    const { id } = req.params;
    const rDoc = await db.collection('restaurants').doc(id).get();
    
    if (!rDoc.exists) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    const categoriesSnap = await db.collection('categories')
      .where('restaurant_id', '==', id)
      .orderBy('sort_order')
      .get();
    
    const itemsSnap = await db.collection('items')
      .where('restaurant_id', '==', id)
      .get();
    
    const itemsByCat = {};
    itemsSnap.docs.forEach(doc => {
      const item = { ...doc.data(), id: doc.id };
      if (!itemsByCat[item.category_id]) itemsByCat[item.category_id] = [];
      itemsByCat[item.category_id].push(item);
    });

    const menu = categoriesSnap.docs.map(doc => {
      const cat = { ...doc.data(), id: doc.id };
      const items = itemsByCat[cat.id] || [];
      return {
        ...cat,
        items: items.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      };
    });

    res.json(menu);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get restaurant info
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const rDoc = await db.collection('restaurants').doc(id).get();
    
    if (!rDoc.exists) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    const categoriesSnap = await db.collection('categories')
      .where('restaurant_id', '==', id)
      .orderBy('sort_order')
      .get();
    
    const itemsSnap = await db.collection('items')
      .where('restaurant_id', '==', id)
      .get();

    res.json({
      restaurant: { ...rDoc.data(), id: rDoc.id },
      categories: categoriesSnap.docs.map(d => ({ ...d.data(), id: d.id })),
      items: itemsSnap.docs.map(d => ({ ...d.data(), id: d.id }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update restaurant info (auth required)
router.put('/:id/info', restaurantAccess, updateRestaurantInfo);

async function updateRestaurantInfo(req, res) {
  try {
    const { id } = req.params;
    const { name, type, tagline, address, phone, hours, website, currency, brand_color, theme } = req.body;
    if (!canEditRestaurant(req, res)) return;

    const restName = cleanText(name, 100);
    if (!restName) return res.status(400).json({ error: 'Restaurant name required' });

    const safeColor = isHexColor(brand_color) ? brand_color : '#C8411A';
    const safeTheme = THEMES.has(theme) ? theme : 'classic';

    await db.collection('restaurants').doc(id).update({
      name: restName,
      type: cleanText(type, 100),
      tagline: cleanText(tagline, 255),
      address: cleanText(address, 255),
      phone: cleanText(phone, 40),
      hours: cleanText(hours, 120),
      website: cleanText(website, 255),
      currency: cleanText(currency, 8) || '₹',
      brand_color: safeColor,
      theme: safeTheme
    });

    await logActivity({ userId: req.user.id, restaurantId: id, action: 'restaurant_info_updated', details: restName, ipAddress: req.ip });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

router.patch('/:id/qr_settings', restaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    if (!canEditRestaurant(req, res)) return;

    const { qr_color, qr_style, qr_logo_url } = req.body;
    const updates = {};
    if (qr_color !== undefined) updates.qr_color = isHexColor(qr_color) ? qr_color : '#1A2240';
    if (qr_style !== undefined) updates.qr_style = qr_style;
    if (qr_logo_url !== undefined) updates.qr_logo_url = qr_logo_url;

    await db.collection('restaurants').doc(id).update(updates);
    res.json({ success: true, updates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Upload menu file (auth required)
router.post('/:id/upload', restaurantAccess, multipartParser, async (req, res) => {
  try {
    const { id } = req.params;
    if (!canEditRestaurant(req, res)) return;
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const file = req.file;
    const fileExt = path.extname(file.originalname).toLowerCase();
    const isPdf = file.mimetype === 'application/pdf' || fileExt === '.pdf';
    const isImage = file.mimetype.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(fileExt);

    if (!isPdf && !isImage) {
      return res.status(400).json({ error: 'Invalid file type. Only PDF and Images (PNG, JPG, JPEG, WEBP) are allowed.' });
    }

    // Size limits (PDF: 30MB, Images: 10MB)
    if (isPdf && file.size > 30 * 1024 * 1024) {
      return res.status(400).json({ error: 'PDF file size exceeds 30MB limit.' });
    }
    if (isImage && file.size > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image file size exceeds 10MB limit.' });
    }

    let publicUrl = '';
    let storageSaved = false;
    const lastErrors = [];

    // Try Firebase Storage — use the same bucket the app was initialized with,
    // then fall back to the two common naming conventions.
    try {
      const admin = require('firebase-admin');
      const projectId = admin.app().options.projectId || process.env.GCLOUD_PROJECT || 'dinewaves-b0471';
      const configuredBucket = admin.app().options.storageBucket;

      // Build priority list: configured bucket first, then both naming variants
      const newSuffix = `${projectId}.firebasestorage.app`;
      const oldSuffix = `${projectId}.appspot.com`;
      const bucketNames = [];
      if (configuredBucket && configuredBucket !== '') bucketNames.push(configuredBucket);
      if (!bucketNames.includes(newSuffix)) bucketNames.push(newSuffix);
      if (!bucketNames.includes(oldSuffix)) bucketNames.push(oldSuffix);

      for (const bName of bucketNames) {
        try {
          console.log(`Attempting upload to Firebase Storage bucket: ${bName}`);
          const bucket = admin.storage().bucket(bName);
          const fileName = `menu_${uuidv4()}${fileExt}`;
          const blob = bucket.file(fileName);

          await blob.save(file.buffer, {
            metadata: { contentType: file.mimetype },
            public: true,
            resumable: false
          });

          try {
            await blob.makePublic();
          } catch (pubErr) {
            // makePublic sometimes throws when bucket-level public access is already set
            console.log(`makePublic info (non-fatal) for bucket ${bName}:`, pubErr.message);
          }

          if (process.env.USE_LOCAL_MOCK_DB === 'true') {
            publicUrl = `/uploads/${fileName}`;
          } else {
            publicUrl = `https://storage.googleapis.com/${bName}/${blob.name}`;
          }
          storageSaved = true;
          console.log(`✓ Uploaded file: ${publicUrl}`);
          break;
        } catch (bucketErr) {
          const msg = `Bucket ${bName} failed: ${bucketErr.message}`;
          console.warn(msg);
          lastErrors.push(msg);
        }
      }
    } catch (err) {
      const msg = `Firebase storage init failed: ${err.message}`;
      console.error(msg);
      lastErrors.push(msg);
    }

    // Do NOT fall back to tmpdir — it is ephemeral on serverless hosts and files
    // will disappear after every cold-start / deploy. Return a clear error instead.
    if (!storageSaved) {
      const details = lastErrors.join('; ');
      console.error(`All Firebase Storage buckets failed: ${details}`);
      return res.status(500).json({
        error: 'Could not save your file to Firebase Storage. Please check that the Firebase Storage bucket is created and the service account has Storage Admin permissions.',
        details
      });
    }

    res.json({ success: true, url: publicUrl, filename: file.originalname });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update restaurant menu settings (auth required)
router.put('/:id/menu-settings', restaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    const { menu_type, menu_pdf_url, menu_images, menu_images_layout, menu_images_transition } = req.body;
    if (!canEditRestaurant(req, res)) return;

    const allowedTypes = ['digital', 'pdf', 'images'];
    const safeType = allowedTypes.includes(menu_type) ? menu_type : 'digital';

    const updateData = { menu_type: safeType };

    if (menu_images_layout !== undefined) {
      const allowedLayouts = ['horizontal', 'vertical'];
      updateData.menu_images_layout = allowedLayouts.includes(menu_images_layout) ? menu_images_layout : 'horizontal';
    }

    if (menu_images_transition !== undefined) {
      const allowedTransitions = ['slide', 'fade', 'cube', 'coverflow', 'flip', 'creative'];
      updateData.menu_images_transition = allowedTransitions.includes(menu_images_transition) ? menu_images_transition : 'slide';
    }

    if (menu_pdf_url !== undefined) {
      updateData.menu_pdf_url = cleanText(menu_pdf_url, 1024);
    }

    if (menu_images !== undefined) {
      if (!Array.isArray(menu_images)) {
        return res.status(400).json({ error: 'menu_images must be an array' });
      }
      updateData.menu_images = menu_images.map(img => ({
        id: cleanText(img.id, 100) || uuidv4(),
        url: cleanText(img.url, 1024)
      }));
    }

    await db.collection('restaurants').doc(id).update(updateData);

    await logActivity({
      userId: req.user.id,
      restaurantId: id,
      action: 'menu_settings_updated',
      details: `type: ${safeType}`,
      ipAddress: req.ip
    });

    res.json({ success: true, restaurant: updateData });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Change password (auth required)
router.put('/:id/password', restaurantAccess, async (req, res) => {
  try {
      const { id } = req.params;
      const { current_password, new_password } = req.body;

      if (!new_password || new_password.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters' });
      }

      const userDoc = await db.collection('users').doc(req.user.id).get();
      if (!userDoc.exists) {
        return res.status(404).json({ error: 'User not found' });
      }
      const user = userDoc.data();

      const passwordMatch = await bcrypt.compare(current_password, user.password_hash);
      if (!passwordMatch) {
        return res.status(401).json({ error: 'Current password is incorrect' });
      }

      const newPasswordHash = await bcrypt.hash(new_password, 10);
      await db.collection('users').doc(req.user.id).update({ password_hash: newPasswordHash });

      await logActivity({ userId: req.user.id, restaurantId: id, action: 'password_changed', details: 'Own password changed', ipAddress: req.ip });
      res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add category
router.post('/:id/categories', restaurantAccess, async (req, res) => {
  try {
      if (!canEditRestaurant(req, res)) return;
      const { id } = req.params;
      const { name, description } = req.body;
      const catName = cleanText(name, 80);

      if (!catName) {
        return res.status(400).json({ error: 'Category name required' });
      }

      const catId = uuidv4();
      const existingCats = await db.collection('categories').where('restaurant_id', '==', id).get();
      const nextOrder = existingCats.empty ? 0 : Math.max(...existingCats.docs.map(d => d.data().sort_order || 0)) + 1;

      await db.collection('categories').doc(catId).set({
        restaurant_id: id,
        name: catName,
        description: cleanText(description, 255),
        sort_order: nextOrder,
        created_at: new Date().toISOString()
      });

      await logActivity({ userId: req.user.id, restaurantId: id, action: 'category_created', details: catName, ipAddress: req.ip });
      res.json({ id: catId, name: catName, description: cleanText(description, 255) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/categories/order', restaurantAccess, async (req, res) => {
  try {
    if (!canEditRestaurant(req, res)) return;
    const { id } = req.params;
    const { category_ids } = req.body;

    if (!Array.isArray(category_ids) || category_ids.length === 0) {
      return res.status(400).json({ error: 'Category order required' });
    }

    const batch = db.batch();
    for (let index = 0; index < category_ids.length; index++) {
      const catRef = db.collection('categories').doc(category_ids[index]);
      batch.update(catRef, { sort_order: index });
    }
    await batch.commit();

    await logActivity({ userId: req.user.id, restaurantId: id, action: 'categories_reordered', details: `${category_ids.length} categories`, ipAddress: req.ip });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update category
router.put('/:id/categories/:catId', restaurantAccess, async (req, res) => {
  try {
      if (!canEditRestaurant(req, res)) return;
      const { id, catId } = req.params;
      const { name, description } = req.body;
      const catName = cleanText(name, 80);
      if (!catName) return res.status(400).json({ error: 'Category name required' });

      await db.collection('categories').doc(catId).update({
        name: catName,
        description: cleanText(description, 255)
      });

      await logActivity({ userId: req.user.id, restaurantId: id, action: 'category_updated', details: catName, ipAddress: req.ip });
      res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete category
router.delete('/:id/categories/:catId', restaurantAccess, async (req, res) => {
  try {
      if (!canEditRestaurant(req, res)) return;
      const { id, catId } = req.params;

      // Delete items in category
      const itemsSnap = await db.collection('items').where('category_id', '==', catId).get();
      const batch = db.batch();
      itemsSnap.docs.forEach(doc => batch.delete(doc.ref));
      
      // Delete category
      batch.delete(db.collection('categories').doc(catId));
      
      await batch.commit();

      await logActivity({ userId: req.user.id, restaurantId: id, action: 'category_deleted', details: catId, ipAddress: req.ip });
      res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add menu item
router.post('/:id/items', restaurantAccess, async (req, res) => {
  try {
      if (!canEditRestaurant(req, res)) return;
      const { id } = req.params;
      const { category_id, name, description, price, badge, image_url, dietary_type, is_available } = req.body;
      const itemName = cleanText(name, 120);
      const itemPrice = parsePrice(price);

      if (!category_id || !itemName || itemPrice === null) {
        return res.status(400).json({ error: 'Missing required fields' });
      }
      
      const catDoc = await db.collection('categories').doc(category_id).get();
      if (!catDoc.exists || catDoc.data().restaurant_id !== id) {
        return res.status(400).json({ error: 'Invalid category' });
      }

      const itemId = uuidv4();
      const existingItems = await db.collection('items').where('category_id', '==', category_id).get();
      const nextOrder = existingItems.empty ? 0 : Math.max(...existingItems.docs.map(d => d.data().sort_order || 0)) + 1;

      await db.collection('items').doc(itemId).set({
        category_id,
        restaurant_id: id,
        name: itemName,
        description: cleanText(description, 500),
        price: itemPrice,
        badge: cleanText(badge, 80),
        dietary_type: normalizeDietaryType(dietary_type),
        is_available: is_available !== false,
        image_url: sanitizeMenuImageUrl(image_url),
        sort_order: nextOrder,
        created_at: new Date().toISOString()
      });

      await logActivity({ userId: req.user.id, restaurantId: id, action: 'item_created', details: itemName, ipAddress: req.ip });
      res.json({ id: itemId, category_id, name: itemName, description: cleanText(description, 500), price: itemPrice, badge: cleanText(badge, 80), dietary_type: normalizeDietaryType(dietary_type), is_available: is_available !== false, image_url: sanitizeMenuImageUrl(image_url) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update menu item
router.put('/:id/items/:itemId', restaurantAccess, async (req, res) => {
  try {
      if (!canEditRestaurant(req, res)) return;
      const { id, itemId } = req.params;
      
      const itemDoc = await db.collection('items').doc(itemId).get();
      if (!itemDoc.exists || itemDoc.data().restaurant_id !== id) {
        return res.status(404).json({ error: 'Item not found' });
      }
      const current = itemDoc.data();

      const nextCategoryId = req.body.category_id || current.category_id;
      const catDoc = await db.collection('categories').doc(nextCategoryId).get();
      if (!catDoc.exists || catDoc.data().restaurant_id !== id) {
        return res.status(400).json({ error: 'Invalid category' });
      }

      const nextName = req.body.name !== undefined ? cleanText(req.body.name, 120) : current.name;
      if (!nextName) return res.status(400).json({ error: 'Item name required' });

      const nextPrice = req.body.price !== undefined ? parsePrice(req.body.price) : Number(current.price);
      if (nextPrice === null) return res.status(400).json({ error: 'Valid price required' });

      const nextDescription = req.body.description !== undefined ? cleanText(req.body.description, 500) : current.description;
      const nextBadge = req.body.badge !== undefined ? cleanText(req.body.badge, 80) : current.badge;
      const nextImageUrl = req.body.image_url !== undefined ? sanitizeMenuImageUrl(req.body.image_url) : current.image_url;
      const nextDietaryType = req.body.dietary_type !== undefined ? normalizeDietaryType(req.body.dietary_type) : normalizeDietaryType(current.dietary_type);
      const nextAvailability = req.body.is_available !== undefined ? req.body.is_available === true : current.is_available !== false;

      const updates = {
        category_id: nextCategoryId,
        name: nextName,
        description: nextDescription,
        price: nextPrice,
        badge: nextBadge,
        dietary_type: nextDietaryType,
        is_available: nextAvailability
      };
      if (nextImageUrl !== undefined) updates.image_url = nextImageUrl;

      await db.collection('items').doc(itemId).update(updates);

      await logActivity({ userId: req.user.id, restaurantId: id, action: 'item_updated', details: nextName, ipAddress: req.ip });
      res.json({ success: true, updates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete menu item
router.delete('/:id/items/:itemId', restaurantAccess, async (req, res) => {
  try {
      if (!canEditRestaurant(req, res)) return;
      const { id, itemId } = req.params;

      const itemDoc = await db.collection('items').doc(itemId).get();
      if (!itemDoc.exists || itemDoc.data().restaurant_id !== id) {
        return res.status(404).json({ error: 'Item not found' });
      }

      await db.collection('items').doc(itemId).delete();

      await logActivity({ userId: req.user.id, restaurantId: id, action: 'item_deleted', details: itemId, ipAddress: req.ip });
      res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/restaurants/:id/customers ──────────────────────────
// PRO plan feature to fetch aggregated customer CRM data
router.get('/:id/customers', restaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    
    const restDoc = await db.collection('restaurants').doc(id).get();
    if (!restDoc.exists) return res.status(404).json({ error: 'Not found' });

    // Fetch all orders for this restaurant (in a real production app with millions of orders, 
    // we would use a dedicated customers collection that is updated on each order via Cloud Functions)
    const snapshot = await db.collection('orders')
                             .where('restaurant_id', '==', id)
                             .get();
                             
    const customersMap = {}; // phone -> { name, phone, email, visits, total_spend, last_visit }
    
    let totalRevenue = 0;
    let totalOrders = 0;
    
    const nowMs = Date.now();
    const oneDayAgo = nowMs - 24 * 60 * 60 * 1000;
    const oneWeekAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
    const oneMonthAgo = nowMs - 30 * 24 * 60 * 60 * 1000;
    
    let lastDayRevenue = 0;
    let lastDayOrders = 0;
    let lastWeekRevenue = 0;
    let lastWeekOrders = 0;
    let lastMonthRevenue = 0;
    let lastMonthOrders = 0;
    
    snapshot.forEach(doc => {
      const data = doc.data();
      const phone = data.customer_phone;
      const status = data.status || 'pending';
      const createdTime = data.created_at ? new Date(data.created_at).getTime() : 0;
      
      if (status === 'cancelled') return; // Ignore cancelled orders for analytics & CRM
      
      totalOrders++;
      if (createdTime >= oneDayAgo) lastDayOrders++;
      if (createdTime >= oneWeekAgo) lastWeekOrders++;
      if (createdTime >= oneMonthAgo) lastMonthOrders++;
      
      const amt = Number(data.total_amount || 0);
      if (status === 'served') {
        totalRevenue += amt;
        if (createdTime >= oneDayAgo) lastDayRevenue += amt;
        if (createdTime >= oneWeekAgo) lastWeekRevenue += amt;
        if (createdTime >= oneMonthAgo) lastMonthRevenue += amt;
      }
      
      if (!phone) return;
      
      if (!customersMap[phone]) {
        customersMap[phone] = {
          name: data.customer_name || 'Unknown',
          phone: phone,
          email: data.customer_email || '',
          visits: 0,
          total_spend: 0,
          last_visit: data.created_at
        };
      }
      
      const c = customersMap[phone];
      c.visits += 1;
      if (status === 'served') {
        c.total_spend += amt;
      }
      
      if (!c.email && data.customer_email) {
        c.email = data.customer_email;
      }
      
      if (data.created_at && (!c.last_visit || new Date(data.created_at) > new Date(c.last_visit))) {
        c.last_visit = data.created_at;
        c.name = data.customer_name || c.name;
      }
    });

    const customersList = Object.values(customersMap).sort((a, b) => b.total_spend - a.total_spend);
    
    res.json({
      customers: customersList,
      stats: {
        totalRevenue,
        totalOrders,
        uniqueCustomersCount: customersList.length,
        lastDay: { revenue: lastDayRevenue, orders: lastDayOrders },
        lastWeek: { revenue: lastWeekRevenue, orders: lastWeekOrders },
        lastMonth: { revenue: lastMonthRevenue, orders: lastMonthOrders }
      }
    });
  } catch (err) {
    console.error('CRM Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Apply pre-built menu template
router.post('/:id/apply-template', restaurantAccess, async (req, res) => {
  try {
    if (!canEditRestaurant(req, res)) return;
    const { id } = req.params;
    const { template } = req.body;

    const chosenTemplate = TEMPLATES[template];
    if (!chosenTemplate) {
      return res.status(400).json({ error: 'Invalid or missing template name' });
    }

    // 1. Fetch and clear existing categories & items for this restaurant
    const catsSnap = await db.collection('categories').where('restaurant_id', '==', id).get();
    const itemsSnap = await db.collection('items').where('restaurant_id', '==', id).get();

    const batch = db.batch();
    
    // Delete items
    itemsSnap.docs.forEach(doc => {
      batch.delete(doc.ref);
    });

    // Delete categories
    catsSnap.docs.forEach(doc => {
      batch.delete(doc.ref);
    });

    // 2. Insert new categories and items from the chosen template
    if (Array.isArray(chosenTemplate.categories)) {
      for (let ci = 0; ci < chosenTemplate.categories.length; ci++) {
        const cat = chosenTemplate.categories[ci];
        const catId = uuidv4();
        
        batch.set(db.collection('categories').doc(catId), {
          restaurant_id: id,
          name: cat.name,
          description: cat.description || '',
          sort_order: ci,
          created_at: new Date().toISOString()
        });

        if (Array.isArray(cat.items)) {
          for (let ii = 0; ii < cat.items.length; ii++) {
            const item = cat.items[ii];
            const itemId = uuidv4();
            batch.set(db.collection('items').doc(itemId), {
              id: itemId,
              category_id: catId,
              restaurant_id: id,
              name: item.name,
              description: item.description || '',
              price: Number(item.price) || 0,
              badge: item.badge || '',
              image_url: item.image_url || '',
              sort_order: ii,
              active: 1,
              created_at: new Date().toISOString()
            });
          }
        }
      }
    }

    // 3. Update restaurant metadata based on template profile
    const restRef = db.collection('restaurants').doc(id);
    batch.update(restRef, {
      type: chosenTemplate.type || 'Dining',
      tagline: chosenTemplate.tagline || ''
    });

    await batch.commit();

    await logActivity({
      userId: req.user.id,
      restaurantId: id,
      action: 'template_applied',
      details: chosenTemplate.name,
      ipAddress: req.ip
    });

    res.json({ success: true, message: `Successfully imported the ${chosenTemplate.name} template!` });
  } catch (err) {
    console.error('Error applying menu template:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// MENU LINK IMPORT POC (Swiggy / Zomato)
// ==========================================
const {
  fetchMenuFromUrl,
  parseSwiggyData,
  parseZomatoData,
  applyMenuToRestaurant
} = require('../utils/menuLinkImporter');

// 1. Fetch & parse menu without applying (Preview)
router.post('/:id/import-menu-link/fetch', restaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    if (!canEditRestaurant(req, res)) return;

    const { url, rawContent, provider } = req.body;

    if (rawContent) {
      const p = provider || 'swiggy';
      const result = p === 'zomato' ? parseZomatoData(rawContent) : parseSwiggyData(rawContent);
      return res.json(result);
    }

    if (!url) {
      return res.status(400).json({ error: 'Please provide a valid Swiggy or Zomato restaurant link' });
    }

    const result = await fetchMenuFromUrl(url);
    res.json(result);
  } catch (err) {
    console.error('[Menu Link Import Fetch Error]:', err);
    res.status(500).json({ error: err.message });
  }
});

// 2. Commit parsed menu to restaurant database
router.post('/:id/import-menu-link/apply', restaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    if (!canEditRestaurant(req, res)) return;

    const { menu, clearExisting = false, priceMultiplier = 1.0 } = req.body;

    if (!menu || !Array.isArray(menu.categories) || menu.categories.length === 0) {
      return res.status(400).json({ error: 'Valid menu data with at least one category is required' });
    }

    const result = await applyMenuToRestaurant(id, menu, {
      clearExisting: clearExisting === true,
      priceMultiplier: Number(priceMultiplier) || 1.0,
      userId: req.user ? req.user.id : 'system'
    });

    res.json(result);
  } catch (err) {
    console.error('[Menu Link Import Apply Error]:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── INVENTORY & STOCK ──────────────────────────────────────────
router.get('/:id/inventory', restaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    const snap = await db.collection('inventory').where('restaurant_id', '==', id).get();
    const items = [];
    snap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
    items.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    res.json({ items });
  } catch (err) {
    console.error('Error fetching inventory:', err);
    res.status(500).json({ error: 'Failed to load inventory' });
  }
});

router.post('/:id/inventory', restaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, quantity, unit, reorder_level, cost_per_unit } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Item name is required' });
    }
    const item = {
      restaurant_id: id,
      name: String(name).trim(),
      quantity: Number(quantity) || 0,
      unit: String(unit || 'pcs').trim(),
      reorder_level: Number(reorder_level) ?? 5,
      cost_per_unit: Number(cost_per_unit) || 0,
      updated_at: new Date().toISOString()
    };
    const ref = await db.collection('inventory').add(item);
    res.status(201).json({ id: ref.id, ...item });
  } catch (err) {
    console.error('Error adding inventory item:', err);
    res.status(500).json({ error: 'Failed to add inventory item' });
  }
});

router.put('/:id/inventory/:itemId', restaurantAccess, async (req, res) => {
  try {
    const { itemId } = req.params;
    const { name, quantity, unit, reorder_level, cost_per_unit } = req.body || {};
    const updates = { updated_at: new Date().toISOString() };
    if (name !== undefined) updates.name = String(name).trim();
    if (quantity !== undefined) updates.quantity = Number(quantity);
    if (unit !== undefined) updates.unit = String(unit).trim();
    if (reorder_level !== undefined) updates.reorder_level = Number(reorder_level);
    if (cost_per_unit !== undefined) updates.cost_per_unit = Number(cost_per_unit);

    await db.collection('inventory').doc(itemId).update(updates);
    res.json({ success: true, id: itemId, ...updates });
  } catch (err) {
    console.error('Error updating inventory item:', err);
    res.status(500).json({ error: 'Failed to update inventory item' });
  }
});

router.delete('/:id/inventory/:itemId', restaurantAccess, async (req, res) => {
  try {
    await db.collection('inventory').doc(req.params.itemId).delete();
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting inventory item:', err);
    res.status(500).json({ error: 'Failed to delete inventory item' });
  }
});

// ── COUNTER POS ORDER ──────────────────────────────────────────
router.post('/:id/pos-order', restaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    const { order_type, table_number, customer_name, items, total_amount, payment_method, paid } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Order must contain at least one item' });
    }
    const type = String(order_type || 'dine_in').toLowerCase();
    const channel = type === 'delivery' ? 'delivery' : (type === 'takeaway' ? 'takeaway' : 'dine_in');
    const orderNum = String(Math.floor(100 + Math.random() * 900));
    const orderDoc = {
      restaurant_id: id,
      order_number: orderNum,
      channel,
      order_type: type,
      table_number: table_number ? String(table_number) : null,
      customer_name: customer_name ? String(customer_name).trim() : 'Walk-in Guest',
      items: items.map(it => ({
        name: String(it.name || 'Item'),
        qty: Number(it.qty || 1),
        price: Number(it.price || 0)
      })),
      total_amount: Number(total_amount) || items.reduce((s, it) => s + (Number(it.price || 0) * Number(it.qty || 1)), 0),
      payment_method: payment_method || 'cash',
      paid: paid !== false,
      status: 'pending',
      created_at: new Date().toISOString()
    };
    const ref = await db.collection('orders').add(orderDoc);
    res.status(201).json({ success: true, id: ref.id, order: { id: ref.id, ...orderDoc } });
  } catch (err) {
    console.error('Counter POS order error:', err);
    res.status(500).json({ error: 'Failed to place POS order' });
  }
});

module.exports = router;

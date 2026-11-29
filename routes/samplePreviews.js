const express = require('express');
const crypto = require('crypto');
const { db } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { fetchAndMergeMenuLinks } = require('../utils/menuLinkImporter');

const router = express.Router();

const SAMPLE_THEMES = new Set([
  'classic', 'dark', 'minimal', 'rustic', 'advanced', 'modern-dark', 'vintage-sage',
  'premium-card', 'luxury-cream', 'white-glass', 'sunset-blush', 'imperial-onyx',
  'arabian-nights', 'cafe-bistro', 'coastal-resort', 'grand-hotel', 'tokyo-izakaya', 'ember-crust',
  'french-patisserie', 'aurora-glass', 'gallery-grid', 'bento-mosaic', 'magazine-spread',
  'bistro-bookfold', 'elegant-noir-bookfold', 'warm-cream-bookfold', 'street-food-pop', 'classic-arched'
]);
const SAMPLE_VENUES = new Set(['cafe', 'restaurant', 'hotel', 'bar', 'casual']);

router.use(requireAuth('super_admin'));

// POST /
router.post('/', async (req, res) => {
  try {
    const clean = (value, max) => String(value || '').trim().slice(0, max);
    const restaurantName = clean(req.body.restaurantName, 120);
    const venue = clean(req.body.venue, 30) || 'restaurant';
    const theme = clean(req.body.theme, 60) || 'classic';
    const brandColor = clean(req.body.brandColor, 7) || '#a62900';
    const tagline = clean(req.body.tagline, 180);

    if (!restaurantName || !SAMPLE_VENUES.has(venue) || !SAMPLE_THEMES.has(theme) || !/^#[0-9a-fA-F]{6}$/.test(brandColor)) {
      return res.status(400).json({ error: 'Invalid sample details.' });
    }

    let categories = [];
    const cleanZomato = clean(req.body.zomatoUrl, 500);
    const cleanSwiggy = clean(req.body.swiggyUrl, 500);
    const directMenuData = req.body.menuData;

    if (cleanZomato || cleanSwiggy) {
      try {
        const importRes = await fetchAndMergeMenuLinks({
          zomatoUrl: cleanZomato || undefined,
          swiggyUrl: cleanSwiggy || undefined
        });
        if (importRes && importRes.success && importRes.menuData && Array.isArray(importRes.menuData.categories)) {
          categories = importRes.menuData.categories;
        }
      } catch (linkErr) {
        console.warn('Sample preview menu link fetch failed:', linkErr.message);
      }
    } else if (directMenuData && Array.isArray(directMenuData.categories)) {
      categories = directMenuData.categories;
    }

    const token = crypto.randomBytes(18).toString('base64url');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const docData = {
      restaurant_name: restaurantName,
      venue,
      theme,
      brand_color: brandColor,
      tagline,
      active: true,
      created_by: req.session?.userId || req.user?.id || 'admin',
      created_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      ...(categories && categories.length > 0 ? { categories } : {})
    };

    await db.collection('sample_previews').doc(token).set(docData);

    const host = req.get('host') || 'localhost:3001';
    const protocol = req.protocol || 'http';
    const url = `${protocol}://${host}/sample/${token}`;

    res.status(201).json({ success: true, token, url, expires_at: expiresAt.toISOString() });
  } catch (err) {
    console.error('Create sample preview error:', err);
    res.status(500).json({ error: 'Failed to create sample preview.' });
  }
});

// GET /
router.get('/', async (req, res) => {
  try {
    const snapshot = await db.collection('sample_previews').get();
    const host = req.get('host') || 'localhost:3001';
    const protocol = req.protocol || 'http';
    const samples = snapshot.docs
      .map(doc => ({ token: doc.id, ...doc.data(), url: `${protocol}://${host}/sample/${doc.id}` }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, 100);
    res.json({ samples });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve sample previews.' });
  }
});

// PATCH /:token
router.patch('/:token', async (req, res) => {
  try {
    const token = String(req.params.token || '');
    if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return res.status(400).json({ error: 'Invalid sample token.' });
    const ref = db.collection('sample_previews').doc(token);
    const snapshot = await ref.get();
    if (!snapshot.exists) return res.status(404).json({ error: 'Sample not found.' });

    const clean = (value, max) => String(value || '').trim().slice(0, max);
    const updates = {};
    if (req.body.restaurantName !== undefined) {
      const value = clean(req.body.restaurantName, 120);
      if (!value) return res.status(400).json({ error: 'Restaurant name is required.' });
      updates.restaurant_name = value;
    }
    if (req.body.venue !== undefined) {
      const value = clean(req.body.venue, 30);
      if (!SAMPLE_VENUES.has(value)) return res.status(400).json({ error: 'Invalid venue.' });
      updates.venue = value;
    }
    if (req.body.theme !== undefined) {
      const value = clean(req.body.theme, 60);
      if (!SAMPLE_THEMES.has(value)) return res.status(400).json({ error: 'Invalid theme.' });
      updates.theme = value;
    }
    if (req.body.brandColor !== undefined) {
      const value = clean(req.body.brandColor, 7);
      if (!/^#[0-9a-fA-F]{6}$/.test(value)) return res.status(400).json({ error: 'Invalid brand colour.' });
      updates.brand_color = value;
    }
    if (req.body.tagline !== undefined) updates.tagline = clean(req.body.tagline, 180);
    if (req.body.active !== undefined) updates.active = req.body.active === true;
    if (req.body.expiresAt !== undefined) {
      const expiresAt = new Date(req.body.expiresAt);
      const maxExpiry = Date.now() + 90 * 24 * 60 * 60 * 1000;
      if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now() || expiresAt.getTime() > maxExpiry) {
        return res.status(400).json({ error: 'Expiry must be within the next 90 days.' });
      }
      updates.expires_at = expiresAt.toISOString();
    }
    updates.updated_at = new Date().toISOString();
    await ref.update(updates);
    res.json({ success: true, sample: { token, ...snapshot.data(), ...updates } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update sample preview.' });
  }
});

router.SAMPLE_THEMES = SAMPLE_THEMES;
router.SAMPLE_VENUES = SAMPLE_VENUES;

module.exports = router;

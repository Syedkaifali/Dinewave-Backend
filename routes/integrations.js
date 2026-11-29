const express = require('express');
const crypto = require('crypto');
const { db, admin } = require('../config/db');

const router = express.Router();

const VALID_CHANNELS = new Set([
  'swiggy',
  'zomato',
  'ondc',
  'magicpin',
  'website',
  'delivery'
]);

function verifyWebhookSignature(req) {
  const secret = process.env.INTEGRATION_WEBHOOK_SECRET;
  if (!secret) return true; // If not configured, allow in dev/mock mode
  const sig = req.headers['x-tapmenu-signature'] || req.headers['x-dinewaves-signature'];
  if (!sig) return false;
  const rawBody = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {});
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(String(sig)), Buffer.from(expected));
  } catch {
    return false;
  }
}

async function resolveRestaurantBySlugOrId(slugOrId) {
  if (!slugOrId) return null;
  const byId = await db.collection('restaurants').doc(String(slugOrId)).get();
  if (byId.exists) return { id: byId.id, ...byId.data() };

  const bySlug = await db.collection('restaurants').where('slug', '==', String(slugOrId)).limit(1).get();
  if (!bySlug.empty) {
    const doc = bySlug.docs[0];
    return { id: doc.id, ...doc.data() };
  }
  return null;
}

// ── GET /api/integrations/feed/:restaurantId ─────────────────────────────────
router.get('/feed/:restaurantId', async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const snap = await db.collection('orders')
      .where('restaurant_id', '==', restaurantId)
      .get();

    const stats = {};
    for (const ch of VALID_CHANNELS) {
      stats[ch] = { count: 0, revenue: 0 };
    }
    stats.dine_in = { count: 0, revenue: 0 };
    stats.takeaway = { count: 0, revenue: 0 };

    const feed = [];
    snap.forEach(doc => {
      const d = doc.data();
      const createdAt = d.created_at?.toDate ? d.created_at.toDate().toISOString() : (d.created_at || new Date().toISOString());
      const ch = String(d.channel || d.order_type || 'website').toLowerCase();
      const amount = Number(d.total_amount || 0);

      if (createdAt >= sevenDaysAgo) {
        if (!stats[ch]) stats[ch] = { count: 0, revenue: 0 };
        stats[ch].count += 1;
        if (d.status !== 'cancelled') {
          stats[ch].revenue += amount;
        }
      }

      feed.push({
        id: doc.id,
        order_number: d.order_number || doc.id.slice(-4).toUpperCase(),
        channel: ch,
        external_id: d.external_id || null,
        customer_name: d.customer_name || 'Guest',
        table_number: d.table_number || null,
        order_type: d.order_type || ch,
        items: Array.isArray(d.items) ? d.items : [],
        total_amount: amount,
        status: d.status || 'pending',
        paid: !!d.paid,
        created_at: createdAt
      });
    });

    feed.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const totalRevenue7d = Object.values(stats).reduce((sum, s) => sum + s.revenue, 0);

    res.json({
      stats,
      totalRevenue7d,
      feed: feed.slice(0, 50)
    });
  } catch (err) {
    console.error('Error fetching integrations feed:', err);
    res.status(500).json({ error: 'Failed to load order channels feed' });
  }
});

// ── POST /api/integrations/simulate ──────────────────────────────────────────
router.post('/simulate', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const { restaurantId, channel } = req.body || {};
    const ch = String(channel || 'swiggy').toLowerCase();
    if (!VALID_CHANNELS.has(ch)) {
      return res.status(400).json({ error: 'Invalid channel' });
    }
    const rest = await resolveRestaurantBySlugOrId(restaurantId);
    if (!rest) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    const sampleItems = [
      { name: 'Margherita Pizza', qty: 1, price: 349 },
      { name: 'Truffle Fries', qty: 1, price: 199 }
    ];
    const totalAmount = sampleItems.reduce((s, it) => s + it.price * it.qty, 0);
    const orderNum = String(Math.floor(100 + Math.random() * 900));
    const now = new Date().toISOString();

    const orderDoc = {
      restaurant_id: rest.id,
      order_number: orderNum,
      channel: ch,
      external_id: `${ch.toUpperCase().slice(0, 2)}-${Math.floor(10000 + Math.random() * 90000)}`,
      customer_name: 'Simulated Guest',
      order_type: ch,
      items: sampleItems,
      total_amount: totalAmount,
      status: 'pending',
      paid: true,
      created_at: now
    };

    const ref = await db.collection('orders').add(orderDoc);
    res.json({ success: true, id: ref.id, order: { id: ref.id, ...orderDoc } });
  } catch (err) {
    console.error('Simulate order error:', err);
    res.status(500).json({ error: 'Failed to simulate order' });
  }
});

// ── POST /api/integrations/:channel ──────────────────────────────────────────
router.post('/:channel', async (req, res) => {
  try {
    const channel = String(req.params.channel || '').toLowerCase();
    if (!VALID_CHANNELS.has(channel)) {
      return res.status(400).json({ error: `Unsupported channel: ${channel}` });
    }

    if (!verifyWebhookSignature(req)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const { restaurant, externalId, customerName, paid, items, totalAmount } = req.body || {};
    const rest = await resolveRestaurantBySlugOrId(restaurant);
    if (!rest) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    const parsedItems = Array.isArray(items) ? items.map(it => ({
      name: String(it.name || 'Item'),
      qty: Number(it.qty || it.quantity || 1),
      price: Number(it.price || 0)
    })) : [];

    const computedTotal = totalAmount !== undefined
      ? Number(totalAmount)
      : parsedItems.reduce((s, it) => s + (it.price * it.qty), 0);

    const orderNum = String(Math.floor(100 + Math.random() * 900));
    const now = new Date().toISOString();

    const orderDoc = {
      restaurant_id: rest.id,
      order_number: orderNum,
      channel,
      external_id: externalId ? String(externalId) : null,
      customer_name: customerName ? String(customerName) : 'Guest',
      order_type: channel,
      items: parsedItems,
      total_amount: computedTotal,
      status: 'pending',
      paid: !!paid,
      created_at: now
    };

    const ref = await db.collection('orders').add(orderDoc);
    res.status(201).json({ success: true, orderId: ref.id, orderNumber: orderNum });
  } catch (err) {
    console.error('Integration webhook error:', err);
    res.status(500).json({ error: 'Failed to ingest order' });
  }
});

module.exports = router;

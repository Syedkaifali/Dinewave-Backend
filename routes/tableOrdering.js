const express = require('express');
const { v4: uuidv4 } = require('uuid');
const nodemailer = require('nodemailer');
const { db, logActivity } = require('../config/db');
const { requireAuth, requireRestaurantAccess, getCachedUser } = require('../middleware/auth');
const { isSubscriptionActive } = require('../utils/subscriptionGate');

const router = express.Router();

/**
 * Ensures the logged-in user may access the restaurant identified by :restaurantId.
 * Super admins may access any restaurant; owners/staff only their own.
 */
async function requireRestaurantStaff(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const user = await getCachedUser(req);
    if (!user) return res.status(401).json({ error: 'User not found' });

    const restaurantId = req.params.restaurantId;
    if (user.role === 'super_admin' || String(user.restaurant_id) === String(restaurantId)) {
      req.user = user;
      return next();
    }
    return res.status(403).json({ error: 'You do not have access to this restaurant' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

/**
 * Ensures the logged-in user may act on the order identified by :orderId,
 * by resolving the order's restaurant_id and checking access.
 */
async function requireOrderAccess(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const user = await getCachedUser(req);
    if (!user) return res.status(401).json({ error: 'User not found' });

    const orderDoc = await db.collection('orders').doc(req.params.orderId).get();
    if (!orderDoc.exists) return res.status(404).json({ error: 'Order not found' });

    const orderData = orderDoc.data();
    if (user.role === 'super_admin' || String(user.restaurant_id) === String(orderData.restaurant_id)) {
      req.user = user;
      req.orderDoc = orderDoc;
      req.orderData = orderData;
      return next();
    }
    return res.status(403).json({ error: 'You do not have access to this order' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.hostinger.com',
  port: parseInt(process.env.EMAIL_PORT, 10) || 465,
  secure: process.env.EMAIL_SECURE !== 'false',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

function cleanText(value, max = 255) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function isRestaurantOpen(hoursStr, referenceTime = new Date(), timeZone = 'Asia/Kolkata') {
  if (!hoursStr) return true;
  const cleanHours = hoursStr.trim().toLowerCase().replace(/[–—]/g, '-').replace(/\s+to\s+/g, '-');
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

// ── GET /api/orders/status/:orderId ────────────────────────────────
// Public status tracking for customers — MUST be registered before /orders/:restaurantId
// This endpoint is UNAUTHENTICATED, so it must only expose the minimal fields a
// customer needs to track their order. Never return PII (phone/email) or internal
// gateway identifiers here to avoid an IDOR PII leak on guessed order ids.
router.get('/orders/status/:orderId', async (req, res) => {
  try {
    const { orderId } = req.params;
    const orderDoc = await db.collection('orders').doc(orderId).get();
    if (!orderDoc.exists) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const data = orderDoc.data();
    const publicOrder = {
      id: orderDoc.id,
      status: data.status,
      payment_status: data.payment_status,
      table_number: data.table_number,
      total_amount: data.total_amount,
      created_at: data.created_at,
      // Item names + quantities are needed to render the tracking screen, but strip notes.
      items: Array.isArray(data.items)
        ? data.items.map(it => ({ name: it.name, quantity: it.quantity, price: it.price }))
        : []
    };
    res.json({ success: true, order: publicOrder });
  } catch (err) {
    console.error('Order status error:', err);
    res.status(500).json({ error: 'Unable to fetch order status.' });
  }
});

// ── GET /api/orders/:restaurantId/history ──────────────────────────
// Fetch completed/served orders for Order History tab and Analytics
router.get('/orders/:restaurantId/history', requireRestaurantStaff, async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const days = parseInt(req.query.days) || 30; // Default to last 30 days
    
    // History includes served and cancelled orders
    const ordersSnap = await db.collection('orders')
      .where('restaurant_id', '==', restaurantId)
      .where('status', 'in', ['served', 'cancelled'])
      .get();

    // In-memory sorting and date filtering to avoid composite index requirements
    const cutoffDate = new Date();
    if (days !== -1) {
      cutoffDate.setDate(cutoffDate.getDate() - days);
    }
    const cutoffIso = cutoffDate.toISOString();

    const orders = ordersSnap.docs.map(doc => ({
      ...doc.data(),
      id: doc.id
    }))
    .filter(o => days === -1 || (o.created_at && o.created_at >= cutoffIso))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

    // Limit to max 1000 to prevent payload blowout, but plenty for analytics
    res.json(orders.slice(0, 1000));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/orders/:restaurantId ──────────────────────────────────
// Fetch all active/incomplete orders for KDS
router.get('/orders/:restaurantId', requireRestaurantStaff, async (req, res) => {
  try {
    const { restaurantId } = req.params;
    
    // Kitchen staff wants to see pending, preparing, and ready orders
    const ordersSnap = await db.collection('orders')
      .where('restaurant_id', '==', restaurantId)
      .where('status', 'in', ['pending', 'preparing', 'ready'])
      .get();

    const orders = ordersSnap.docs.map(doc => ({
      ...doc.data(),
      id: doc.id
    })).sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));

    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function sendOrderStatusEmail(orderData, newStatus) {
  if (!orderData.customer_email) return;
  
  try {
    const statusMsg = {
      'preparing': 'is now being prepared in the kitchen 👨‍🍳',
      'ready': 'is ready! 🚀',
      'served': 'has been served! Enjoy your meal 🍽️'
    }[newStatus];
    
    if (!statusMsg) return;
    
    await transporter.sendMail({
      from: '"DineWaves Notifications" <connect@dinewaves.com>',
      to: orderData.customer_email,
      subject: `Your Order at Table ${orderData.table_number} Update!`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #eef2f6; border-radius: 12px; background-color: #ffffff;">
          <h2 style="color: #0f172a; margin-top: 0;">Order Update</h2>
          <p style="color: #334155; line-height: 1.6; font-size: 16px;">
            Hi ${orderData.customer_name || 'Guest'},<br><br>
            Your order at <strong>Table ${orderData.table_number}</strong> ${statusMsg}.
          </p>
          <p style="color: #64748b; font-size: 14px; margin-top: 30px;">
            Thank you for dining with us!
          </p>
        </div>
      `
    });
    console.log(`Order status email sent to ${orderData.customer_email}`);
  } catch (err) {
    console.error('Order status email error:', err.message);
  }
}

// ── PATCH /api/orders/:orderId/status ──────────────────────────────
// Update order status (preparing / ready / served)
router.patch('/orders/:orderId/status', requireOrderAccess, async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body;

    const validStatuses = new Set(['pending', 'preparing', 'ready', 'served', 'cancelled']);
    if (!validStatuses.has(status)) {
      return res.status(400).json({ error: 'Invalid order status' });
    }

    // Order already loaded & access-checked by requireOrderAccess middleware
    const orderRef = db.collection('orders').doc(orderId);
    const orderData = req.orderData;
    
    // Only send if the status actually changed
    if (orderData.status !== status) {
      await orderRef.update({ status });
      await logActivity({
        userId: req.session?.userId || null,
        restaurantId: orderData.restaurant_id,
        action: 'order_status_updated',
        details: `Order ${orderId} changed to ${status}`,
        ipAddress: req.ip
      });
      
      // Fire-and-forget email notification
      sendOrderStatusEmail(orderData, status).catch(console.error);
    }

    res.json({ success: true, status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/orders ───────────────────────────────────────────────
// Customer places an order at their table
router.post('/orders', async (req, res) => {
  try {
    const { restaurantId, customerName, customerPhone, customerEmail, tableNumber, items } = req.body;

    const name = cleanText(customerName, 80);
    const phone = cleanText(customerPhone, 24).replace(/[^0-9]/g, '');
    const email = customerEmail ? cleanText(customerEmail, 150).toLowerCase() : null;
    const tableNum = Number(tableNumber);

    if (!restaurantId || !name || !phone || !tableNum || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (!/^\d{6,15}$/.test(phone)) {
      return res.status(400).json({ error: 'Please enter a valid phone number.' });
    }

    // 2. Fetch restaurant details
    const restDoc = await db.collection('restaurants').doc(restaurantId).get();
    if (!restDoc.exists || !restDoc.data().active) {
      return res.status(404).json({ error: 'Restaurant not found or inactive' });
    }
    const restaurant = restDoc.data();

    // Verify Restaurant is currently open
    if (restaurant.hours && !isRestaurantOpen(restaurant.hours, new Date(), restaurant.timezone || 'Asia/Kolkata')) {
      return res.status(400).json({ error: `This restaurant is currently closed. Operating hours are: ${restaurant.hours}.` });
    }

    // 3. Verify Table Ordering is enabled
    if (!restaurant.is_table_ordering_enabled) {
      return res.status(403).json({ error: 'Table ordering is currently disabled for this restaurant.' });
    }

    // 4. Validate Table Range Limit
    const tableLimit = Number(restaurant.table_count) || 10;
    if (tableNum < 1 || tableNum > tableLimit) {
      return res.status(400).json({ error: `Invalid table number. Please choose a table between 1 and ${tableLimit}.` });
    }

    // 5. Fetch Owner Plan & Active Subscription status
    const ownerDoc = await db.collection('users').doc(restaurant.owner_id).get();
    if (!ownerDoc.exists) {
      return res.status(403).json({ error: 'Restaurant owner account not found.' });
    }
    const owner = ownerDoc.data();

    // Subscription gate validation
    const active = isSubscriptionActive(owner);
    if (!active) {
      return res.status(403).json({ error: 'Active DineWaves subscription required to place orders.', code: 'SUBSCRIPTION_INACTIVE' });
    }

    // Plan tier constraints removed as requested by user - Table ordering is free and unlimited

    // 6. Secure Price Calculation from authentic database values (prevents client-side price modification)
    let totalAmount = 0;
    const validatedItems = [];

    for (const orderItem of items) {
      if (!orderItem.itemId || !Number.isInteger(orderItem.quantity) || orderItem.quantity <= 0) {
        return res.status(400).json({ error: 'Invalid items in cart' });
      }

      const itemDoc = await db.collection('items').doc(orderItem.itemId).get();
      if (!itemDoc.exists || itemDoc.data().restaurant_id !== restaurantId) {
        return res.status(400).json({ error: `Menu item ${orderItem.itemId} not found` });
      }

      const itemData = itemDoc.data();
      if (itemData.is_available === false) {
        return res.status(409).json({ error: `${itemData.name || 'This item'} is sold out. Please refresh your menu.` });
      }
      const securePrice = Number(itemData.price) || 0;
      const itemCost = securePrice * orderItem.quantity;
      totalAmount += itemCost;

      validatedItems.push({
        item_id: orderItem.itemId,
        name: itemData.name,
        price: securePrice,
        quantity: orderItem.quantity,
        notes: cleanText(orderItem.notes, 200)
      });
    }

    // 7. Write order document
    const orderId = uuidv4();
    const newOrder = {
      restaurant_id: restaurantId,
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      table_number: tableNum,
      items: validatedItems,
      total_amount: totalAmount,
      status: 'pending',
      payment_status: 'unpaid',
      created_at: new Date().toISOString()
    };

    await db.collection('orders').doc(orderId).set(newOrder);

    res.json({
      success: true,
      order: {
        id: orderId,
        ...newOrder
      },
      payment_enabled: restaurant.payment_enabled || false
    });
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Unable to place order. Please try again.' });
  }
});

// ── PATCH /api/restaurants/:id/table-ordering-settings ─────────────
// Save/configure table-ordering, table counts, and online payment details
router.patch('/restaurants/:id/table-ordering-settings', requireRestaurantAccess, async (req, res) => {
  try {
    const { id } = req.params;
    const { is_table_ordering_enabled, is_table_qr_enabled, table_count, payment_enabled, gateway, razorpay_account_id, razorpay_vpa } = req.body;

    if (!req.user || req.user.role === 'staff') {
      return res.status(403).json({ error: 'Staff users do not have permissions to modify core restaurant settings' });
    }

    const restDoc = await db.collection('restaurants').doc(id).get();
    if (!restDoc.exists) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }
    const restaurant = restDoc.data();

    // Fetch owner details
    const ownerDoc = await db.collection('users').doc(restaurant.owner_id).get();
    if (!ownerDoc.exists) {
      return res.status(403).json({ error: 'Owner account not found.' });
    }
    const owner = ownerDoc.data();

    // Verify owner's active subscription status
    const active = isSubscriptionActive(owner);
    if (!active) {
      return res.status(403).json({ error: 'Active DineWaves subscription required to enable table ordering features.', code: 'SUBSCRIPTION_INACTIVE' });
    }

    // Parse and enforce limits based on active plan (REMOVED - Free for all)
    const parsedCount = Number(table_count);
    let finalCount = Number.isInteger(parsedCount) && parsedCount > 0 ? parsedCount : (restaurant.table_count || 10);
    let finalPaymentEnabled = payment_enabled === true;

    const updateData = {};
    if (is_table_ordering_enabled !== undefined) {
      updateData.is_table_ordering_enabled = is_table_ordering_enabled === true;
    }
    if (is_table_qr_enabled !== undefined) {
      updateData.is_table_qr_enabled = is_table_qr_enabled === true;
    }
    updateData.table_count = finalCount;
    updateData.payment_enabled = finalPaymentEnabled;

    if (gateway !== undefined) {
      updateData.gateway = cleanText(gateway, 30) || 'razorpay';
    }
    if (razorpay_account_id !== undefined) {
      updateData.razorpay_account_id = cleanText(razorpay_account_id, 100);
    }
    if (razorpay_vpa !== undefined) {
      updateData.razorpay_vpa = cleanText(razorpay_vpa, 100);
    }

    await db.collection('restaurants').doc(id).update(updateData);
    await logActivity({
      userId: req.user.id,
      restaurantId: id,
      action: 'table_ordering_settings_updated',
      details: `Table ordering toggled to ${updateData.is_table_ordering_enabled}, tables: ${finalCount}`,
      ipAddress: req.ip
    });

    res.json({ success: true, settings: updateData });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



module.exports = router;

const express = require('express');
const router = express.Router();
const Razorpay = require('razorpay');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
const { db, admin } = require('../db');
const { v4: uuidv4 } = require('uuid');
const { requireAuth } = require('../middleware/auth');
const { getPlan, periodMonths } = require('../utils/pricing');

/** Constant-time comparison of two hex signature strings to avoid timing attacks. */
function safeSignatureEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Next API request re-evaluates Firestore subscription (used after successful payment). */
function invalidateSubscriptionGateSession(req) {
  if (!req.session) return Promise.resolve();
  req.session.subscriptionChecked = false;
  req.session.subscriptionBlocked = false;
  return new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });
}

// Initialize Razorpay
const rzp = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'secret_placeholder'
});

// Nodemailer Transporter (Dynamic SMTP with Hostinger fallback)
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.hostinger.com',
  port: parseInt(process.env.EMAIL_PORT, 10) || 465,
  secure: process.env.EMAIL_SECURE !== 'false',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

/**
 * Utility: Generate Slug
 */
function generateSlug(name) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .substring(0, 40);
  const suffix = Date.now().toString(36).slice(-4);
  return `${base}-${suffix}`;
}

function calculateSubscriptionEnd(planId, billingPeriod = 'annual', currentEndDateStr) {
  let endDate = new Date();
  if (currentEndDateStr) {
    const existingEnd = new Date(currentEndDateStr);
    if (existingEnd > endDate) {
      endDate = existingEnd;
    }
  }
  endDate.setMonth(endDate.getMonth() + periodMonths(billingPeriod));
  return endDate;
}

async function activateSubscription({ userId, planId, billingPeriod = 'annual', paymentId, subscriptionId, amountPaise, currency = 'INR' }) {
  const userRef = db.collection('users').doc(userId);
  const userDoc = await userRef.get();
  if (!userDoc.exists) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const user = userDoc.data();

  // Idempotency guard — if already activated with this payment, skip
  if (user.razorpay_payment_id === paymentId) {
    return { userId, restaurantId: user.restaurant_id, subscription_status: 'active' };
  }

  const updates = {
    subscription_status: 'active',
    razorpay_payment_id: paymentId,
    razorpay_subscription_id: subscriptionId || user.razorpay_subscription_id || null
  };

  const now = new Date();
  const currentEndDateStr = user.subscription_end_date;
  
  if (currentEndDateStr && new Date(currentEndDateStr) > now) {
    // They have active time remaining. Queue this new payment!
    const queuedPlans = user.queued_plans || [];
    let latestEndDateStr = currentEndDateStr;
    if (queuedPlans.length > 0) {
      latestEndDateStr = queuedPlans[queuedPlans.length - 1].end_date;
    }
    
    const newEndDate = calculateSubscriptionEnd(planId, billingPeriod, latestEndDateStr).toISOString();
    queuedPlans.push({
      plan: planId,
      billing_period: billingPeriod,
      start_date: latestEndDateStr,
      end_date: newEndDate,
      payment_id: paymentId,
      purchased_at: now.toISOString()
    });
    
    updates.queued_plans = queuedPlans;
  } else {
    // Current plan expired or doesn't exist - immediately apply new plan
    updates.subscription_end_date = calculateSubscriptionEnd(planId, billingPeriod, null).toISOString();
    updates.plan = planId;
    updates.billing_period = billingPeriod;
    updates.queued_plans = []; // Reset queue
  }

  let restaurantId = user.restaurant_id;
  if (!restaurantId) {
    const slug = generateSlug(user.name);
    const restaurantRef = db.collection('restaurants').doc();
    await restaurantRef.set({
      slug,
      name: `${user.name}'s Restaurant`,
      owner_id: userId,
      currency: user.preferred_currency || 'INR',
      active: 1,
      brand_color: '#a62900',
      theme: 'modern',
      created_at: new Date().toISOString()
    });
    restaurantId = restaurantRef.id;
    updates.restaurant_id = restaurantId;
  } else {
    await db.collection('restaurants').doc(restaurantId).update({
      active: 1,
      owner_id: user.owner_id || userId
    });
  }

  await userRef.update(updates);
  // Send confirmation email without blocking the response
  sendConfirmationEmail({ ...user, id: userId }, planId, amountPaise, currency).catch(e =>
    console.error('Confirmation email error (non-fatal):', e.message)
  );

  return { userId, restaurantId, subscription_status: 'active' };
}

/**
 * Utility: Get or Create Razorpay Plan
 */
async function getOrCreatePlan(planId, amountPaise, currency, billingPeriod) {
  const planName = `DineWaves ${planId.toUpperCase()} ${billingPeriod.toUpperCase()} (${currency})`;
  const planDescription = `${planName} - ${billingPeriod} subscription`;
  
  // Define period and interval based on billingPeriod
  const periodMap = { monthly: 'monthly', quarterly: 'monthly', halfyearly: 'monthly', annual: 'yearly' };
  const intervalMap = { monthly: 1, quarterly: 3, halfyearly: 6, annual: 1 };
  
  const period = periodMap[billingPeriod] || 'monthly';
  const interval = intervalMap[billingPeriod] || 1;

  try {
    // Note: In production, you'd store these plan IDs in Firestore to avoid duplicate plan creation.
    // For now, we create them as needed.
    return await rzp.plans.create({
      period,
      interval,
      item: {
        name: planName,
        amount: amountPaise,
        currency: currency,
        description: planDescription
      }
    });
  } catch (err) {
    console.error('Razorpay Plan Creation failed:', err);
    throw err;
  }
}

/**
 * Utility: Generate Invoice PDF
 */
async function generateInvoicePDF(user, planId, amount, currency, invoiceNo) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const buffers = [];
    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    const sym = { INR: 'Rs. ', USD: '$', AED: 'AED ', GBP: '£', EUR: '€', SGD: 'S$' }[currency] || '$';

    // Header
    doc.fontSize(20).text('INVOICE', { align: 'right' });
    doc.fontSize(10).text(`Invoice No: ${invoiceNo}`, { align: 'right' });
    doc.text(`Date: ${new Date().toLocaleDateString()}`, { align: 'right' });
    doc.moveDown();

    // Company Info
    doc.fontSize(14).fillColor('#a62900').text('DineWaves Service', { align: 'left' });
    doc.fontSize(10).fillColor('black').text('Professional Digital Menu Solutions');
    doc.text('connect@dinewaves.com');
    doc.text('www.dinewaves.com');
    doc.moveDown();

    // Bill To
    doc.fontSize(12).text('Bill To:', { underline: true });
    doc.fontSize(10).text(user.name || 'Valued Customer');
    doc.text(user.email || '');
    if (user.phone) doc.text(user.phone);
    doc.moveDown(2);

    // Table Header
    doc.rect(50, doc.y, 500, 20).fill('#f9f9f9').stroke('#eeeeee');
    doc.fillColor('black').text('Description', 60, doc.y + 5);
    doc.text('Quantity', 350, doc.y, { width: 50, align: 'center' });
    doc.text('Amount', 450, doc.y, { width: 100, align: 'right' });
    doc.moveDown();

    // Table Content
    doc.moveDown();
    const planName = planId.charAt(0).toUpperCase() + planId.slice(1);
    doc.text(`${planName} Plan Subscription`, 60, doc.y);
    doc.text('1', 350, doc.y, { width: 50, align: 'center' });
    doc.text(`${sym}${amount}`, 450, doc.y, { width: 100, align: 'right' });
    doc.moveDown(2);

    // Total
    doc.moveTo(350, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown(0.5);
    doc.fontSize(12).font('Helvetica-Bold').text('Total Paid', 350, doc.y);
    doc.text(`${sym}${amount}`, 450, doc.y, { width: 100, align: 'right' });

    // Footer
    doc.fontSize(10).font('Helvetica').fillColor('gray')
      .text('Thank you for choosing DineWaves!', 50, 700, { align: 'center', width: 500 });

    doc.end();
  });
}

/**
 * Utility: Send Confirmation Email
 */
async function sendConfirmationEmail(user, planId, amountPaise, currency = 'INR') {
  const amount = (amountPaise / 100).toFixed(2);
  const sym = { INR: '₹', USD: '$', AED: 'AED ', GBP: '£', EUR: '€', SGD: 'S$' }[currency] || '$';
  const invoiceNo = 'DW-' + Date.now().toString(36).toUpperCase();
  
  try {
    const pdfBuffer = await generateInvoicePDF(user, planId, amount, currency, invoiceNo);

    await transporter.sendMail({
      from: '"DineWaves Support" <connect@dinewaves.com>',
      to: user.email,
      bcc: 'connect@dinewaves.com',
      subject: `Your DineWaves subscription is active 🎉 [Ref: #${invoiceNo}]`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px; background-color: #ffffff;">
          <div style="text-align: center; margin-bottom: 30px;">
            <h1 style="color: #a62900; margin-bottom: 5px;">DineWaves</h1>
            <p style="color: #666; margin-top: 0;">Elevating Hospitality through Design</p>
          </div>
          
          <h2 style="color: #333;">Welcome to the family, ${user.name}!</h2>
          <p style="font-size: 16px; line-height: 1.6; color: #444;">
            Your <strong>${planId.toUpperCase()}</strong> plan is now active. We've attached your formal invoice to this email for your records.
          </p>
          
          <div style="background-color: #f9f9f9; padding: 20px; border-radius: 8px; margin: 25px 0;">
            <p style="margin: 0 0 10px 0;"><strong>Subscription Details:</strong></p>
            <table style="width: 100%; font-size: 14px;">
              <tr><td style="color: #666; padding: 4px 0;">Invoice Number:</td><td style="text-align: right; font-weight: bold;">${invoiceNo}</td></tr>
              <tr><td style="color: #666; padding: 4px 0;">Plan:</td><td style="text-align: right; font-weight: bold;">${planId.charAt(0).toUpperCase() + planId.slice(1)}</td></tr>
              <tr><td style="color: #666; padding: 4px 0;">Amount Paid:</td><td style="text-align: right; font-weight: bold; color: #a62900; font-size: 18px;">${sym}${amount}</td></tr>
            </table>
          </div>
          
          <div style="margin: 35px 0; text-align: center;">
            <a href="https://www.dinewaves.com/portal" style="background: #a62900; color: #ffffff; padding: 16px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block; box-shadow: 0 4px 10px rgba(166,41,0,0.2);">
              Open My Dashboard →
            </a>
          </div>
          
          <hr style="border: 0; border-top: 1px solid #eee; margin: 30px 0;">
          <p style="color: #888; font-size: 12px; text-align: center; line-height: 1.5;">
            You can download your PDF invoice attached to this email.<br>
            Need help getting started? Just reply to this email.<br>
            © 2026 DineWaves Service.
          </p>
        </div>
      `,
      attachments: [
        {
          filename: `Invoice_${invoiceNo}.pdf`,
          content: pdfBuffer
        }
      ]
    });
    console.log(`Confirmation email with invoice sent to ${user.email}`);
  } catch (err) {
    console.error('Email with invoice failed:', err);
  }
}

/**
 * POST /api/payments/create-order
 * Initiates a new Razorpay order
 */
router.post('/create-order', async (req, res) => {
  try {
    const { planId, userId, currency = 'INR', billingPeriod = 'annual', autopay = false } = req.body;
    if (!planId || !userId) return res.status(400).json({ error: 'Missing planId or userId' });
    if (!req.session || req.session.userId !== userId) {
      return res.status(401).json({ error: 'Please sign in before starting payment' });
    }

    // 1. Fetch user to check country
    const userDoc = await db.collection('users').doc(userId).get();
    if (!userDoc.exists) return res.status(404).json({ error: 'User not found' });
    const userData = userDoc.data();
    if (!userData.active) return res.status(403).json({ error: 'Account is inactive' });

    // 2. Fetch plan config
    const plan = await getPlan(planId, currency, billingPeriod);
    if (!plan) return res.status(400).json({ error: 'Invalid plan selected' });

    // 3. Convert to subunits (e.g. cents, paise)
    // Free trials have been removed; all orders are full plan subscriptions.
    const isTrial = false;

    const amountSubunits = plan.amount * 100;
    // `getPlan()` may have fallen back to a different currency than requested;
    // always bill in the currency it actually priced.
    const chargeCurrency = plan.currency;

    // 4. Handle Autopay (Razorpay Subscription)
    if (autopay && chargeCurrency === 'INR') {
      try {
        const rzpPlan = await getOrCreatePlan(planId, amountSubunits, chargeCurrency, billingPeriod);

        const subPayload = {
          plan_id: rzpPlan.id,
          total_count: billingPeriod === 'annual' ? 5 : 12, // Number of billing cycles
          quantity: 1,
          customer_notify: 1,
          notes: { userId, planId, billingPeriod }
        };
        if (isTrial) {
          // Keep the delay in sync with the configured trial length instead of
          // hardcoding 14 — TRIAL_LENGTH_DAYS is env-tunable, so a shortened
          // trial would still have billed on day 15.
          const { TRIAL_LENGTH_DAYS, TRIAL_ACTIVATION_AMOUNT_PAISE } = require('../utils/trialConfig');
          subPayload.start_at = Math.floor(Date.now() / 1000) + (TRIAL_LENGTH_DAYS * 24 * 60 * 60);
          subPayload.addons = [{
            item: {
              name: 'Trial Activation',
              amount: TRIAL_ACTIVATION_AMOUNT_PAISE,
              currency: 'INR'
            }
          }];
        }
        const subscription = await rzp.subscriptions.create(subPayload); // Replaced inline object

        // Store pending subscription record
        await db.collection('pending_orders').doc(subscription.id).set({
          userId,
          planId,
          billingPeriod,
          autopay: true,
          isTrial,
          subscriptionId: subscription.id,
          amount: isTrial ? 100 : amountSubunits,
          currency: plan.currency,
          status: 'created',
          createdAt: admin.firestore.Timestamp.now()
        });

        return res.json({
          subscriptionId: subscription.id,
          amount: amountSubunits,
          currency: plan.currency,
          keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder'
        });
      } catch (subErr) {
        console.error('Razorpay Subscription creation failed, falling back to standard order:', subErr);
        // We fall through to standard order creation as a safety measure
      }
    }

    // 5. Standard Razorpay order (One-time)
    const shortUserId = userId.substring(0, 8);
    const receiptStr = `rcpt_${shortUserId}_${Date.now()}`.substring(0, 40);
    
    const order = await rzp.orders.create({
      amount: isTrial ? 100 : amountSubunits,
      currency: plan.currency,
      receipt: receiptStr,
      notes: {
        userId,
        planId,
        billingPeriod,
        autopay: String(autopay)
      }
    });

    // 6. Store pending order
    await db.collection('pending_orders').doc(order.id).set({
      userId,
      planId,
      billingPeriod,
      autopay,
      isTrial,
      amount: isTrial ? 100 : amountSubunits,
      currency: plan.currency,
      status: 'created',
      createdAt: admin.firestore.Timestamp.now()
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: plan.currency,
      keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder'
    });
  } catch (err) {
    console.error('Create Order Error:', err);
    // Return a generic message — never expose raw Razorpay error details to the client
    res.status(500).json({
      error: 'Unable to create payment order. Please try again or contact support.',
      code: 'ORDER_CREATION_FAILED'
    });
  }
});

/**
 * POST /api/payments/verify
 * Verifies Razorpay Checkout response and unlocks the account immediately.
 */
router.post('/verify', async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_subscription_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!(razorpay_order_id || razorpay_subscription_id) || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing payment verification fields' });
    }

    const secret = process.env.RAZORPAY_KEY_SECRET || 'secret_placeholder';
    let expectedSig = '';

    if (razorpay_order_id) {
      expectedSig = crypto
        .createHmac('sha256', secret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');
    } else {
      expectedSig = crypto
        .createHmac('sha256', secret)
        .update(`${razorpay_payment_id}|${razorpay_subscription_id}`)
        .digest('hex');
    }

    if (!safeSignatureEqual(expectedSig, razorpay_signature)) {
      return res.status(400).json({ error: 'Invalid payment signature' });
    }

    const docId = razorpay_order_id || razorpay_subscription_id;
    const orderRef = db.collection('pending_orders').doc(docId);
    const orderDoc = await orderRef.get();
    if (!orderDoc.exists) return res.status(404).json({ error: 'Payment record not found' });

    const order = orderDoc.data();
    if (!req.session || req.session.userId !== order.userId) {
      return res.status(401).json({ error: 'Payment does not belong to this session' });
    }

    if (order.status === 'paid') {
      return res.json({ success: true, subscription_status: 'active' });
    }

    // Claim the order BEFORE doing any activation work.
    //
    // BUG FIX (double-activation): the status was only written AFTER
    // activateSubscription()/startTrial() completed. Two concurrent verify
    // calls (double-click, or the client retrying while the webhook fires)
    // both saw `status === 'created'` and both activated — pushing a
    // duplicate entry into `queued_plans` and granting double the paid term
    // for a single payment. Marking 'processing' first makes the second
    // caller a no-op.
    if (order.status === 'processing') {
      return res.json({ success: true, subscription_status: 'active' });
    }
    await orderRef.update({ status: 'processing' });

    let result;
    try {
      if (order.isTrial) {
        const { startTrial } = require('../utils/trialService');
        result = await startTrial({
          userId: order.userId,
          autopay: order.autopay === true,
          plan: order.planId,
          period: order.billingPeriod || 'annual',
          currency: order.currency,
          ip: req.ip,
          paymentId: razorpay_payment_id,
          subscriptionId: razorpay_subscription_id || null
        });
      } else {
        result = await activateSubscription({
          userId: order.userId,
          planId: order.planId,
          billingPeriod: order.billingPeriod || 'annual',
          paymentId: razorpay_payment_id,
          subscriptionId: razorpay_subscription_id || null,
          amountPaise: order.amount,
          currency: order.currency,
          autopay: order.autopay === true
        });
      }
    } catch (activationErr) {
      // Release the claim so the user (or the webhook) can retry, otherwise a
      // transient Firestore blip would strand a real payment in 'processing'
      // forever with the customer charged and no access.
      await orderRef.update({ status: 'created' }).catch(() => {});
      throw activationErr;
    }

    await invalidateSubscriptionGateSession(req);

    await orderRef.update({
      status: 'paid',
      razorpay_payment_id,
      paidAt: admin.firestore.Timestamp.now()
    });

    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Payment Verify Error:', err);
    const status = err.status || 500;
    // Only surface client-safe (4xx) messages; mask internal 5xx details.
    const message = status < 500 && err.message ? err.message : 'Unable to verify payment. Please contact support.';
    res.status(status).json({ error: message });
  }
});

/**
 * POST /api/payments/create
 * Creates a Razorpay checkout order for table ordering with direct-to-owner split.
 */
router.post('/create', async (req, res) => {
  try {
    const { orderId, restaurantId } = req.body;
    if (!orderId || !restaurantId) {
      return res.status(400).json({ error: 'Missing orderId or restaurantId' });
    }

    const orderRef = db.collection('orders').doc(orderId);
    const orderDoc = await orderRef.get();
    if (!orderDoc.exists || orderDoc.data().restaurant_id !== restaurantId) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const order = orderDoc.data();

    if (order.payment_status === 'paid') {
      return res.status(400).json({ error: 'Order has already been paid.' });
    }

    const restDoc = await db.collection('restaurants').doc(restaurantId).get();
    if (!restDoc.exists) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }
    const restaurant = restDoc.data();

    if (!restaurant.payment_enabled) {
      return res.status(403).json({ error: 'Online payments are currently disabled for this restaurant.' });
    }

    const ownerDoc = await db.collection('users').doc(restaurant.owner_id).get();
    if (!ownerDoc.exists) {
      return res.status(403).json({ error: 'Restaurant owner account not found.' });
    }
    const owner = ownerDoc.data();
    const plan = String(owner.plan || '').toLowerCase();

    if (plan === 'standard') {
      return res.status(403).json({ error: 'Online payments are disabled on the Standard Plan. Upgrade to Pro.' });
    }

    if (plan !== 'pro' && plan !== 'premium' && plan !== 'enterprise') {
      return res.status(403).json({ error: 'Online payments are disabled on this plan. Upgrade to Pro.' });
    }

    const orderAmountPaise = Math.floor(Number(order.total_amount) * 100);
    if (orderAmountPaise <= 0) {
      return res.status(400).json({ error: 'Invalid order amount' });
    }

    let rzpParams = {
      amount: orderAmountPaise,
      currency: 'INR',
      receipt: `order_rcpt_${orderId.substring(0, 8)}_${Date.now()}`.substring(0, 40),
      notes: {
        orderId,
        restaurantId
      }
    };

    if (restaurant.gateway === 'razorpay' && restaurant.razorpay_account_id) {
      const transferAmount = Math.floor(orderAmountPaise * 0.995); // 0.5% fee split
      rzpParams.transfers = [
        {
          account: restaurant.razorpay_account_id,
          amount: transferAmount,
          currency: 'INR',
          notes: {
            orderId
          }
        }
      ];
    }

    const rzpOrder = await rzp.orders.create(rzpParams);

    await orderRef.update({
      razorpay_order_id: rzpOrder.id
    });

    res.json({
      success: true,
      keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder',
      razorpayOrderId: rzpOrder.id,
      amount: orderAmountPaise,
      currency: 'INR'
    });
  } catch (err) {
    console.error('Create Table Order Payment Error:', err);
    res.status(500).json({ error: 'Unable to initiate payment checkout. Please try again or pay at the counter.' });
  }
});

/**
 * POST /api/payments/webhook
 * Handled direct by Razorpay on successful payment capture
 */
router.post('/webhook', async (req, res) => {
  try {
    // 1. Verify Signature — fail closed if the webhook secret is not configured
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error('RAZORPAY_WEBHOOK_SECRET is not configured; rejecting webhook');
      return res.status(500).send('Webhook secret not configured');
    }
    const signature = req.headers['x-razorpay-signature'];
    const expectedSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(req.body)
      .digest('hex');

    if (!safeSignatureEqual(String(signature || ''), expectedSig)) {
      console.warn('Invalid Webhook Signature');
      return res.status(400).send('Invalid signature');
    }

    const event = JSON.parse(req.body);
    if (event.event !== 'payment.captured') return res.status(200).send('Ignored');

    const payment = event.payload.payment.entity;
    const notes = payment.notes || {};

    // Check if this is a table order payment
    if (notes.orderId) {
      const orderId = notes.orderId;

      // Idempotency guard — Razorpay may deliver payment.captured more than once.
      // Key on the payment id so duplicate deliveries are no-ops.
      const tableProcessedRef = db.collection('processed_webhooks').doc(payment.id);
      const tableAlreadyDone = await tableProcessedRef.get();
      if (tableAlreadyDone.exists) return res.status(200).send('Already processed');

      // Mark table order as paid in orders collection
      const orderRef = db.collection('orders').doc(orderId);
      const orderDoc = await orderRef.get();
      if (orderDoc.exists) {
        await tableProcessedRef.set({ processedAt: admin.firestore.Timestamp.now(), paymentId: payment.id, orderId });
        await orderRef.update({
          payment_status: 'paid',
          status: 'preparing', // transition automatically to preparing
          razorpay_payment_id: payment.id,
          paid_at: new Date().toISOString()
        });
        console.log(`✓ Webhook: Table Order ${orderId} successfully marked as PAID`);
        return res.status(200).send('OK');
      } else {
        console.warn(`Webhook: Table Order ${orderId} not found in database`);
        return res.status(404).send('Order not found');
      }
    }

    // Default Subscription Fallback code:
    const orderId = payment.order_id;
    const orderRef = db.collection('pending_orders').doc(orderId);

    // 2. Idempotency check via processed_webhooks collection
    const processedRef = db.collection('processed_webhooks').doc(orderId);
    const alreadyDone = await processedRef.get();
    if (alreadyDone.exists) return res.status(200).send('Already processed');

    // 3. Mark as processed first (before activation to prevent race conditions)
    await processedRef.set({ processedAt: admin.firestore.Timestamp.now(), paymentId: payment.id });

    // 4. Subscription activation
    const orderDoc = await orderRef.get();
    const pendingOrder = orderDoc.exists ? orderDoc.data() : {};
    const userId = notes.userId || pendingOrder.userId;
    const planId = notes.planId || pendingOrder.planId;
    const billingPeriod = notes.billingPeriod || pendingOrder.billingPeriod || 'annual';
    const subId = payment.subscription_id || pendingOrder.subscriptionId || null;
    if (!userId || !planId) return res.status(400).send('Missing order metadata');

    await activateSubscription({
      userId,
      planId,
      billingPeriod,
      paymentId: payment.id,
      subscriptionId: subId,
      amountPaise: payment.amount,
      currency: payment.currency
    });

    await orderRef.set({
      status: 'paid',
      razorpay_payment_id: payment.id,
      paidAt: admin.firestore.Timestamp.now()
    }, { merge: true });

    // NOTE: Do NOT call invalidateSubscriptionGateSession here.
    // Webhooks are server-to-server — no user session exists in this context.

    res.status(200).send('OK');
  } catch (err) {
    console.error('Webhook Error:', err);
    res.status(500).send('Internal Error');
  }
});

// Test route to verify SMTP settings — restricted to super_admin to prevent abuse as an open email relay.
// The recipient is fixed to a configured admin address so this can never be used to send mail to
// arbitrary addresses, and we never echo the raw transporter `info` object back to the client.
router.get('/test-email', requireAuth('super_admin'), async (req, res) => {
  try {
    const toEmail = process.env.SMTP_TEST_RECIPIENT || process.env.EMAIL_USER || 'connect@dinewaves.com';
    const info = await transporter.sendMail({
      from: '"DineWaves Support" <connect@dinewaves.com>',
      to: toEmail,
      subject: 'DineWaves SMTP Verification Test 🚀',
      html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h3>DineWaves SMTP Connection Test Successful!</h3>
          <p>This email verifies that your SMTP settings and app password are working perfectly on the deployed Firebase Cloud Function.</p>
        </div>
      `
    });
    console.log('Test email sent successfully:', info.messageId);
    res.json({ success: true, messageId: info.messageId });
  } catch (err) {
    console.error('SMTP test route failed:', err);
    res.status(500).json({ error: 'SMTP test failed. Check server logs.' });
  }
});

module.exports = router;

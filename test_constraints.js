const { test } = require('node:test');
const assert = require('node:assert');
const express = require('express');

// Create a mock DB
const mockDb = {
  collection: (colName) => ({
    doc: (docId) => ({
      get: async () => {
        if (colName === 'restaurants') {
          if (docId === 'r-valid') return { exists: true, data: () => ({ active: true, is_table_ordering_enabled: true, table_count: 15, owner_id: 'u-pro' }) };
          if (docId === 'r-starter') return { exists: true, data: () => ({ active: true, is_table_ordering_enabled: true, table_count: 15, owner_id: 'u-starter' }) };
        }
        if (colName === 'users') {
          if (docId === 'u-pro') return { exists: true, data: () => ({ subscription_status: 'active', plan: 'pro' }) };
          if (docId === 'u-starter') return { exists: true, data: () => ({ subscription_status: 'active', plan: 'starter' }) };
        }
        if (colName === 'items') {
          if (docId === 'i-1') return { exists: true, data: () => ({ restaurant_id: 'r-valid', price: 100, name: 'Burger' }) };
        }
        return { exists: false };
      },
      set: async () => true
    })
  })
};

// Override require cache for db
const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function(request) {
  if (request === '../db') {
    return { db: mockDb, logActivity: async () => {} };
  }
  if (request === '../utils/subscriptionGate') {
    return { isSubscriptionActive: (owner) => owner && owner.subscription_status === 'active' };
  }
  if (request === '../middleware/auth') {
    return { requireAuth: (req, res, next) => next(), requireRestaurantAccess: (req, res, next) => next() };
  }
  return originalRequire.apply(this, arguments);
};

const tableOrderingRouter = require('./routes/tableOrdering');
const app = express();
app.use(express.json());
app.use('/api', tableOrderingRouter);

// A simple test runner using fetch against a local ephemeral port
app.listen(3005, async () => {
  try {
    console.log("Running Constraint Tests...");
    
    // Test 1: Invalid Phone Number
    let res = await fetch('http://localhost:3005/api/orders', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ restaurantId: 'r-valid', customerName: 'Test', customerPhone: '12345', tableNumber: 5, items: [{itemId: 'i-1', quantity: 1}] })
    });
    let data = await res.json();
    assert.strictEqual(data.error, 'Please enter a valid 10-digit Indian mobile number.');
    console.log("✓ Indian phone number validation passed");

    // Test 2: Valid order creates successfully
    res = await fetch('http://localhost:3005/api/orders', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ restaurantId: 'r-valid', customerName: 'Test', customerPhone: '9876543210', tableNumber: 5, items: [{itemId: 'i-1', quantity: 1}] })
    });
    data = await res.json();
    assert.strictEqual(data.success, true);
    console.log("✓ Valid order created successfully");

    // Test 3: Starter Plan table limit violation (tried 12, max 10)
    res = await fetch('http://localhost:3005/api/orders', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ restaurantId: 'r-starter', customerName: 'Test', customerPhone: '9876543210', tableNumber: 12, items: [{itemId: 'i-1', quantity: 1}] })
    });
    data = await res.json();
    assert.strictEqual(data.error, 'Starter Plan is limited to a maximum of 10 tables.');
    console.log("✓ Starter plan table limit successfully gated");

    console.log("\\nALL TESTS PASSED.");
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
});

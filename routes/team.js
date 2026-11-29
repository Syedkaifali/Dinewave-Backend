const express = require('express');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const { db, logActivity } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { paymentRequired } = require('../middleware/httpResponse');
const { isOwnerRole, isSubscriptionActive } = require('../utils/subscriptionGate');

const router = express.Router();

router.use(requireAuth());

// Middleware to ensure user is an owner
const isOwner = async (req, res, next) => {
  if (!req.user) {
    return res.status(403).json({ error: 'Access denied' });
  }
  const role = req.user.role;
  if (role === 'super_admin' || isOwnerRole(role)) {
    if (isOwnerRole(role) && !isSubscriptionActive(req.user)) {
      return paymentRequired(req, res, 'Payment required. Complete your subscription to unlock team management.');
    }
    return next();
  }
  return res.status(403).json({ error: 'Access denied' });
};

// GET /api/team - List team members for the restaurant
router.get('/', isOwner, async (req, res) => {
  try {
    const restId = req.user.restaurant_id;
    if (!restId && req.user.role !== 'super_admin') return res.json([]);

    const snap = await db.collection('users')
      .where('restaurant_id', '==', restId)
      .get();

    const team = snap.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        name: data.name,
        email: data.email,
        role: data.role,
        active: data.active,
        created_at: data.created_at
      };
    });

    res.json(team);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/team - Add a team member
router.post('/', isOwner, async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const restId = req.user.restaurant_id;

    if (!restId) return res.status(400).json({ error: 'No restaurant linked to this account' });
    if (!email || !password || !name) return res.status(400).json({ error: 'All fields required' });

    // Check if user exists
    const existing = await db.collection('users').where('email', '==', email.toLowerCase()).get();
    if (!existing.empty) return res.status(400).json({ error: 'Email already in use' });

    const userId = uuidv4();
    await db.collection('users').doc(userId).set({
      name,
      email: email.toLowerCase(),
      password_hash: await bcrypt.hash(password, 10),
      role: role || 'staff',
      restaurant_id: restId,
      active: 1,
      created_at: new Date().toISOString()
    });

    await logActivity({ userId: req.user.id, restaurantId: restId, action: 'team_member_added', details: email });
    res.json({ id: userId, success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/team/:id - Remove team member
router.delete('/:id', isOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const restId = req.user.restaurant_id;

    const doc = await db.collection('users').doc(id).get();
    if (!doc.exists) return res.status(404).json({ error: 'User not found' });
    if (doc.data().restaurant_id !== restId && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    await db.collection('users').doc(id).delete();
    await logActivity({ userId: req.user.id, restaurantId: restId, action: 'team_member_removed', details: id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

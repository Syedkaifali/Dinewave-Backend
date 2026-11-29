// In Firebase Cloud Functions (production), NEVER use the local mock database
// regardless of what .env says. This prevents dev settings from accidentally
// shadowing production Firestore data when deployed.
const isFirebaseFunctions = !!(
  process.env.FUNCTION_TARGET ||
  process.env.K_SERVICE ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  process.env.FIREBASE_CONFIG
);
const useMockDB = !isFirebaseFunctions && process.env.USE_LOCAL_MOCK_DB === 'true';

let admin;
if (useMockDB) {
  const { adminMock } = require('./firebase-mock.js');
  admin = adminMock;
} else {
  admin = require('firebase-admin');
}

const { v4: uuidv4 } = require('uuid');

if (!useMockDB && (admin.apps ? admin.apps.length === 0 : true)) {
  const projectId = process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT || 'dinewave-b0471';
  // Support both the legacy .appspot.com and the new 2024+ .firebasestorage.app buckets.
  // The env var DINEWAVES_STORAGE_BUCKET allows overriding this without code changes.
  const storageBucket = process.env.DINEWAVES_STORAGE_BUCKET || `${projectId}.firebasestorage.app`;

  // When running inside Firebase Functions (Cloud Run gen2), the runtime already provides
  // Application Default Credentials via the attached service account — no key file needed.
  // Only load the key file for local development.
  const isFirebaseFunctions = !!(process.env.FUNCTION_TARGET || process.env.K_SERVICE || process.env.GOOGLE_CLOUD_PROJECT);

  let credential;
  if (isFirebaseFunctions) {
    // In Firebase Functions: use the built-in runtime service account credentials.
    credential = admin.credential.applicationDefault();
    console.log('✓ Firebase credentials: using Application Default Credentials (Functions runtime)');
  } else {
    // Local development: try to load the service account key file.
    const path = require('path');
    const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || path.resolve(__dirname, '..', 'serviceAccountKey.json');
    try {
      const serviceAccount = require(serviceAccountPath);
      credential = admin.credential.cert(serviceAccount);
      console.log(`✓ Firebase credentials loaded from: ${serviceAccountPath}`);
    } catch (err) {
      console.error(`⚠️  Failed to load service account from ${serviceAccountPath}:`, err.message);
      console.log('Falling back to Application Default Credentials...');
      credential = admin.credential.applicationDefault();
    }
  }

  admin.initializeApp({
    credential,
    storageBucket
  });
  console.log(`✓ Firebase Storage initialized: gs://${storageBucket}`);
}

const db = admin.firestore();

async function initializeDatabase() {
  if (useMockDB) {
    const { loadMockDB } = require('./firebase-mock.js');
    await loadMockDB();
    console.log('✓ Mock Local Database ready');
    return true;
  }
  console.log('✓ Firestore ready');
  return true;
}

// ═══════════════════════════════════════════════════════════
//  SQL-to-Firestore Query Mapper — runQuery (SELECT)
// ═══════════════════════════════════════════════════════════
async function runQuery(query, params = []) {
  const q = query.toLowerCase().trim();

  // ── USERS ────────────────────────────────────────────────
  if (q.includes('from users') || q.includes('select u.*')) {
    let ref = db.collection('users');
    if (q.includes('where email = ?')) {
      const snap = await ref.where('email', '==', params[0]).get();
      return snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    }
    if (q.includes('where id = ?')) {
      const doc = await ref.doc(params[0]).get();
      return doc.exists ? [{ ...doc.data(), id: doc.id }] : [];
    }
    // users joined with restaurants for admin listing
    const snap = await ref.get();
    const users = snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    // attach restaurant_name for display
    const rests = await db.collection('restaurants').get();
    const restMap = {};
    rests.docs.forEach(d => { restMap[d.id] = d.data().name; });
    return users.map(u => ({ ...u, restaurant_name: u.restaurant_id ? restMap[u.restaurant_id] || null : null }));
  }

  // ── RESTAURANTS ──────────────────────────────────────────
  if (q.includes('from restaurants')) {
    let ref = db.collection('restaurants');
    if (q.includes('where slug = ?')) {
      const snap = await ref.where('slug', '==', params[0]).get();
      return snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    }
    if (q.includes('where id = ?')) {
      const doc = await ref.doc(params[0]).get();
      return doc.exists ? [{ ...doc.data(), id: doc.id }] : [];
    }
    // Full listing: accept that joins are expensive. 
    // Optimization: We don't need items/cats counts for EVERY listing if it's large.
    const snap = await ref.get();
    const restaurants = snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    
    // Fetch owner info surgically
    const ownerIds = [...new Set(restaurants.map(r => r.owner_id).filter(Boolean))];
    const userMap = {};
    if (ownerIds.length > 0) {
      for (let i = 0; i < ownerIds.length; i += 10) {
        const chunk = ownerIds.slice(i, i + 10);
        const usersSnap = await db.collection('users').where(admin.firestore.FieldPath.documentId(), 'in', chunk).get();
        usersSnap.docs.forEach(d => { userMap[d.id] = d.data(); });
      }
    }
    
    // For listing, we can omit cat_count/item_count if it's killing the server, 
    // or fetch them surgically if needed. For now, we set them to 0 or fetch if count is low.
    return restaurants.map(r => ({
      ...r,
      owner_name:  r.owner_id ? (userMap[r.owner_id]?.name  || null) : null,
      owner_email: r.owner_id ? (userMap[r.owner_id]?.email || null) : null,
      cat_count:   0, // Omitted for performance
      item_count:  0, // Omitted for performance
    }));
  }

  // ── CATEGORIES ───────────────────────────────────────────
  if (q.includes('from categories')) {
    let ref = db.collection('categories');
    if (q.includes('where restaurant_id = ?')) {
      const snap = await ref.where('restaurant_id', '==', params[0]).orderBy('sort_order').get();
      return snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    }
    if (q.includes('where id = ?') && q.includes('and restaurant_id = ?')) {
      const doc = await ref.doc(params[0]).get();
      if (!doc.exists || doc.data().restaurant_id !== params[1]) return [];
      return [{ ...doc.data(), id: doc.id }];
    }
    if (q.includes('where id = ?')) {
      const doc = await ref.doc(params[0]).get();
      return doc.exists ? [{ ...doc.data(), id: doc.id }] : [];
    }
    // MAX sort_order helper
    if (q.includes('coalesce(max(sort_order)')) {
      const snap = await ref.where('restaurant_id', '==', params[0]).get();
      const orders = snap.docs.map(d => d.data().sort_order || 0);
      const next = orders.length ? Math.max(...orders) + 1 : 0;
      return [{ next_order: next }];
    }
    const snap = await ref.get();
    return snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
  }

  // ── ITEMS ────────────────────────────────────────────────
  if (q.includes('from items')) {
    let ref = db.collection('items');
    if (q.includes('where id = ?') && q.includes('and restaurant_id = ?')) {
      const doc = await ref.doc(params[0]).get();
      if (!doc.exists || doc.data().restaurant_id !== params[1]) return [];
      return [{ ...doc.data(), id: doc.id }];
    }
    if (q.includes('where id = ?') && q.includes('and category_id = ?')) {
      const doc = await ref.doc(params[0]).get();
      if (!doc.exists || doc.data().category_id !== params[1]) return [];
      return [{ ...doc.data(), id: doc.id }];
    }
    if (q.includes('where id = ?')) {
      const doc = await ref.doc(params[0]).get();
      return doc.exists ? [{ ...doc.data(), id: doc.id }] : [];
    }
    if (q.includes('where category_id = ?')) {
      const snap = await ref.where('category_id', '==', params[0]).orderBy('sort_order').get();
      return snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    }
    if (q.includes('where restaurant_id = ?')) {
      const snap = await ref.where('restaurant_id', '==', params[0]).get();
      return snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    }
    const snap = await ref.get();
    return snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
  }

  // ── ACTIVITY LOG ─────────────────────────────────────────
  if (q.includes('from activity_log')) {
    const snap = await db.collection('activity_log').orderBy('created_at', 'desc').limit(100).get();
    // resolve user/restaurant names
    const usersSnap = await db.collection('users').get();
    const restsSnap = await db.collection('restaurants').get();
    const userMap = {}, restMap = {};
    usersSnap.docs.forEach(d => { userMap[d.id] = d.data(); });
    restsSnap.docs.forEach(d => { restMap[d.id] = d.data(); });
    return snap.docs.map(doc => {
      const d = doc.data();
      return {
        ...d,
        id: doc.id,
        created_at: d.created_at?.toMillis ? d.created_at.toMillis() / 1000 : d.created_at,
        user_name:  d.user_id  ? (userMap[d.user_id]?.name  || null) : null,
        email:      d.user_id  ? (userMap[d.user_id]?.email || null) : null,
        rest_name:  d.restaurant_id ? (restMap[d.restaurant_id]?.name || null) : null,
        ip:         d.ip_address || null
      };
    });
  }

  // ── COUNT ─────────────────────────────────────────────────
  if (q.includes('select count(*)')) {
    const tableMatch = q.match(/from (\w+)/);
    if (!tableMatch) return [{ count: 0 }];
    const table = tableMatch[1].trim();
    let ref = db.collection(table);
    // COUNT WHERE active = 1
    if (q.includes('where active')) {
      const snap = await ref.where('active', '==', 1).get();
      return [{ count: snap.size }];
    }
    // COUNT WHERE restaurant_id = ?
    if (q.includes('where restaurant_id = ?')) {
      const snap = await ref.where('restaurant_id', '==', params[0]).get();
      return [{ count: snap.size }];
    }
    const snap = await ref.count().get();
    return [{ count: snap.data().count }];
  }

  console.warn('Unhandled SQL query:', query);
  return [];
}

async function runQueryOne(query, params = []) {
  const results = await runQuery(query, params);
  return results[0] || null;
}

// ═══════════════════════════════════════════════════════════
//  SQL-to-Firestore Query Mapper — runUpdate (INSERT/UPDATE/DELETE)
// ═══════════════════════════════════════════════════════════
async function runUpdate(query, params = []) {
  const q = query.toLowerCase().trim();

  // ── INSERT INTO USERS ────────────────────────────────────
  if (q.includes('insert into users')) {
    const [id, name, email, password_hash, role, restaurant_id, active, created_at] = params;
    await db.collection('users').doc(id).set({
      name, email, password_hash, role,
      restaurant_id: restaurant_id || null,
      active: active ?? 1,
      created_at: created_at || new Date().toISOString()
    });
    return { id, changes: 1 };
  }

  // ── UPDATE USERS ─────────────────────────────────────────
  if (q.includes('update users set last_login')) {
    await db.collection('users').doc(params[1]).update({ last_login: params[0] });
    return { changes: 1 };
  }
  if (q.includes('update users set active')) {
    const snap = await db.collection('users').where('email', '==', params[1]).get();
    if (!snap.empty) await snap.docs[0].ref.update({ active: params[0] });
    return { changes: snap.size };
  }
  if (q.includes('update users set password_hash')) {
    await db.collection('users').doc(params[1]).update({ password_hash: params[0] });
    return { changes: 1 };
  }
  if (q.includes('update users')) {
    // generic: update by id (last param)
    const id = params[params.length - 1];
    const fields = {};
    if (params[0] !== undefined) fields.active = params[0];
    await db.collection('users').doc(id).update(fields);
    return { changes: 1 };
  }

  // ── INSERT INTO RESTAURANTS ──────────────────────────────
  if (q.includes('insert into restaurants')) {
    const [id, name, slug, owner_id, type, tagline, address, phone, active, created_at] = params;
    await db.collection('restaurants').doc(id).set({
      name, slug, owner_id, type, tagline, address, phone,
      active: active ?? 1, created_at: created_at || new Date().toISOString()
    });
    return { id, changes: 1 };
  }

  // ── UPDATE RESTAURANTS ───────────────────────────────────
  if (q.includes('update restaurants')) {
    if (q.includes('set active')) {
      // PATCH toggle: active is first param, id last
      await db.collection('restaurants').doc(params[params.length - 1]).update({ active: params[0] });
      return { changes: 1 };
    }
    // Full info update
    const [name, type, tagline, address, phone, hours, website, currency, brand_color, theme, id] = params;
    const updateData = { name, type, tagline, address, phone, hours, website };
    if (currency)    updateData.currency    = currency;
    if (brand_color) updateData.brand_color = brand_color;
    if (theme)       updateData.theme       = theme;
    await db.collection('restaurants').doc(id).update(updateData);
    return { changes: 1 };
  }

  // ── INSERT INTO CATEGORIES ───────────────────────────────
  if (q.includes('insert into categories')) {
    const [id, restaurant_id, name, description, sort_order, created_at] = params;
    await db.collection('categories').doc(id).set({
      restaurant_id, name,
      description: description || '',
      sort_order: sort_order || 0,
      created_at: created_at || new Date().toISOString()
    });
    return { id, changes: 1 };
  }

  // ── UPDATE CATEGORIES ────────────────────────────────────
  if (q.includes('update categories')) {
    if (q.includes('set sort_order')) {
      await db.collection('categories').doc(params[1]).update({ sort_order: params[0] });
      return { changes: 1 };
    }
    // update name/desc: [name, desc, catId, restaurantId]
    const [name, description, catId] = params;
    await db.collection('categories').doc(catId).update({ name, description: description || '' });
    return { changes: 1 };
  }

  // ── INSERT INTO ITEMS ────────────────────────────────────
  if (q.includes('insert into items')) {
    const [id, category_id, restaurant_id, name, description, price, badge, sort_order, created_at] = params;
    const itemId = id || uuidv4();
    await db.collection('items').doc(itemId).set({
      category_id, restaurant_id, name,
      description: description || '',
      price: Number(price) || 0,
      badge: badge || '',
      sort_order: sort_order ?? 0,
      created_at: created_at || new Date().toISOString()
    });
    return { id: itemId, changes: 1 };
  }

  // ── UPDATE ITEMS ─────────────────────────────────────────
  if (q.includes('update items')) {
    // [category_id, name, description, price, badge, itemId, restaurantId]
    const [category_id, name, description, price, badge, itemId] = params;
    await db.collection('items').doc(itemId).update({
      category_id, name,
      description: description || '',
      price: Number(price) || 0,
      badge: badge || ''
    });
    return { changes: 1 };
  }

  // ── DELETE FROM ──────────────────────────────────────────
  if (q.includes('delete from')) {
    const table = q.split('from ')[1].split(/[\s;]/)[0].trim();
    // parse WHERE field = ? [AND field2 = ?]
    const wherePart = q.split('where ')[1] || '';
    const conditions = wherePart.split(/\s+and\s+/i);
    let firestoreRef = db.collection(table);
    let snap;
    if (conditions.length === 1) {
      const field = conditions[0].split(/\s*=/)[0].trim();
      snap = await firestoreRef.where(field, '==', params[0]).get();
    } else {
      const field1 = conditions[0].split(/\s*=/)[0].trim();
      const field2 = conditions[1].split(/\s*=/)[0].trim();
      snap = await firestoreRef.where(field1, '==', params[0]).where(field2, '==', params[1]).get();
    }
    const batch = db.batch();
    snap.docs.forEach(doc => batch.delete(doc.ref));
    if (snap.docs.length > 0) await batch.commit();
    return { changes: snap.size };
  }

  console.warn('Unhandled SQL update:', query);
  return { id: null, changes: 0 };
}

// ═══════════════════════════════════════════════════════════
//  Admin Stats helper
// ═══════════════════════════════════════════════════════════
async function getAdminStats() {
  const [restsSnap, usersSnap, itemsSnap, actSnap] = await Promise.all([
    db.collection('restaurants').get(),
    db.collection('users').get(),
    db.collection('items').get(),
    db.collection('activity_log').orderBy('created_at', 'desc').limit(20).get()
  ]);

  const activeRests = restsSnap.docs.filter(d => d.data().active).length;
  const userMap = {}, restMap = {};
  usersSnap.docs.forEach(d => { userMap[d.id] = d.data(); });
  restsSnap.docs.forEach(d => { restMap[d.id] = d.data(); });

  const recentActivity = actSnap.docs.map(doc => {
    const d = doc.data();
    return {
      ...d,
      id: doc.id,
      created_at: d.created_at?.toMillis ? d.created_at.toMillis() / 1000 : d.created_at,
      user_name:  d.user_id ? (userMap[d.user_id]?.name || null) : null,
      rest_name:  d.restaurant_id ? (restMap[d.restaurant_id]?.name || null) : null,
    };
  });

  return {
    totalRestaurants: restsSnap.size,
    activeRestaurants: activeRests,
    totalUsers: usersSnap.size,
    totalItems: itemsSnap.size,
    recentActivity
  };
}

async function logActivity({ userId = null, restaurantId = null, action, details = '', ipAddress = null }) {
  try {
    await db.collection('activity_log').add({
      user_id: userId,
      restaurant_id: restaurantId,
      action,
      details,
      ip_address: ipAddress,
      created_at: admin.firestore.Timestamp.now()
    });
  } catch (err) {
    console.error('Activity log error:', err.message);
  }
}

async function uniqueSlug(name) {
  const base = name.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '') || `restaurant-${Date.now()}`;
  let slug = base, index = 2;
  while (await db.collection('restaurants').where('slug', '==', slug).get().then(s => !s.empty)) {
    slug = `${base}-${index++}`;
  }
  return slug;
}

module.exports = {
  initializeDatabase,
  getDB: () => db,
  runQuery,
  runQueryOne,
  runUpdate,
  logActivity,
  getAdminStats,
  uniqueSlug,
  admin,
  db
};

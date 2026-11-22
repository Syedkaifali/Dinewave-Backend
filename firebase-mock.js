const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcrypt');

const MOCK_FILE_PATH = path.join(__dirname, 'local_db.json');
let mockData = null;

// Ensure database is loaded
function getOrLoadDB() {
  if (mockData) return mockData;

  if (fs.existsSync(MOCK_FILE_PATH)) {
    try {
      const raw = fs.readFileSync(MOCK_FILE_PATH, 'utf8');
      mockData = inflateTimestamps(JSON.parse(raw));
      console.log(`✓ [MOCK DB] Loaded local mock database from: ${MOCK_FILE_PATH}`);
    } catch (err) {
      console.error(`⚠️  [MOCK DB] Failed to parse local_db.json: ${err.message}. Starting fresh.`);
      mockData = {
        users: {},
        restaurants: {},
        categories: {},
        items: {},
        activity_log: {},
        orders: {},
        pending_orders: {},
        processed_webhooks: {},
        payments: {},
        mock_emails: {}
      };
      saveMockDB();
    }
  } else {
    // If local_db.json doesn't exist, we will seed it inside loadMockDB (which is async)
    mockData = {
      users: {},
      restaurants: {},
      categories: {},
      items: {},
      activity_log: {},
      orders: {},
      pending_orders: {},
      processed_webhooks: {},
      payments: {},
      mock_emails: {}
    };
  }
  return mockData;
}

function saveMockDB() {
  if (!mockData) return;
  fs.writeFileSync(MOCK_FILE_PATH, JSON.stringify(mockData, null, 2), 'utf8');
}

class MockTimestamp {
  constructor(seconds, nanoseconds) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }
  toMillis() {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1000000);
  }
  toDate() {
    return new Date(this.toMillis());
  }
  toISOString() {
    return this.toDate().toISOString();
  }
  toJSON() {
    return {
      _type: 'timestamp',
      seconds: this.seconds,
      nanoseconds: this.nanoseconds
    };
  }
  static now() {
    const ms = Date.now();
    return new MockTimestamp(Math.floor(ms / 1000), (ms % 1000) * 1000000);
  }
  static fromDate(date) {
    const ms = date.getTime();
    return new MockTimestamp(Math.floor(ms / 1000), (ms % 1000) * 1000000);
  }
}

function inflateTimestamps(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map(inflateTimestamps);
  }
  if (obj._type === 'timestamp') {
    return new MockTimestamp(obj.seconds, obj.nanoseconds);
  }
  const result = {};
  for (const [key, val] of Object.entries(obj)) {
    result[key] = inflateTimestamps(val);
  }
  return result;
}

// ═══════════════════════════════════════════════════════════
//  Firestore Query, Collection, and Document Mocks
// ═══════════════════════════════════════════════════════════

class MockQuery {
  constructor(collectionName, docs, queryState = { filters: [], orderByField: null, orderDirection: 'asc', limitCount: null }) {
    this.collectionName = collectionName;
    this.docs = docs;
    this.queryState = queryState;
  }

  where(field, op, value) {
    const newFilters = [...this.queryState.filters, { field, op, value }];
    return new MockQuery(this.collectionName, this.docs, { ...this.queryState, filters: newFilters });
  }

  orderBy(field, direction = 'asc') {
    return new MockQuery(this.collectionName, this.docs, { ...this.queryState, orderByField: field, orderDirection: direction });
  }

  limit(count) {
    return new MockQuery(this.collectionName, this.docs, { ...this.queryState, limitCount: count });
  }

  count() {
    return {
      get: async () => {
        const snap = await this.get();
        return {
          data: () => ({ count: snap.size })
        };
      }
    };
  }

  async get() {
    let filtered = [...this.docs];
    for (const filter of this.queryState.filters) {
      const { field, op, value } = filter;
      const isDocId = (typeof field === 'object' && field._isDocId) || field === '__name__';

      filtered = filtered.filter(doc => {
        const docVal = isDocId ? doc.id : doc[field];

        if (op === '==') {
          return docVal === value;
        } else if (op === '!=') {
          return docVal !== value;
        } else if (op === 'in') {
          return Array.isArray(value) && value.includes(docVal);
        } else if (op === 'array-contains') {
          return Array.isArray(docVal) && docVal.includes(value);
        }
        return true;
      });
    }

    if (this.queryState.orderByField) {
      const f = this.queryState.orderByField;
      const dir = this.queryState.orderDirection === 'desc' ? -1 : 1;
      filtered.sort((a, b) => {
        let valA = a[f];
        let valB = b[f];
        if (valA === undefined || valA === null) return 1;
        if (valB === undefined || valB === null) return -1;
        if (valA < valB) return -1 * dir;
        if (valA > valB) return 1 * dir;
        return 0;
      });
    }

    if (this.queryState.limitCount !== null) {
      filtered = filtered.slice(0, this.queryState.limitCount);
    }

    const snapshots = filtered.map(doc => {
      const docCopy = JSON.parse(JSON.stringify(doc));
      return {
        id: doc.id,
        exists: true,
        data: () => inflateTimestamps(docCopy),
        ref: new MockDocument(this.collectionName, doc.id)
      };
    });

    return {
      docs: snapshots,
      size: snapshots.length,
      empty: snapshots.length === 0,
      forEach: (callback) => snapshots.forEach(callback)
    };
  }
}

class MockDocument {
  constructor(collectionName, id) {
    this.collectionName = collectionName;
    this.id = id;
  }

  async get() {
    const db = getOrLoadDB();
    if (!db[this.collectionName]) db[this.collectionName] = {};
    const rawData = db[this.collectionName][this.id];

    if (!rawData) {
      return {
        id: this.id,
        exists: false,
        data: () => null
      };
    }

    const docCopy = JSON.parse(JSON.stringify(rawData));
    return {
      id: this.id,
      exists: true,
      data: () => inflateTimestamps(docCopy),
      ref: this
    };
  }

  async set(data) {
    const db = getOrLoadDB();
    if (!db[this.collectionName]) db[this.collectionName] = {};
    const cleanData = JSON.parse(JSON.stringify(data));
    delete cleanData.id;
    db[this.collectionName][this.id] = cleanData;
    saveMockDB();
    return { changes: 1 };
  }

  async update(data) {
    const db = getOrLoadDB();
    if (!db[this.collectionName]) db[this.collectionName] = {};
    const existing = db[this.collectionName][this.id] || {};
    const cleanData = JSON.parse(JSON.stringify(data));
    db[this.collectionName][this.id] = { ...existing, ...cleanData };
    saveMockDB();
    return { changes: 1 };
  }

  async delete() {
    const db = getOrLoadDB();
    if (db[this.collectionName] && db[this.collectionName][this.id]) {
      delete db[this.collectionName][this.id];
      saveMockDB();
    }
    return { changes: 1 };
  }
}

class MockCollection extends MockQuery {
  constructor(collectionName) {
    const db = getOrLoadDB();
    if (!db[collectionName]) db[collectionName] = {};
    const docs = Object.entries(db[collectionName]).map(([id, data]) => ({ ...data, id }));
    super(collectionName, docs);
  }

  doc(id) {
    const docId = id || uuidv4();
    return new MockDocument(this.collectionName, docId);
  }

  async add(data) {
    const id = uuidv4();
    const doc = new MockDocument(this.collectionName, id);
    await doc.set(data);
    return {
      id,
      get: async () => doc.get()
    };
  }
}

class MockBatch {
  constructor() {
    this.ops = [];
  }
  set(docRef, data) {
    this.ops.push({ type: 'set', ref: docRef, data });
  }
  update(docRef, data) {
    this.ops.push({ type: 'update', ref: docRef, data });
  }
  delete(docRef) {
    this.ops.push({ type: 'delete', ref: docRef });
  }
  async commit() {
    const db = getOrLoadDB();
    for (const op of this.ops) {
      if (!db[op.ref.collectionName]) db[op.ref.collectionName] = {};
      const cleanData = op.data ? JSON.parse(JSON.stringify(op.data)) : null;

      if (op.type === 'set') {
        delete cleanData.id;
        db[op.ref.collectionName][op.ref.id] = cleanData;
      } else if (op.type === 'update') {
        const existing = db[op.ref.collectionName][op.ref.id] || {};
        db[op.ref.collectionName][op.ref.id] = { ...existing, ...cleanData };
      } else if (op.type === 'delete') {
        delete db[op.ref.collectionName][op.ref.id];
      }
    }
    saveMockDB();
    this.ops = [];
    return { commit: true };
  }
}

const mockFirestoreInstance = {
  collection: (name) => new MockCollection(name),
  batch: () => new MockBatch()
};

// ═══════════════════════════════════════════════════════════
//  Firebase Storage Mock
// ═══════════════════════════════════════════════════════════

const mockStorageInstance = {
  bucket: (bName) => {
    return {
      file: (fileName) => {
        return {
          name: fileName,
          save: async (buffer, options) => {
            const uploadsDir = path.join(__dirname, 'public', 'uploads');
            if (!fs.existsSync(uploadsDir)) {
              fs.mkdirSync(uploadsDir, { recursive: true });
            }
            fs.writeFileSync(path.join(uploadsDir, fileName), buffer);
            console.log(`✓ [MOCK STORAGE] Saved local file: public/uploads/${fileName}`);
          },
          makePublic: async () => {
            // No-op for local files
          }
        };
      }
    };
  }
};

// ═══════════════════════════════════════════════════════════
//  Firebase Seeding Logic (Standalone & Zero Setup)
// ═══════════════════════════════════════════════════════════

async function seedMockDB() {
  console.log('🌱 [MOCK DB] local_db.json not found or empty. Seeding initial development data...');
  mockData = {
    users: {},
    restaurants: {},
    categories: {},
    items: {},
    activity_log: {},
    orders: {},
    pending_orders: {},
    processed_webhooks: {},
    payments: {},
    mock_emails: {}
  };

  // Create super admin
  const adminId = uuidv4();
  const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
  mockData.users[adminId] = {
    name: 'Admin User',
    email: 'admin@dinewaves.com',
    password_hash: adminPasswordHash,
    role: 'super_admin',
    active: 1,
    created_at: new Date().toISOString()
  };

  // Create demo restaurant
  const restId = uuidv4();
  const ownerId = uuidv4();
  const ownerHash = await bcrypt.hash('Demo@123', 10);

  mockData.users[ownerId] = {
    name: 'Rahul Sharma',
    email: 'demo@restaurant.com',
    password_hash: ownerHash,
    role: 'owner',
    restaurant_id: restId,
    active: 1,
    subscription_status: 'active',
    plan: 'pro',
    subscription_end_date: '2030-12-31T23:59:59.000Z',
    created_at: new Date().toISOString()
  };

  mockData.restaurants[restId] = {
    name: 'The Golden Fork',
    slug: 'the-golden-fork',
    owner_id: ownerId,
    type: 'Fine Dining',
    tagline: 'Farm to table, crafted with love',
    address: 'Sector 17, Chandigarh',
    phone: '+91 98765 43210',
    hours: '11:00 AM - 10:00 PM',
    website: 'www.goldenfork.com',
    currency: '₹',
    brand_color: '#C8411A',
    theme: 'classic',
    active: 1,
    created_at: new Date().toISOString()
  };

  // Sample Categories & Items
  const menuData = [
    {
      name: 'Starters',
      desc: 'Begin your meal',
      items: [
        {
          name: 'Paneer Tikka',
          price: 220,
          badge: 'Popular',
          description: 'Cottage cheese marinated in spices, grilled in tandoor',
          image_url: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Chicken Seekh Kebab',
          price: 280,
          badge: "Chef's Special",
          description: 'Minced chicken mixed with aromatic herbs, skewered and grilled',
          image_url: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Veg Spring Rolls',
          price: 160,
          badge: 'Vegan 🌿',
          description: 'Crispy rolls stuffed with fresh vegetables and glass noodles',
          image_url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80'
        }
      ]
    },
    {
      name: 'Main Course',
      desc: 'Delicious main dishes',
      items: [
        {
          name: 'Butter Chicken',
          price: 380,
          badge: 'Signature',
          description: 'Tender chicken in a rich, creamy butter and tomato sauce',
          image_url: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Paneer Lababdar',
          price: 320,
          badge: 'Popular',
          description: 'Cottage cheese in a makhani-style onion tomato gravy',
          image_url: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Dal Makhani',
          price: 260,
          badge: 'Must Try',
          description: 'Slow-cooked black lentils in butter and cream overnight',
          image_url: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80'
        }
      ]
    }
  ];

  let catOrder = 0;
  for (const cat of menuData) {
    const catId = uuidv4();
    mockData.categories[catId] = {
      restaurant_id: restId,
      name: cat.name,
      description: cat.desc || '',
      sort_order: catOrder++,
      created_at: new Date().toISOString()
    };
    let itemOrder = 0;
    for (const item of cat.items) {
      const itemId = uuidv4();
      mockData.items[itemId] = {
        category_id: catId,
        restaurant_id: restId,
        name: item.name,
        description: item.description,
        price: Number(item.price) || 0,
        badge: item.badge || '',
        image_url: item.image_url || null,
        sort_order: itemOrder++,
        created_at: new Date().toISOString()
      };
    }
  }

  saveMockDB();
  console.log('✓ [MOCK DB] local_db.json successfully created and populated!');
}

async function loadMockDB() {
  const db = getOrLoadDB();
  if (Object.keys(db.users).length === 0) {
    await seedMockDB();
  }
}

// ═══════════════════════════════════════════════════════════
//  Firebase Admin Mock Export Definition
// ═══════════════════════════════════════════════════════════

const adminMock = {
  apps: { length: 1 },
  credential: {
    applicationDefault: () => ({}),
    cert: () => ({}),
  },
  initializeApp: () => ({}),
  firestore: Object.assign(() => mockFirestoreInstance, {
    FieldPath: {
      documentId: () => ({ _isDocId: true })
    },
    Timestamp: MockTimestamp
  }),
  storage: () => mockStorageInstance,
  app: () => ({
    options: {
      projectId: 'dinewaves-local-mock',
      storageBucket: 'dinewaves-local-mock.appspot.com'
    }
  })
};

module.exports = {
  adminMock,
  loadMockDB
};

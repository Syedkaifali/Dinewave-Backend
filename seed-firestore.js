const admin = require('firebase-admin');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcrypt');

if (admin.apps.length === 0) {
  const serviceAccount = require('./serviceAccountKey.json');
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function seed() {
  process.env.GCLOUD_PROJECT = 'dinewaves-b0471';
  console.log('Seeding Firestore...');

  // ── Clear existing data ──────────────────────────────────────
  const clearCollection = async (colName) => {
    const snap = await db.collection(colName).get();
    const batch = db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    if (snap.docs.length > 0) {
      await batch.commit();
      console.log(`Cleared collection: ${colName}`);
    }
  };
  await clearCollection('users');
  await clearCollection('restaurants');
  await clearCollection('categories');
  await clearCollection('items');

  // Create super admin
  const adminId = uuidv4();
  const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
  
  await db.collection('users').doc(adminId).set({
    name: 'Admin User',
    email: 'admin@dinewaves.com',
    password_hash: adminPasswordHash,
    role: 'super_admin',
    active: 1,
    created_at: new Date().toISOString()
  });
  console.log('✓ Admin created');

  // Create demo restaurant
  const restId = uuidv4();
  const ownerId = uuidv4();
  const ownerHash = await bcrypt.hash('Demo@123', 10);

  await db.collection('users').doc(ownerId).set({
    name: 'Rahul Sharma',
    email: 'demo@restaurant.com',
    password_hash: ownerHash,
    role: 'owner',
    restaurant_id: restId,
    active: 1,
    subscription_status: 'active',
    created_at: new Date().toISOString()
  });

  await db.collection('restaurants').doc(restId).set({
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
  });
  console.log('✓ Restaurant created');

  // Sample Categories & Items with High-Quality Unsplash Image URLs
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
          badge: 'Chef\'s Special',
          description: 'Minced chicken mixed with aromatic herbs, skewered and grilled',
          image_url: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Veg Spring Rolls',
          price: 160,
          badge: 'Vegan 🌿',
          description: 'Crispy rolls stuffed with fresh vegetables and glass noodles',
          image_url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Fish Amritsari',
          price: 320,
          badge: 'New ✨',
          description: 'Batter-fried fish marinated in Amritsari spices',
          image_url: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Mushroom Galawati',
          price: 190,
          badge: 'Vegan 🌿',
          description: 'Slow-cooked mushroom patties with 25 aromatic spices',
          image_url: 'https://images.unsplash.com/photo-1608897013039-887f21d8c804?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Prawn Koliwada',
          price: 380,
          badge: 'Signature',
          description: 'Crispy fried prawns in traditional Mumbai spices',
          image_url: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=600&q=80'
        }
      ]
    },
    {
      name: 'Soups & Salads',
      desc: 'Fresh and light',
      items: [
        {
          name: 'Tomato Shorba',
          price: 120,
          badge: '',
          description: 'Spiced Indian tomato soup, garnished with cream and coriander',
          image_url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Dal Shorba',
          price: 110,
          badge: 'Vegan 🌿',
          description: 'Lentil soup with cumin and hing tempering',
          image_url: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Corn Spinach Salad',
          price: 180,
          badge: 'Vegan 🌿',
          description: 'Fresh spinach, sweet corn, cherry tomatoes with lemon dressing',
          image_url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Chicken Caesar Salad',
          price: 240,
          badge: '',
          description: 'Grilled chicken, romaine lettuce, croutons and caesar dressing',
          image_url: 'https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=600&q=80'
        }
      ]
    },
    {
      name: 'Main Course',
      desc: 'Our signature dishes',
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
        },
        {
          name: 'Lamb Rogan Josh',
          price: 480,
          badge: 'Chef\'s Special',
          description: 'Slow-braised Kashmir-style lamb in aromatic gravy',
          image_url: 'https://images.unsplash.com/photo-1606787366850-de6330128bfc?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Fish Curry',
          price: 420,
          badge: 'Seasonal',
          description: 'Fresh fish in a tangy Goan coconut-based curry',
          image_url: 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Palak Paneer',
          price: 290,
          badge: 'Vegan 🌿',
          description: 'Cottage cheese in a smooth, spiced spinach gravy',
          image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Hyderabadi Dum Biryani',
          price: 420,
          badge: 'Must Try',
          description: 'Long-grain basmati layered with spiced chicken, slow-cooked on dum',
          image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Veg Biryani',
          price: 310,
          badge: 'Popular',
          description: 'Fragrant basmati rice with seasonal vegetables and whole spices',
          image_url: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=600&q=80'
        }
      ]
    },
    {
      name: 'Breads',
      desc: 'Tandoor fresh breads',
      items: [
        {
          name: 'Butter Naan',
          price: 55,
          badge: '',
          description: 'Soft leavened bread baked in tandoor with butter',
          image_url: 'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Garlic Naan',
          price: 65,
          badge: 'Popular',
          description: 'Naan topped with minced garlic and coriander',
          image_url: 'https://images.unsplash.com/photo-1608039829572-78524f79c4c7?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Laccha Paratha',
          price: 60,
          badge: '',
          description: 'Multi-layered whole wheat bread from the tandoor',
          image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Stuffed Kulcha',
          price: 80,
          badge: 'New ✨',
          description: 'Naan stuffed with spiced potato and paneer filling',
          image_url: 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Missi Roti',
          price: 50,
          badge: 'Vegan 🌿',
          description: 'Gram flour flatbread with onion, chilli and fenugreek',
          image_url: 'https://images.unsplash.com/photo-1613564834644-a1707b973b4d?auto=format&fit=crop&w=600&q=80'
        }
      ]
    },
    {
      name: 'Desserts',
      desc: 'Sweet finales',
      items: [
        {
          name: 'Gulab Jamun',
          price: 120,
          badge: 'Popular',
          description: 'Soft milk-solid dumplings in rose-flavoured sugar syrup (2 pcs)',
          image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Ras Malai',
          price: 140,
          badge: 'Signature',
          description: 'Soft paneer medallions in chilled saffron-flavoured milk',
          image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Gajar Ka Halwa',
          price: 130,
          badge: 'Seasonal',
          description: 'Slow-cooked carrot pudding with khoya and cardamom',
          image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Kulfi Falooda',
          price: 160,
          badge: 'Chef\'s Special',
          description: 'Indian ice cream with rose falooda, basil seeds and jelly',
          image_url: 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Chocolate Lava Cake',
          price: 220,
          badge: 'New ✨',
          description: 'Warm chocolate cake with molten centre, served with vanilla ice cream',
          image_url: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=600&q=80'
        }
      ]
    },
    {
      name: 'Beverages',
      desc: 'Refreshing sips',
      items: [
        {
          name: 'Mango Lassi',
          price: 120,
          badge: 'Popular',
          description: 'Thick, chilled yoghurt drink blended with Alphonso mango',
          image_url: 'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Rose Sharbat',
          price: 90,
          badge: 'Vegan 🌿',
          description: 'Chilled rose syrup drink with basil seeds',
          image_url: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Masala Chaas',
          price: 80,
          badge: 'Vegan 🌿',
          description: 'Spiced buttermilk with roasted cumin and coriander',
          image_url: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Fresh Lime Soda',
          price: 80,
          badge: '',
          description: 'Sweet or salted lime soda, your choice',
          image_url: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Masala Chai',
          price: 70,
          badge: 'Must Try',
          description: 'Indian spiced tea with ginger, cardamom and tulsi',
          image_url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80'
        },
        {
          name: 'Cold Coffee',
          price: 140,
          badge: '',
          description: 'Chilled coffee blended with milk and ice cream',
          image_url: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80'
        }
      ]
    }
  ];

  let catOrder = 0;
  for (const cat of menuData) {
    const catId = uuidv4();
    await db.collection('categories').doc(catId).set({
      restaurant_id: restId,
      name: cat.name,
      description: cat.desc,
      sort_order: catOrder++,
      created_at: new Date().toISOString()
    });

    let itemOrder = 0;
    for (const item of cat.items) {
      await db.collection('items').add({
        id: uuidv4(),
        category_id: catId,
        restaurant_id: restId,
        name: item.name,
        description: item.description,
        price: item.price,
        badge: item.badge,
        image_url: item.image_url || null,
        sort_order: itemOrder++,
        created_at: new Date().toISOString()
      });
    }
  }
  console.log('✓ Categories and items created with premium images');

  console.log('Seeding complete!');
  process.exit(0);
}

seed().catch(err => {
  console.error('Seeding failed:', err);
  process.exit(1);
});

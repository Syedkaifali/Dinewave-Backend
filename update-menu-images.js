const { db } = require('./db');

const imageMap = {
  'Paneer Tikka': 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=600&q=80',
  'Chicken Seekh Kebab': 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=600&q=80',
  'Veg Spring Rolls': 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80',
  'Fish Amritsari': 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=600&q=80',
  'Mushroom Galawati': 'https://images.unsplash.com/photo-1608897013039-887f21d8c804?auto=format&fit=crop&w=600&q=80',
  'Prawn Koliwada': 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=600&q=80',
  
  'Tomato Shorba': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
  'Dal Shorba': 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=600&q=80',
  'Corn Spinach Salad': 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80',
  'Chicken Caesar Salad': 'https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=600&q=80',
  
  'Butter Chicken': 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=600&q=80',
  'Paneer Lababdar': 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80',
  'Dal Makhani': 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80',
  'Lamb Rogan Josh': 'https://images.unsplash.com/photo-1606787366850-de6330128bfc?auto=format&fit=crop&w=600&q=80',
  'Fish Curry': 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=600&q=80',
  'Palak Paneer': 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=600&q=80',
  'Hyderabadi Dum Biryani': 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
  'Veg Biryani': 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=600&q=80',
  
  'Butter Naan': 'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&w=600&q=80',
  'Garlic Naan': 'https://images.unsplash.com/photo-1608039829572-78524f79c4c7?auto=format&fit=crop&w=600&q=80',
  'Laccha Paratha': 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80',
  'Stuffed Kulcha': 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=600&q=80',
  'Missi Roti': 'https://images.unsplash.com/photo-1613564834644-a1707b973b4d?auto=format&fit=crop&w=600&q=80',
  
  'Gulab Jamun': 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80',
  'Ras Malai': 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80',
  'Gajar Ka Halwa': 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=600&q=80',
  'Kulfi Falooda': 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=600&q=80',
  'Chocolate Lava Cake': 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=600&q=80',
  
  'Mango Lassi': 'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=600&q=80',
  'Rose Sharbat': 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80',
  'Masala Chaas': 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=600&q=80',
  'Fresh Lime Soda': 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80',
  'Masala Chai': 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
  'Cold Coffee': 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80'
};

async function updateImages() {
  console.log('Querying items for The Golden Fork...');
  
  // Find restaurant document first to get the correct ID
  const restSnap = await db.collection('restaurants').where('slug', '==', 'the-golden-fork').get();
  if (restSnap.empty) {
    console.error('The Golden Fork restaurant not found!');
    process.exit(1);
  }
  const restId = restSnap.docs[0].id;
  console.log(`Found Golden Fork Restaurant ID: ${restId}`);

  // Query all items for this restaurant
  const itemsSnap = await db.collection('items').where('restaurant_id', '==', restId).get();
  console.log(`Found ${itemsSnap.docs.length} items in the database.`);

  const batch = db.batch();
  let updateCount = 0;

  itemsSnap.docs.forEach(doc => {
    const data = doc.data();
    const name = data.name;
    const matchedUrl = imageMap[name];
    if (matchedUrl) {
      // Update item with image_url
      batch.update(doc.ref, { image_url: matchedUrl });
      updateCount++;
      console.log(`Queued update for item: "${name}" -> ${matchedUrl}`);
    } else {
      console.log(`No image mapped for item: "${name}"`);
    }
  });

  if (updateCount > 0) {
    await batch.commit();
    console.log(`✓ Successfully updated ${updateCount} menu items with premium culinary images!`);
  } else {
    console.log('No updates were needed.');
  }

  process.exit(0);
}

updateImages().catch(err => {
  console.error('Update failed:', err);
  process.exit(1);
});

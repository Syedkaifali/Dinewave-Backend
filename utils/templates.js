// Restaurant templates for quick setup
const TEMPLATES = {
  'fine_dining': {
    name: 'Fine Dining Restaurant',
    type: 'Fine Dining',
    tagline: 'An upscale culinary experience',
    categories: [
      {
        name: 'Appetizers',
        description: 'Start your meal with elegance',
        items: [
          { name: 'Foie Gras Terrine', description: 'With truffle oil & micro greens', price: 450, badge: "Chef's Special" },
          { name: 'Lobster Bisque', description: 'Creamy bisque with cognac', price: 380, badge: 'Popular' }
        ]
      },
      {
        name: 'Main Courses',
        description: 'Our signature dishes',
        items: [
          { name: 'Pan-Seared Duck Breast', description: 'With cherry gastrique & potato purée', price: 850, badge: 'Signature' },
          { name: 'Prime Ribeye', description: '300g, grass-fed, with truffle jus', price: 1200, badge: '' },
          { name: 'Saffron Risotto with Scallops', description: 'Pan-seared diver scallops', price: 650, badge: '' }
        ]
      },
      {
        name: 'Desserts',
        description: 'Sweet endings',
        items: [
          { name: 'Chocolate Soufflé', description: 'With vanilla bean ice cream', price: 280, badge: '' },
          { name: 'Crème Brûlée', description: 'Classic French preparation', price: 220, badge: '' }
        ]
      }
    ]
  },
  'casual': {
    name: 'Casual Restaurant',
    type: 'Casual Dining',
    tagline: 'Good food, great vibes',
    categories: [
      {
        name: 'Starters',
        description: 'Begin your meal',
        items: [
          { name: 'Chicken Wings', description: 'Spicy or BBQ sauce', price: 220, badge: 'Popular' },
          { name: 'Nachos Supreme', description: 'Cheese, jalapeño, salsa, sour cream', price: 180, badge: '' }
        ]
      },
      {
        name: 'Mains',
        description: 'Main courses',
        items: [
          { name: 'Chicken Burger', description: 'Crispy fried chicken with slaw', price: 280, badge: '' },
          { name: 'Beef Tacos (3)', description: 'Seasoned beef, lettuce, cheese', price: 250, badge: '' },
          { name: 'Grilled Fish & Chips', description: 'With tartar sauce & coleslaw', price: 320, badge: 'New ✨' }
        ]
      },
      {
        name: 'Drinks',
        description: 'Beverages',
        items: [
          { name: 'Fresh Lemonade', description: 'Homemade, chilled', price: 80, badge: '' },
          { name: 'Iced Tea', description: 'Sweet or unsweet', price: 70, badge: '' }
        ]
      }
    ]
  },
  'indian': {
    name: 'Indian Restaurant',
    type: 'North Indian',
    tagline: 'Authentic flavors of India',
    categories: [
      {
        name: 'Appetizers',
        description: 'Start with Indian favorites',
        items: [
          { name: 'Paneer Tikka', description: 'Cottage cheese marinated in spices', price: 220, badge: 'Popular' },
          { name: 'Samosa (2pc)', description: 'Crispy pastry with potato filling', price: 80, badge: '' },
          { name: 'Chicken 65', description: 'Crispy fried chicken appetizer', price: 180, badge: "Chef's Special" }
        ]
      },
      {
        name: 'Main Courses',
        description: 'Our signature dishes',
        items: [
          { name: 'Butter Chicken', description: 'Tender chicken in rich butter sauce', price: 420, badge: 'Signature' },
          { name: 'Dal Makhani', description: 'Creamy lentil curry', price: 280, badge: 'Vegan 🌿' },
          { name: 'Lamb Biryani', description: 'Fragrant basmati rice with lamb', price: 520, badge: 'Popular' },
          { name: 'Paneer Makhani', description: 'Cottage cheese in tomato cream sauce', price: 320, badge: '' }
        ]
      },
      {
        name: 'Breads',
        description: 'Fresh baked',
        items: [
          { name: 'Naan', description: 'Traditional Indian bread', price: 60, badge: '' },
          { name: 'Butter Garlic Naan', description: 'With fresh garlic', price: 80, badge: '' },
          { name: 'Roti', description: 'Whole wheat bread', price: 40, badge: '' }
        ]
      },
      {
        name: 'Desserts',
        description: 'Sweet treats',
        items: [
          { name: 'Gulab Jamun', description: 'Soft milk solids in syrup', price: 120, badge: '' },
          { name: 'Kheer', description: 'Rice pudding with cardamom', price: 100, badge: '' }
        ]
      }
    ]
  },
  'cafe': {
    name: 'Café & Coffee Shop',
    type: 'Cafe & Coffee',
    tagline: 'Your daily dose of caffeine & comfort',
    categories: [
      {
        name: 'Coffee',
        description: 'Hot & cold coffees',
        items: [
          { name: 'Espresso', description: 'Single shot', price: 60, badge: '' },
          { name: 'Cappuccino', description: 'Classic Italian coffee', price: 120, badge: 'Popular' },
          { name: 'Latte', description: 'Smooth & creamy', price: 130, badge: '' },
          { name: 'Cold Brew', description: 'Smooth, refreshing', price: 140, badge: 'New ✨' }
        ]
      },
      {
        name: 'Pastries',
        description: 'Fresh baked daily',
        items: [
          { name: 'Croissant', description: 'Butter croissant', price: 80, badge: '' },
          { name: 'Blueberry Muffin', description: 'Fresh blueberries', price: 100, badge: '' },
          { name: 'Chocolate Cake', description: 'Rich and moist', price: 120, badge: 'Popular' }
        ]
      },
      {
        name: 'Sandwiches',
        description: 'Light meals',
        items: [
          { name: 'Grilled Cheese', description: 'Classic sandwich', price: 150, badge: '' },
          { name: 'Turkey Club', description: 'Triple stack', price: 200, badge: '' }
        ]
      }
    ]
  }
};

module.exports = { TEMPLATES };

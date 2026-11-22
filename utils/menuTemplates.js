/**
 * Pre-built starter menus per cuisine type.
 *
 * When a new restaurant registers, we seed a matching starter menu so the
 * owner sees a working, editable menu the moment they log in instead of a
 * blank slate. Every template ships with a small number of representative
 * categories, each with a handful of dishes and free Unsplash imagery.
 *
 * All prices are in INR by default. Currency conversion is not applied at
 * seed time — owners can edit prices on their menu after login.
 *
 * Template key = lower-case cuisine label (matches the values in
 * signup.html <select id="cuisine">).
 */

// Small helper: pull a random Unsplash food photo by keyword. We use the
// deterministic ?w=&q= URL form so images don't change on reload.
function ux(keyword, seed) {
  // Curated stable Unsplash IDs so we don't rely on the /?search API.
  // (Each template below hard-codes its own image_url list; this helper is
  // kept in case a template wants a generic fallback.)
  return 'https://source.unsplash.com/400x400/?' + encodeURIComponent(keyword) + '&sig=' + (seed || 1);
}

// ── Individual cuisine templates ────────────────────────────────────────
const TEMPLATES = {
  'cafe & coffee': {
    label: 'Café & Coffee Shop',
    theme: 'gallery-grid',
    tagline: 'Small-batch coffee, wholesome bites',
    categories: [
      {
        name: 'Espresso & Brews',
        description: 'Premium single-origin beans roasted to perfection',
        items: [
          { name: 'Classic Cappuccino', description: 'Double shot espresso with equal parts steamed milk and milk foam', price: 140, image_url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=400&q=80', badge: 'Popular' },
          { name: 'Cortado', description: 'Bold espresso cut with a small amount of warm, silky milk', price: 160, image_url: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=400&q=80' },
          { name: 'Iced Americano', description: 'Chilled espresso over ice, refreshingly bitter and clean', price: 130, image_url: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=400&q=80' },
          { name: 'Vanilla Cold Brew', description: 'Slow-steeped cold brew, house vanilla syrup, sweet cream', price: 190, image_url: 'https://images.unsplash.com/photo-1592318802571-b0f6d0efce22?auto=format&fit=crop&w=400&q=80', badge: 'Bestseller' }
        ]
      },
      {
        name: 'Toasts & Sandwiches',
        description: 'Fresh from the oven, made to order',
        items: [
          { name: 'Avocado Sourdough Toast', description: 'Mashed avocado, feta, cherry tomatoes, chili flakes', price: 249, image_url: 'https://images.unsplash.com/photo-1541532713592-79a0317b6b77?auto=format&fit=crop&w=400&q=80' },
          { name: 'Truffle Mushroom Toast', description: 'Sautéed wild mushrooms, truffle oil, microgreens', price: 289, image_url: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=400&q=80', badge: 'Chef’s Pick' },
          { name: 'Smoked Salmon Bagel', description: 'Cured salmon, dill cream cheese, capers, red onions', price: 329, image_url: 'https://images.unsplash.com/photo-1619535860434-ba1d8fa12536?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Pastries & Bakes',
        description: 'Baked fresh every morning',
        items: [
          { name: 'Artisanal French Croissant', description: 'Flaky, multi-layered French butter pastry', price: 149, image_url: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=400&q=80' },
          { name: 'Blueberry Muffin', description: 'Wild blueberries in a fluffy vanilla crumb', price: 129, image_url: 'https://images.unsplash.com/photo-1607958996333-41aef7caefaa?auto=format&fit=crop&w=400&q=80' },
          { name: 'Chocolate Fudge Cake', description: 'Slice of 70% dark Belgian chocolate cake, ganache glaze', price: 179, image_url: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=400&q=80' }
        ]
      }
    ]
  },

  'fine dining': {
    label: 'Fine Dining',
    theme: 'gallery-grid',
    tagline: 'A curated tasting experience',
    categories: [
      {
        name: 'Amuse-Bouche',
        description: 'A small chef’s greeting',
        items: [
          { name: 'Beetroot Cured Salmon', description: 'Dill oil, horseradish snow, pickled shallot', price: 590, image_url: 'https://images.unsplash.com/photo-1600891964092-4316c288032e?auto=format&fit=crop&w=400&q=80' },
          { name: 'Wild Mushroom Velouté', description: 'Porcini foam, chestnut cream, truffle dust', price: 490, image_url: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Mains',
        description: 'Signature plates from the chef’s pass',
        items: [
          { name: 'Braised Lamb Shank', description: 'Red wine jus, saffron pomme purée, glazed baby carrots', price: 1290, image_url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=400&q=80', badge: 'Signature' },
          { name: 'Pan-Seared Sea Bass', description: 'Beurre blanc, fennel confit, saffron potato', price: 1490, image_url: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=400&q=80' },
          { name: 'Truffle Risotto', description: 'Aged Carnaroli, parmigiano, shaved black truffle', price: 990, image_url: 'https://images.unsplash.com/photo-1476124369491-e7addf5db371?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Dessert',
        description: 'To finish',
        items: [
          { name: 'Dark Chocolate Ganache', description: '72% Valrhona, hazelnut praline, salted caramel', price: 490, image_url: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=400&q=80' },
          { name: 'Vanilla Bean Panna Cotta', description: 'Madagascan vanilla, seasonal berries, biscotti', price: 450, image_url: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=400&q=80' }
        ]
      }
    ]
  },

  'north indian': {
    label: 'North Indian',
    theme: 'classic',
    tagline: 'Warm hospitality, timeless flavours',
    categories: [
      {
        name: 'Starters',
        description: 'Tandoor-fired and hand-tossed',
        items: [
          { name: 'Paneer Tikka', description: 'Marinated cottage cheese cubes, smoky char, mint chutney', price: 289, image_url: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=400&q=80', badge: 'Popular' },
          { name: 'Chicken Malai Tikka', description: 'Cream and cashew marinated boneless chicken', price: 349, image_url: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=400&q=80' },
          { name: 'Hara Bhara Kebab', description: 'Spinach, peas, potato patties with mint chutney', price: 219, image_url: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Main Course',
        description: 'Rich curries and slow-cooked dals',
        items: [
          { name: 'Butter Chicken', description: 'Tandoor chicken in a silky tomato-butter gravy', price: 429, image_url: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=400&q=80', badge: 'Signature' },
          { name: 'Dal Makhani', description: 'Black lentils simmered overnight with cream and butter', price: 289, image_url: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=400&q=80' },
          { name: 'Paneer Butter Masala', description: 'Cottage cheese in a creamy tomato-cashew gravy', price: 349, image_url: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Breads & Rice',
        description: 'From the tandoor and the dum-pot',
        items: [
          { name: 'Garlic Butter Naan', description: 'Soft tandoor naan brushed with garlic butter', price: 89, image_url: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=400&q=80' },
          { name: 'Chicken Biryani', description: 'Long-grain basmati rice, spiced chicken, saffron, dum-cooked', price: 389, image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=400&q=80', badge: 'Bestseller' }
        ]
      }
    ]
  },

  'italian / pizza': {
    label: 'Italian / Pizza',
    theme: 'gallery-grid',
    tagline: 'Wood-fired, made from scratch',
    categories: [
      {
        name: 'Antipasti',
        description: 'Little bites to start the meal',
        items: [
          { name: 'Bruschetta al Pomodoro', description: 'Sourdough toast, San Marzano tomato, basil, olive oil', price: 249, image_url: 'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f?auto=format&fit=crop&w=400&q=80' },
          { name: 'Caprese Salad', description: 'Buffalo mozzarella, heirloom tomatoes, basil, aged balsamic', price: 329, image_url: 'https://images.unsplash.com/photo-1608897013039-887f21d8c804?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Pizza',
        description: '48-hour cold-fermented Neapolitan dough',
        items: [
          { name: 'Margherita', description: 'San Marzano tomato, fior di latte, basil, EVOO', price: 449, image_url: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=400&q=80', badge: 'Classic' },
          { name: 'Truffle Mushroom', description: 'Mozzarella, wild mushrooms, truffle oil, parmesan', price: 599, image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=400&q=80', badge: 'Signature' },
          { name: 'Diavola', description: 'Spicy Italian salami, mozzarella, chili oil, basil', price: 549, image_url: 'https://images.unsplash.com/photo-1548369937-47519962c11a?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Pasta',
        description: 'Fresh, hand-rolled',
        items: [
          { name: 'Spaghetti Carbonara', description: 'Guanciale, egg yolk, pecorino, cracked black pepper', price: 499, image_url: 'https://images.unsplash.com/photo-1608897013039-887f21d8c804?auto=format&fit=crop&w=400&q=80' },
          { name: 'Penne Arrabbiata', description: 'Garlic, tomato, chili, olive oil, parsley', price: 429, image_url: 'https://images.unsplash.com/photo-1621996346565-e3dbc353d2e5?auto=format&fit=crop&w=400&q=80' }
        ]
      }
    ]
  },

  'chinese / asian': {
    label: 'Chinese / Asian',
    theme: 'classic',
    tagline: 'Wok-tossed, umami-rich',
    categories: [
      {
        name: 'Starters',
        description: 'Small plates and dim sum',
        items: [
          { name: 'Chicken Dim Sum', description: 'Steamed dumplings, chili oil, black vinegar', price: 289, image_url: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=400&q=80', badge: 'Popular' },
          { name: 'Crispy Chili Baby Corn', description: 'Wok-tossed corn, ginger, garlic, spring onion', price: 249, image_url: 'https://images.unsplash.com/photo-1526318896980-cf78c088247c?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Main Course',
        description: 'Sizzling, saucy, satisfying',
        items: [
          { name: 'Kung Pao Chicken', description: 'Diced chicken, peanuts, dried chili, Sichuan pepper', price: 389, image_url: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=400&q=80', badge: 'Signature' },
          { name: 'Mapo Tofu', description: 'Silken tofu, minced pork, fermented bean paste', price: 349, image_url: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?auto=format&fit=crop&w=400&q=80' },
          { name: 'Vegetable Hakka Noodles', description: 'Egg noodles wok-tossed with fresh vegetables', price: 249, image_url: 'https://images.unsplash.com/photo-1526318896980-cf78c088247c?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Rice & Sides',
        description: 'Fried rice, buns and more',
        items: [
          { name: 'Chicken Fried Rice', description: 'Long-grain rice, egg, chicken, spring onion, soy', price: 279, image_url: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=400&q=80' }
        ]
      }
    ]
  },

  'bakery': {
    label: 'Bakery',
    theme: 'gallery-grid',
    tagline: 'Freshly baked, every single day',
    categories: [
      {
        name: 'Breads',
        description: 'Sourdough, artisan loaves, focaccia',
        items: [
          { name: 'Classic Sourdough', description: 'Naturally leavened, 24-hour ferment, crackly crust', price: 249, image_url: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=400&q=80', badge: 'Bestseller' },
          { name: 'Multigrain Loaf', description: 'Oats, flax, sunflower seeds, whole wheat', price: 199, image_url: 'https://images.unsplash.com/photo-1568254183919-78a4f43a2877?auto=format&fit=crop&w=400&q=80' }
        ]
      },
      {
        name: 'Cakes & Slices',
        description: 'Whole cakes and single slices',
        items: [
          { name: 'Chocolate Fudge Cake', description: '70% dark Belgian chocolate, silky ganache', price: 179, image_url: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=400&q=80' },
          { name: 'New York Cheesecake', description: 'Baked cheesecake, graham cracker base, berry compote', price: 189, image_url: 'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=400&q=80', badge: 'Popular' }
        ]
      },
      {
        name: 'Pastries',
        description: 'Croissants, danishes, muffins',
        items: [
          { name: 'French Croissant', description: 'Flaky, buttery, multi-layered', price: 149, image_url: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=400&q=80' },
          { name: 'Almond Danish', description: 'Puff pastry, almond frangipane, powdered sugar', price: 169, image_url: 'https://images.unsplash.com/photo-1509365465985-25d11c17e812?auto=format&fit=crop&w=400&q=80' }
        ]
      }
    ]
  }
};

// A generic starter menu we use when the owner picked "Other" or nothing.
const DEFAULT_TEMPLATE = {
  label: 'Starter Menu',
  theme: 'classic',
  tagline: 'A great meal starts here',
  categories: [
    {
      name: 'Starters',
      description: 'To begin',
      items: [
        { name: 'House Salad', description: 'Seasonal greens, house vinaigrette', price: 199, image_url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=400&q=80' },
        { name: 'Soup of the Day', description: 'Ask your server for today’s pick', price: 179, image_url: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=400&q=80' }
      ]
    },
    {
      name: 'Mains',
      description: 'Our most popular plates',
      items: [
        { name: 'Signature Burger', description: 'House patty, cheddar, lettuce, tomato, secret sauce', price: 349, image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=80', badge: 'Bestseller' },
        { name: 'Grilled Chicken Plate', description: 'Herb-marinated chicken, roasted vegetables, mash', price: 429, image_url: 'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=400&q=80' },
        { name: 'Vegetable Pasta', description: 'Rigatoni, seasonal vegetables, tomato sauce, parmesan', price: 289, image_url: 'https://images.unsplash.com/photo-1621996346565-e3dbc353d2e5?auto=format&fit=crop&w=400&q=80' }
      ]
    },
    {
      name: 'Dessert',
      description: 'A sweet finish',
      items: [
        { name: 'Warm Chocolate Cake', description: 'Molten centre, vanilla ice cream', price: 199, image_url: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=400&q=80' }
      ]
    }
  ]
};

/**
 * Resolve a template for the given cuisine type. Case-insensitive, tolerant
 * of partial matches ("cafe" → "cafe & coffee"). Returns DEFAULT_TEMPLATE if
 * no reasonable match is found.
 */
function getTemplateForCuisine(cuisineType) {
  if (!cuisineType) return DEFAULT_TEMPLATE;
  const key = String(cuisineType).toLowerCase().trim();
  if (TEMPLATES[key]) return TEMPLATES[key];

  // Loose alias mapping so the signup dropdown values work even if reworded.
  const aliases = [
    { match: ['cafe', 'coffee', 'brunch'], key: 'cafe & coffee' },
    { match: ['fine dining', 'steakhouse', 'bar & grill'], key: 'fine dining' },
    { match: ['north indian', 'south indian', 'indian'], key: 'north indian' },
    { match: ['italian', 'pizza'], key: 'italian / pizza' },
    { match: ['chinese', 'asian', 'sushi', 'japanese'], key: 'chinese / asian' },
    { match: ['bakery'], key: 'bakery' }
  ];
  for (const a of aliases) {
    if (a.match.some(m => key.includes(m))) return TEMPLATES[a.key] || DEFAULT_TEMPLATE;
  }
  return DEFAULT_TEMPLATE;
}

/** Return the raw list of template keys (for admin/testing). */
function listTemplates() {
  return Object.keys(TEMPLATES);
}

module.exports = {
  TEMPLATES,
  DEFAULT_TEMPLATE,
  getTemplateForCuisine,
  listTemplates
};

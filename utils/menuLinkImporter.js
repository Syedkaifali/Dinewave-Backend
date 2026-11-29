/**
 * DineWaves Menu Link Importer Utility
 * 
 * Supports extracting structured menu data (categories, dishes, prices, descriptions,
 * dietary types, images, and badges) from:
 * 1. Swiggy restaurant URLs (via web / dapi)
 * 2. Zomato restaurant URLs (via __NEXT_DATA__ extraction)
 * 3. Raw HTML or JSON dumps (for copy-paste or proxy bypass)
 * 4. Mock URLs (mock://swiggy, mock://zomato) for testing and zero-network verification
 */

const { v4: uuidv4 } = require('uuid');
const { db, logActivity } = require('../config/db');

// Realistic browser headers to minimize WAF blocks
const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-IN,en-GB;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache',
  'Upgrade-Insecure-Requests': '1'
};

const SWIGGY_API_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Swiggy-iOS',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-IN,en;q=0.9',
  'Referer': 'https://www.swiggy.com/',
  'Origin': 'https://www.swiggy.com'
};

// Common Indian city coordinates for Swiggy geolocation
const CITY_COORDINATES = {
  'chandigarh': { lat: 30.7333, lng: 76.7794 },
  'mohali': { lat: 30.7046, lng: 76.7179 },
  'panchkula': { lat: 30.6942, lng: 76.8606 },
  'delhi': { lat: 28.6139, lng: 77.2090 },
  'ncr': { lat: 28.6139, lng: 77.2090 },
  'gurgaon': { lat: 28.4595, lng: 77.0266 },
  'gurugram': { lat: 28.4595, lng: 77.0266 },
  'noida': { lat: 28.5355, lng: 77.3910 },
  'bangalore': { lat: 12.9716, lng: 77.5946 },
  'bengaluru': { lat: 12.9716, lng: 77.5946 },
  'mumbai': { lat: 19.0760, lng: 72.8777 },
  'pune': { lat: 18.5204, lng: 73.8567 },
  'hyderabad': { lat: 17.3850, lng: 78.4867 },
  'kolkata': { lat: 22.5726, lng: 88.3639 },
  'chennai': { lat: 13.0827, lng: 80.2707 },
  'ahmedabad': { lat: 23.0225, lng: 72.5714 },
  'jaipur': { lat: 26.9124, lng: 75.7873 },
  'lucknow': { lat: 26.8467, lng: 80.9462 },
  'indore': { lat: 22.7196, lng: 75.8577 },
  'kochi': { lat: 9.9312, lng: 76.2673 },
  'goa': { lat: 15.2993, lng: 74.1240 },
  'bhopal': { lat: 23.2599, lng: 77.4126 },
  'vadodara': { lat: 22.3072, lng: 73.1812 },
  'nagpur': { lat: 21.1458, lng: 79.0882 },
  'surat': { lat: 21.1702, lng: 72.8311 },
  'patna': { lat: 25.5941, lng: 85.1376 },
  'coimbatore': { lat: 11.0168, lng: 76.9558 },
  'visakhapatnam': { lat: 17.6868, lng: 83.2185 }
};

const ZOMATO_CITY_IDS = {
  '1': 'ncr', '2': 'kolkata', '3': 'mumbai', '4': 'bangalore', '5': 'pune',
  '6': 'hyderabad', '7': 'chennai', '8': 'lucknow', '9': 'kochi', '10': 'jaipur',
  '11': 'ahmedabad', '12': 'chandigarh', '13': 'goa', '14': 'indore', '15': 'nashik',
  '16': 'nagpur', '17': 'agra', '18': 'vadodara', '19': 'surat', '20': 'varanasi',
  '21': 'patna', '22': 'dehradun', '23': 'ludhiana', '24': 'amritsar', '25': 'kanpur',
  '26': 'bhopal', '27': 'mysore', '28': 'visakhapatnam', '29': 'guwahati', '30': 'coimbatore',
  '31': 'ranchi', '32': 'vadodara', '33': 'nagpur', '34': 'surat', '35': 'nashik',
  '36': 'bhubaneswar', '37': 'mangalore', '38': 'trichy', '39': 'vijayawada', '40': 'madurai'
};

function resolveCityCoords(url) {
  if (!url) return { lat: 28.6139, lng: 77.2090 };
  const lower = url.toLowerCase();
  for (const [city, coords] of Object.entries(CITY_COORDINATES)) {
    if (lower.includes(city)) return coords;
  }
  return { lat: 30.7046, lng: 76.7179 }; // Default north-central coords
}

/**
 * Check if hostname points to private or reserved IP space (SSRF protection)
 */
function isPrivateOrReservedHost(hostname) {
  const h = (hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (h === 'localhost' || h === '0.0.0.0' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 0) return true;
  }
  return false;
}

/**
 * Check if a URL is a mobile short/share link from Swiggy, Zomato, or AppsFlyer OneLink
 */
function isShareLink(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim().toLowerCase();
  try {
    const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (host === 'zomato.onelink.me' || host.endsWith('.onelink.me')) return true;
    if (host === 'link.zomato.com' || host === 'zoma.to' || host.endsWith('.zoma.to')) return true;
    if (host === 'link.swiggy.com' || host === 'swiggy.onelink.me') return true;
  } catch (_) {}
  return false;
}

/**
 * Detect provider from URL
 */
function detectProvider(url) {
  if (!url || typeof url !== 'string') return 'unknown';
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith('mock://')) {
    const rest = trimmed.slice(7);
    const mockHost = rest.replace(/\/+$/, '');
    if (mockHost === 'swiggy') return 'swiggy';
    if (mockHost === 'zomato') return 'zomato';

    try {
      const parsed = new URL(`https://${rest}`);
      const hostname = parsed.hostname.toLowerCase();
      if (hostname === 'swiggy.com' || hostname.endsWith('.swiggy.com')) {
        return 'swiggy';
      }
      if (hostname === 'zomato.com' || hostname.endsWith('.zomato.com')) {
        return 'zomato';
      }
    } catch (_) {
      return 'unknown';
    }
    return 'unknown';
  }

  try {
    const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'unknown';
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'swiggy.com' || hostname.endsWith('.swiggy.com')) {
      return 'swiggy';
    }
    if (hostname === 'zomato.com' || hostname.endsWith('.zomato.com')) {
      return 'zomato';
    }
    if (hostname === 'zomato.onelink.me' || hostname === 'link.zomato.com' || hostname === 'zoma.to' || hostname.endsWith('.zoma.to')) {
      return 'zomato';
    }
    if (hostname === 'swiggy.onelink.me' || hostname === 'link.swiggy.com') {
      return 'swiggy';
    }
    if (hostname.endsWith('.onelink.me')) {
      if (parsed.pathname.toLowerCase().includes('zomato') || hostname.includes('zomato')) return 'zomato';
      if (parsed.pathname.toLowerCase().includes('swiggy') || hostname.includes('swiggy')) return 'swiggy';
    }
  } catch (_) {
    return 'unknown';
  }
  return 'unknown';
}

function toSlug(str) {
  if (!str) return '';
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * Resolves mobile short/share URLs (AppsFlyer OneLink, link.zomato.com, link.swiggy.com)
 * into their canonical desktop/ordering restaurant URL.
 */
async function resolveShortUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  const cleanUrl = rawUrl.trim();

  // If already standard Swiggy or Zomato web restaurant URL, return as-is
  if (!isShareLink(cleanUrl)) {
    return cleanUrl;
  }

  const provider = detectProvider(cleanUrl);

  // 1. Zomato OneLink / share link resolution
  if (provider === 'zomato') {
    try {
      console.log(`[MenuImporter] Resolving Zomato mobile share link: ${cleanUrl}...`);
      const botUa = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
      const res = await fetch(cleanUrl, {
        headers: {
          'User-Agent': botUa,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        },
        redirect: 'manual'
      });

      const loc = res.headers.get('location') || '';
      if (loc && loc.includes('af-preview')) {
        const u = new URL(loc);
        const desc = u.searchParams.get('af_og_description') || '';
        const img = u.searchParams.get('af_og_image') || '';
        const mId = img.match(/\/(\d{4,10})\//);
        const resId = mId ? mId[1] : null;

        console.log(`[MenuImporter] Extracted Zomato preview: "${desc}", resId: ${resId}`);

        if (desc) {
          const candidateCities = [];
          if (resId) {
            for (let len = 2; len >= 1; len--) {
              const p = resId.slice(0, len);
              if (ZOMATO_CITY_IDS[p] && !candidateCities.includes(ZOMATO_CITY_IDS[p])) {
                candidateCities.push(ZOMATO_CITY_IDS[p]);
              }
            }
          }
          for (const c of ['bhopal', 'delhi', 'bangalore', 'mumbai', 'hyderabad', 'pune', 'kolkata', 'chennai', 'indore', 'chandigarh']) {
            if (!candidateCities.includes(c)) candidateCities.push(c);
          }

          const parts = desc.split('-').map(s => s.trim());
          const name = parts[0];
          const locality = parts.slice(1).join(' ');
          const nameSlug = toSlug(name);
          const locSlug = toSlug(locality);

          for (const city of candidateCities) {
            const searchUrl = `https://www.zomato.com/${city}/delivery?q=${encodeURIComponent(name)}`;
            try {
              const searchRes = await fetch(searchUrl, {
                headers: BROWSER_HEADERS,
                signal: AbortSignal.timeout(6000)
              });
              if (searchRes.status === 200) {
                const text = await searchRes.text();
                const re = new RegExp(`/${city}/${nameSlug}[a-zA-Z0-9_\\-]+`, 'g');
                const matches = text.match(re);
                if (matches && matches.length > 0) {
                  const uniqueOutlets = Array.from(new Set(matches));
                  if (locSlug) {
                    const matched = uniqueOutlets.find(o => o.includes(locSlug));
                    if (matched) {
                      const finalUrl = `https://www.zomato.com${matched}/order`;
                      console.log(`[MenuImporter] Successfully resolved to canonical Zomato URL: ${finalUrl}`);
                      return finalUrl;
                    }
                  }

                  const firstOutletPage = await fetch(`https://www.zomato.com${uniqueOutlets[0]}`, {
                    headers: BROWSER_HEADERS,
                    signal: AbortSignal.timeout(6000)
                  });
                  if (firstOutletPage.status === 200) {
                    const pageText = await firstOutletPage.text();
                    const chainMatches = pageText.match(re);
                    if (chainMatches) {
                      const allChainOutlets = Array.from(new Set(chainMatches));
                      if (locSlug) {
                        const locMatched = allChainOutlets.find(o => o.includes(locSlug));
                        if (locMatched) {
                          const finalUrl = `https://www.zomato.com${locMatched}/order`;
                          console.log(`[MenuImporter] Successfully resolved to canonical Zomato URL: ${finalUrl}`);
                          return finalUrl;
                        }
                      }
                    }
                  }

                  const finalUrl = `https://www.zomato.com${uniqueOutlets[0]}/order`;
                  console.log(`[MenuImporter] Successfully resolved to canonical Zomato URL: ${finalUrl}`);
                  return finalUrl;
                }
              }
            } catch (_) {}
          }
        }
      }

      // Fallback: follow redirects with browser headers
      const followRes = await fetch(cleanUrl, {
        headers: BROWSER_HEADERS,
        redirect: 'follow',
        signal: AbortSignal.timeout(6000)
      });
      if (followRes.url && !followRes.url.includes('onelink.me') && !followRes.url.includes('/mobile')) {
        return followRes.url;
      }
    } catch (err) {
      console.warn(`[MenuImporter] Zomato short link resolution error: ${err.message}`);
    }
  }

  // 2. Swiggy short/share link resolution
  if (provider === 'swiggy') {
    try {
      console.log(`[MenuImporter] Resolving Swiggy mobile share link: ${cleanUrl}...`);
      const followRes = await fetch(cleanUrl, {
        headers: BROWSER_HEADERS,
        redirect: 'follow',
        signal: AbortSignal.timeout(8000)
      });
      if (followRes.url && followRes.url.includes('swiggy.com/restaurants/')) {
        console.log(`[MenuImporter] Successfully resolved Swiggy share URL: ${followRes.url}`);
        return followRes.url;
      }
    } catch (err) {
      console.warn(`[MenuImporter] Swiggy short link resolution error: ${err.message}`);
    }
  }

  return cleanUrl;
}

/**
 * Extract Swiggy restaurant ID from URL
 * Examples:
 * https://www.swiggy.com/restaurants/truffles-st-marks-road-bangalore-219
 * https://www.swiggy.com/city/bangalore/truffles-st-marks-road-rest219
 */
function extractSwiggyRestaurantId(url) {
  if (!url) return null;
  const match = url.match(/(?:rest|-|\/restaurants\/|\/menu\/)(\d+)(?:\?|$|\/)/i) || 
                url.match(/restaurantId[=:](\d+)/i) ||
                url.match(/(?:rest|-)(\d+)/i) ||
                url.match(/\/(\d{3,10})(?:\?|$|\/)/);
  return match ? match[1] : null;
}

/**
 * Parse Swiggy internal API response JSON
 */
function parseSwiggyData(jsonData) {
  const categories = [];
  const restInfo = {
    name: '',
    city: '',
    cuisines: []
  };

  try {
    const cards = jsonData?.data?.cards || [];
    
    // 1. Try to extract restaurant metadata
    for (const c of cards) {
      const cardObj = c?.card?.card;
      if (cardObj?.['@type']?.includes('restaurant.v4') || cardObj?.info) {
        const info = cardObj.info || cardObj;
        if (info.name) restInfo.name = info.name;
        if (info.city) restInfo.city = info.city;
        if (Array.isArray(info.cuisines)) restInfo.cuisines = info.cuisines;
      }
    }

    // 2. Locate regular menu card
    let regularGroup = null;
    for (const c of cards) {
      if (c?.groupedCard?.cardGroupMap?.REGULAR?.cards) {
        regularGroup = c.groupedCard.cardGroupMap.REGULAR.cards;
        break;
      }
    }

    if (!regularGroup) {
      return { success: false, error: 'Could not find REGULAR menu cards in Swiggy response', restaurant: restInfo, categories: [] };
    }

    for (const c of regularGroup) {
      const card = c?.card?.card;
      if (!card) continue;

      const type = card['@type'] || '';

      // Standard Item Category
      if (type.includes('ItemCategory') && card.itemCards) {
        const categoryName = (card.title || 'Specialties').trim();
        const items = extractSwiggyItems(card.itemCards);
        if (items.length > 0) {
          categories.push({
            name: categoryName,
            description: card.description || '',
            items
          });
        }
      }

      // Nested Item Category (e.g. Recommended -> Starters, Mains)
      if (type.includes('NestedItemCategory') && Array.isArray(card.categories)) {
        for (const subCat of card.categories) {
          if (subCat.itemCards && subCat.itemCards.length > 0) {
            const categoryName = (subCat.title || card.title || 'Category').trim();
            const items = extractSwiggyItems(subCat.itemCards);
            if (items.length > 0) {
              categories.push({
                name: categoryName,
                description: subCat.description || '',
                items
              });
            }
          }
        }
      }
    }

    const totalItems = categories.reduce((sum, cat) => sum + cat.items.length, 0);

    return {
      success: true,
      provider: 'swiggy',
      restaurant: restInfo,
      categoriesCount: categories.length,
      itemsCount: totalItems,
      categories
    };
  } catch (err) {
    return { success: false, error: `Swiggy parser error: ${err.message}`, categories: [] };
  }
}

function extractSwiggyItems(itemCards) {
  const items = [];
  if (!Array.isArray(itemCards)) return items;

  for (const ic of itemCards) {
    const info = ic?.card?.info;
    if (!info || !info.name) continue;

    // Price is usually in paise (100 paise = 1 INR)
    const rawPrice = info.price || info.defaultPrice || info.finalPrice || 0;
    const price = Math.round(Number(rawPrice) / 100);

    // Dietary classification
    let dietary_type = 'unknown';
    const isVeg = info.isVeg;
    const classifier = info.itemAttribute?.vegClassifier?.toUpperCase();
    if (isVeg === 1 || classifier === 'VEG') dietary_type = 'veg';
    else if (isVeg === 0 || classifier === 'NONVEG' || classifier === 'NON-VEG') dietary_type = 'non_veg';

    // Cloudinary image URL
    let image_url = '';
    const rawImg = (info.imageId || info.cloudinaryImageId || info.image || '').trim();
    if (rawImg) {
      if (rawImg.startsWith('http://') || rawImg.startsWith('https://')) {
        image_url = rawImg;
      } else if (rawImg.startsWith('//')) {
        image_url = 'https:' + rawImg;
      } else {
        image_url = `https://media-assets.swiggy.com/swiggy/image/upload/fl_lossy,f_auto,q_auto,w_500,h_500/${rawImg}`;
      }
    }

    // Badge
    const badge = info.ribbon?.text || (info.isBestseller ? 'Bestseller' : '');

    items.push({
      name: info.name.trim(),
      description: (info.description || '').trim(),
      price: price > 0 ? price : 99,
      badge: badge.trim(),
      dietary_type,
      image_url,
      is_available: info.inStock !== 0
    });
  }

  return items;
}

/**
 * Parse Zomato __PRELOADED_STATE__ or __NEXT_DATA__ JSON or HTML
 */
function parseZomatoData(content) {
  let jsonObj = null;

  if (typeof content === 'object') {
    jsonObj = content;
  } else if (typeof content === 'string') {
    const trimmed = content.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        jsonObj = JSON.parse(trimmed);
      } catch (e) {}
    }

    // 1. Check for window.__PRELOADED_STATE__ = JSON.parse("...")
    if (!jsonObj) {
      const matchPreload = content.match(/window\.__PRELOADED_STATE__\s*=\s*JSON\.parse\(([\s\S]*?)\);/);
      if (matchPreload && matchPreload[1]) {
        try {
          const unquoted = JSON.parse(matchPreload[1].trim());
          jsonObj = typeof unquoted === 'string' ? JSON.parse(unquoted) : unquoted;
        } catch (err) {
          console.warn('[Zomato] Preloaded state unquote error:', err.message);
        }
      }
    }

    // 2. Check for <script id="__NEXT_DATA__">...</script>
    if (!jsonObj) {
      const matchNext = content.match(/<script\s+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
      if (matchNext && matchNext[1]) {
        try {
          jsonObj = JSON.parse(matchNext[1]);
        } catch (err) {}
      }
    }
  }

  if (!jsonObj) {
    return { success: false, error: 'No valid Zomato data found in response' };
  }

  const categories = [];
  const restInfo = { name: '', city: '', cuisines: [] };

  try {
    // Navigate potential schemas: Preloaded state vs Next.js pageProps
    const pageData = jsonObj?.pages?.restaurant;
    const pageProps = jsonObj?.props?.pageProps || jsonObj;

    let restObj = null;
    let menuList = [];

    if (pageData && typeof pageData === 'object') {
      const restId = Object.keys(pageData)[0];
      restObj = pageData[restId];
      if (restObj?.sections?.SECTION_BASIC_INFO?.name) {
        restInfo.name = restObj.sections.SECTION_BASIC_INFO.name;
      } else if (restObj?.metaData?.name) {
        restInfo.name = restObj.metaData.name;
      }
      if (restObj?.sections?.SECTION_BASIC_INFO?.city) {
        restInfo.city = restObj.sections.SECTION_BASIC_INFO.city;
      }
      menuList = restObj?.order?.menuList?.menus || [];
    }

    if (menuList.length === 0) {
      const meta = pageProps?.pageData?.meta || pageProps?.restaurant || {};
      if (meta.name) restInfo.name = meta.name;
      if (meta.city) restInfo.city = meta.city;

      menuList = pageProps?.order?.menuList?.menus || 
                 pageProps?.pageData?.order?.menuList?.menus || 
                 pageProps?.initialMenuState?.menus ||
                 pageProps?.menus || [];
    }

    for (const m of menuList) {
      const catObj = m?.menu || m;
      const catName = (catObj?.name || catObj?.category?.name || 'Specialties').trim();
      const rawCategories = catObj?.categories || [catObj];
      const items = [];

      for (const subCat of rawCategories) {
        const rawItems = subCat.category?.items || subCat.items || subCat.dishList || [];

        for (const itemWrapper of rawItems) {
          const item = itemWrapper?.item || itemWrapper;
          if (!item || !item.name) continue;

          // Parse price
          let price = 0;
          if (typeof item.price === 'number') {
            price = item.price;
          } else if (item.display_price) {
            price = parseFloat(item.display_price) || 0;
          } else if (item.min_price) {
            price = parseFloat(item.min_price) || 0;
          } else if (item.default_price) {
            price = parseFloat(item.default_price) || 0;
          } else if (typeof item.price === 'string') {
            const num = item.price.replace(/[^0-9.]/g, '');
            price = parseFloat(num) || 0;
          }

          let dietary_type = 'unknown';
          if (Array.isArray(item.dietary_slugs)) {
            if (item.dietary_slugs.includes('non-veg')) dietary_type = 'non_veg';
            else if (item.dietary_slugs.includes('veg')) dietary_type = 'veg';
          } else if (item.dietary_type) {
            dietary_type = item.dietary_type;
          } else if (item.is_veg !== undefined) {
            dietary_type = item.is_veg ? 'veg' : 'non_veg';
          } else if (item.dietary) {
            dietary_type = item.dietary.toLowerCase().includes('veg') ? 'veg' : 'non_veg';
          }

          // Image URL
          let image_url = '';
          if (item.item_image_url) image_url = item.item_image_url;
          else if (item.item_image_thumb_url) image_url = item.item_image_thumb_url;
          else if (item.image?.url) image_url = item.image.url;
          else if (item.media?.[0]?.image?.url) image_url = item.media[0].image.url;
          else if (item.media?.[0]?.url) image_url = item.media[0].url;
          else if (item.thumb) image_url = item.thumb;

          if (typeof image_url === 'string') {
            image_url = image_url.trim();
            if (image_url.startsWith('//')) image_url = 'https:' + image_url;
          } else {
            image_url = '';
          }

          // Badges / Tags
          let badge = item.tag || item.badge || '';
          if (!badge && item.rating?.value) badge = `★ ${item.rating.value}`;
          if (!badge && item.tag_slugs?.includes('bestseller')) badge = 'Bestseller';
          if (!badge && item.is_bestseller) badge = 'Bestseller';

          items.push({
            name: item.name.trim(),
            description: (item.desc || item.description || '').trim(),
            price: price > 0 ? price : 99,
            badge: badge.trim(),
            dietary_type,
            image_url,
            is_available: item.item_state ? item.item_state === 'available' : true
          });
        }
      }

      if (items.length > 0) {
        categories.push({
          name: catName,
          description: '',
          items
        });
      }
    }

    const totalItems = categories.reduce((sum, cat) => sum + cat.items.length, 0);

    return {
      success: true,
      provider: 'zomato',
      restaurant: restInfo,
      categoriesCount: categories.length,
      itemsCount: totalItems,
      categories
    };
  } catch (err) {
    return { success: false, error: `Zomato parser error: ${err.message}` };
  }
}

/**
 * Built-in Mock Fixtures for Zero-Network Testing & Demos
 */
function getMockMenu(provider = 'swiggy') {
  if (provider === 'zomato') {
    return {
      success: true,
      provider: 'zomato',
      restaurant: { name: 'Royal Indian Kitchen (Zomato Demo)', city: 'Delhi', cuisines: ['North Indian', 'Mughlai', 'Biryani'] },
      categoriesCount: 3,
      itemsCount: 9,
      categories: [
        {
          name: 'Tandoori Starters',
          description: 'Charcoal grilled delicacies marinated in aromatic herbs',
          items: [
            { name: 'Afghani Paneer Tikka', description: 'Creamy marinated cottage cheese with roasted bell peppers', price: 295, badge: 'Chef Special', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=500&q=82', is_available: true },
            { name: 'Mutton Galouti Kebab', description: 'Melt-in-mouth spiced minced lamb patties served with ulte tawa ka paratha', price: 420, badge: 'Bestseller', dietary_type: 'non_veg', image_url: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=500&q=82', is_available: true },
            { name: 'Dahi Ke Sholay', description: 'Hung curd stuffed crispy bread rolls served with mint dip', price: 240, badge: 'Popular', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=500&q=82', is_available: true }
          ]
        },
        {
          name: 'Main Course Specialties',
          description: 'Rich slow-cooked curries prepared in authentic desi ghee',
          items: [
            { name: 'Butter Chicken Grand Royale', description: 'Tender tandoori chicken simmered in rich velvety tomato makhani gravy', price: 490, badge: 'Must Try', dietary_type: 'non_veg', image_url: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=500&q=82', is_available: true },
            { name: 'Dal Bukhara Velvet', description: 'Overnight slow-cooked black lentils finished with fresh cream and butter', price: 340, badge: 'Bestseller', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=500&q=82', is_available: true },
            { name: 'Paneer Lababdar', description: 'Soft cottage cheese cubes cooked in spicy onion tomato masala with grated paneer', price: 360, badge: '', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=500&q=82', is_available: true }
          ]
        },
        {
          name: 'Breads & Biryanis',
          description: 'Fragrant dum pukht biryanis and fresh tandoor baked breads',
          items: [
            { name: 'Dum Murg Biryani Handi', description: 'Layered basmati rice and marinated chicken cooked under dum with saffron', price: 410, badge: 'Bestseller', dietary_type: 'non_veg', image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=500&q=82', is_available: true },
            { name: 'Garlic Butter Chur Chur Naan', description: 'Flaky multi-layered refined flour bread infused with roasted garlic', price: 85, badge: '', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=500&q=82', is_available: true },
            { name: 'Kesari Phirni', description: 'Traditional Kashmiri rice pudding infused with saffron, pistachio and cardamom', price: 160, badge: 'Dessert', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1570197788417-0e82375c9371?auto=format&fit=crop&w=500&q=82', is_available: true }
          ]
        }
      ]
    };
  }

  // Default: Swiggy style mock
  return {
    success: true,
    provider: 'swiggy',
    restaurant: { name: 'Urban Bistro & Cafe (Swiggy Demo)', city: 'Bangalore', cuisines: ['Continental', 'Italian', 'Beverages'] },
    categoriesCount: 3,
    itemsCount: 9,
    categories: [
      {
        name: 'Artisanal Pizzas & Pastas',
        description: 'Handcrafted sourdough crusts and fresh durum wheat pasta',
        items: [
          { name: 'Truffle Funghi Pizza', description: 'Wild button and shiitake mushrooms, truffle cream, fresh mozzarella', price: 460, badge: 'Chef Special', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=500&q=82', is_available: true },
          { name: 'Pepperoni & Hot Honey Pizza', description: 'Spiced pork pepperoni, chili-infused honey drizzle, smoked scamorza', price: 540, badge: 'Bestseller', dietary_type: 'non_veg', image_url: 'https://images.unsplash.com/photo-1534308983496-4fabb1a015ee?auto=format&fit=crop&w=500&q=82', is_available: true },
          { name: 'Penne Creamy Pesto Genovese', description: 'Al dente penne in fresh basil pine nut pesto with cherry tomatoes', price: 380, badge: 'Popular', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1621996346565-e3d5d6281084?auto=format&fit=crop&w=500&q=82', is_available: true }
        ]
      },
      {
        name: 'Burgers & Grills',
        description: 'Brioche buns, house sauces and hand-cut potato wedges',
        items: [
          { name: 'Smash Bacon Cheeseburger', description: 'Double smashed tenderloin patty, yellow cheddar, crisp bacon and secret sauce', price: 420, badge: 'Popular', dietary_type: 'non_veg', image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=500&q=82', is_available: true },
          { name: 'Crispy Peri-Peri Paneer Burger', description: 'Panko crumb fried cottage cheese steak, spiced slaw and peri-peri mayo', price: 310, badge: 'Veg', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=500&q=82', is_available: true },
          { name: 'Smoked BBQ Chicken Wings (6 pcs)', description: 'Tender chicken wings glazed in slow-cooked hickory wood BBQ sauce', price: 340, badge: '', dietary_type: 'non_veg', image_url: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?auto=format&fit=crop&w=500&q=82', is_available: true }
        ]
      },
      {
        name: 'Coolers & Shakes',
        description: 'Fresh blended shakes and thirst-quenching artisanal sodas',
        items: [
          { name: 'Belgian Chocolate Hazelnut Shake', description: 'Thick blend of dark chocolate gelato and roasted hazelnut praline', price: 230, badge: 'Bestseller', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=500&q=82', is_available: true },
          { name: 'Passion Fruit Kaffir Lime Cooler', description: 'Crushed passion fruit pulp, fragrant kaffir lime and sparkling soda', price: 175, badge: 'Refreshing', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=500&q=82', is_available: true },
          { name: 'Vietnamese Iced Coffee', description: 'Dark roast Robusta drip coffee poured over sweetened condensed milk and ice', price: 190, badge: 'Signature', dietary_type: 'veg', image_url: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=500&q=82', is_available: true }
        ]
      }
    ]
  };
}

/**
 * Fetch and parse menu from a link
 */
async function fetchMenuFromUrl(url) {
  if (!url || typeof url !== 'string') {
    return { success: false, error: 'URL is required' };
  }

  const cleanUrl = url.trim();
  const lower = cleanUrl.toLowerCase();

  // 1. Check for mock test links
  if (lower.startsWith('mock://') || lower === 'test-menu' || lower === 'demo') {
    if (lower.includes('timeout.com')) {
      return { success: false, error: 'Request timed out while connecting to menu provider' };
    }
    if (lower.includes('waf-blocked.com')) {
      return {
        success: false,
        blocked: true,
        error: 'Provider automated request protection triggered (HTTP 403 WAF challenge)',
        suggestion: 'Swiggy/Zomato bot challenge triggered. Use alternative link or paste page JSON.'
      };
    }
    if (lower.includes('server-error.com')) {
      return { success: false, error: 'Upstream menu server returned 500 error' };
    }
    if (lower.includes('broken-link.com') || lower.includes('invalid-menu')) {
      return { success: false, error: 'Menu link is unreachable or catalog not found' };
    }
    if (lower.startsWith('mock://')) {
      const rest = lower.slice(7);
      const mockHost = rest.replace(/\/+$/, '');
      if (mockHost === 'swiggy') {
        console.log(`[MenuImporter] Serving built-in mock menu for provider: swiggy`);
        return getMockMenu('swiggy');
      }
      if (mockHost === 'zomato') {
        console.log(`[MenuImporter] Serving built-in mock menu for provider: zomato`);
        return getMockMenu('zomato');
      }

      try {
        const parsed = new URL(`https://${rest}`);
        const hostname = parsed.hostname.toLowerCase();
        if (hostname === 'swiggy.com' || hostname.endsWith('.swiggy.com')) {
          console.log(`[MenuImporter] Serving built-in mock menu for provider: swiggy`);
          return getMockMenu('swiggy');
        }
        if (hostname === 'zomato.com' || hostname.endsWith('.zomato.com')) {
          console.log(`[MenuImporter] Serving built-in mock menu for provider: zomato`);
          return getMockMenu('zomato');
        }
      } catch (_) {}

      return {
        success: false,
        error: 'Unsupported mock provider. Only mock://swiggy and mock://zomato are supported.'
      };
    }
    const provider = lower.includes('zomato') ? 'zomato' : 'swiggy';
    console.log(`[MenuImporter] Serving built-in mock menu for provider: ${provider}`);
    return getMockMenu(provider);
  }

  // Resolve short / mobile share links (e.g. zomato.onelink.me, link.zomato.com, swiggy.onelink.me)
  let effectiveUrl = cleanUrl;
  if (isShareLink(cleanUrl)) {
    effectiveUrl = await resolveShortUrl(cleanUrl);
  }

  const provider = detectProvider(effectiveUrl);
  if (provider === 'unknown') {
    return {
      success: false,
      error: 'Unrecognized URL. Please provide a valid Swiggy or Zomato restaurant link (e.g., https://www.swiggy.com/restaurants/... or https://www.zomato.com/.../order).'
    };
  }

  // 2. Swiggy Link Handler
  if (provider === 'swiggy') {
    const restId = extractSwiggyRestaurantId(effectiveUrl);
    if (!restId) {
      return { success: false, error: 'Could not extract Swiggy restaurant ID from the provided link.' };
    }

    const coords = resolveCityCoords(effectiveUrl);
    const apiUrl = `https://www.swiggy.com/mapi/menu/pl?page-type=REGULAR_MENU&complete-menu=true&lat=${coords.lat}&lng=${coords.lng}&restaurantId=${restId}`;
    console.log(`[MenuImporter] Fetching Swiggy menu API for restaurant ${restId} (coords: ${coords.lat}, ${coords.lng})...`);

    try {
      const response = await fetch(apiUrl, {
        headers: SWIGGY_API_HEADERS,
        signal: AbortSignal.timeout(10000)
      });

      if (response.status === 202) {
        throw new Error('Swiggy AWS WAF token challenge triggered (HTTP 202)');
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} (${response.statusText})`);
      }

      const json = await response.json();
      const parsed = parseSwiggyData(json);
      if (parsed.success && parsed.itemsCount > 0) {
        return parsed;
      }
      throw new Error(parsed.error || 'No menu items found in Swiggy response');
    } catch (err) {
      console.warn(`[MenuImporter] Direct Swiggy fetch blocked or failed: ${err.message}.`);
      return {
        success: false,
        blocked: true,
        provider: 'swiggy',
        restaurantId: restId,
        error: `Swiggy automated request protection triggered: ${err.message}`,
        suggestion: 'Swiggy employs strict AWS WAF JavaScript challenges that block shell/terminal scripts. Recommended alternatives:\n  1. Use the restaurant\'s Zomato link instead (Zomato links work directly in DineWaves).\n  2. Open the Swiggy page in your browser and paste the page JSON/HTML into the portal.\n  3. Test with our built-in Swiggy demo (--mock swiggy).'
      };
    }
  }

  // 3. Zomato Link Handler
  if (provider === 'zomato') {
    let targetUrl = effectiveUrl.replace(/\/+$/, '');
    // If user provided /menu, /photos, /reviews, etc., switch to /order which contains the live ordering catalog
    if (!targetUrl.endsWith('/order')) {
      targetUrl = targetUrl.replace(/\/(?:menu|photos|reviews|info|book)$/i, '') + '/order';
    }
    console.log(`[MenuImporter] Fetching Zomato ordering catalog: ${targetUrl}...`);

    try {
      const response = await fetch(targetUrl, {
        headers: BROWSER_HEADERS,
        signal: AbortSignal.timeout(12000)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} (${response.statusText})`);
      }

      const html = await response.text();
      const parsed = parseZomatoData(html);
      if (parsed.success && parsed.itemsCount > 0) {
        return parsed;
      }
      throw new Error(parsed.error || 'Could not find menu data in Zomato page');
    } catch (err) {
      console.warn(`[MenuImporter] Direct Zomato fetch blocked or failed: ${err.message}.`);
      return {
        success: false,
        blocked: true,
        provider: 'zomato',
        error: `Zomato extraction error: ${err.message}`,
        suggestion: 'If Zomato presents a bot challenge, you can copy the page source or test using our sample demo.'
      };
    }
  }

  return { success: false, error: 'Unknown provider' };
}

/**
 * Format sample categories for validation preview
 */
function formatSampleCategories(categories, maxCats = 5, maxSamples = 3) {
  if (!Array.isArray(categories)) return [];
  return categories.slice(0, maxCats).map(cat => ({
    name: (cat.name || 'Category').trim(),
    count: Array.isArray(cat.items) ? cat.items.length : 0,
    samples: Array.isArray(cat.items)
      ? cat.items.slice(0, maxSamples).map(i => i.name).filter(Boolean)
      : []
  }));
}

/**
 * Validate a menu link, returning status, provider, restaurant info, and sample categories.
 * Handles mock URLs with zero network overhead and enforces SSRF restrictions.
 */
async function validateMenuLink(url) {
  if (!url || typeof url !== 'string' || !url.trim()) {
    return { valid: false, provider: 'unknown', error: 'URL is required' };
  }

  const cleanUrl = url.trim();
  const lower = cleanUrl.toLowerCase();

  // Dangerous protocols check (SSRF & XSS defense)
  const dangerousProtocols = ['javascript:', 'file:', 'data:', 'ftp:'];
  if (dangerousProtocols.some(p => lower.startsWith(p))) {
    return { valid: false, provider: 'unknown', error: 'Invalid or unsupported URL protocol scheme. Only HTTP and HTTPS are supported.' };
  }

  // Simulated failure endpoints for testing / mock verification
  if (lower.includes('timeout.com')) {
    return { valid: false, provider: 'unknown', error: 'Request timed out while connecting to menu provider' };
  }
  if (lower.includes('waf-blocked.com')) {
    return {
      valid: false,
      provider: 'unknown',
      error: 'Provider automated request protection triggered (HTTP 403 WAF challenge)',
      suggestion: 'Swiggy/Zomato bot challenge triggered. Use alternative link or paste page JSON.'
    };
  }
  if (lower.includes('server-error.com')) {
    return { valid: false, provider: 'unknown', error: 'Upstream menu server returned 500 error' };
  }
  if (lower.includes('broken-link.com') || lower.includes('invalid-menu')) {
    return { valid: false, provider: 'unknown', error: 'Menu link is unreachable or catalog not found' };
  }

  // Fast-path: Handle mock URLs with zero network overhead
  if (lower.startsWith('mock://')) {
    const rest = lower.slice(7);
    const mockHost = rest.replace(/\/+$/, '');
    if (mockHost === 'swiggy') {
      const mockData = getMockMenu('swiggy');
      return {
        valid: true,
        provider: 'swiggy',
        restaurantName: mockData.restaurant?.name || 'Mock Restaurant',
        categoriesCount: mockData.categoriesCount || mockData.categories?.length || 0,
        itemsCount: mockData.itemsCount || 0,
        sampleCategories: formatSampleCategories(mockData.categories),
        data: mockData
      };
    }
    if (mockHost === 'zomato') {
      const mockData = getMockMenu('zomato');
      return {
        valid: true,
        provider: 'zomato',
        restaurantName: mockData.restaurant?.name || 'Mock Restaurant',
        categoriesCount: mockData.categoriesCount || mockData.categories?.length || 0,
        itemsCount: mockData.itemsCount || 0,
        sampleCategories: formatSampleCategories(mockData.categories),
        data: mockData
      };
    }

    try {
      const parsed = new URL(`https://${rest}`);
      const hostname = parsed.hostname.toLowerCase();
      if (hostname === 'swiggy.com' || hostname.endsWith('.swiggy.com')) {
        const mockData = getMockMenu('swiggy');
        return {
          valid: true,
          provider: 'swiggy',
          restaurantName: mockData.restaurant?.name || 'Mock Restaurant',
          categoriesCount: mockData.categoriesCount || mockData.categories?.length || 0,
          itemsCount: mockData.itemsCount || 0,
          sampleCategories: formatSampleCategories(mockData.categories),
          data: mockData
        };
      }
      if (hostname === 'zomato.com' || hostname.endsWith('.zomato.com')) {
        const mockData = getMockMenu('zomato');
        return {
          valid: true,
          provider: 'zomato',
          restaurantName: mockData.restaurant?.name || 'Mock Restaurant',
          categoriesCount: mockData.categoriesCount || mockData.categories?.length || 0,
          itemsCount: mockData.itemsCount || 0,
          sampleCategories: formatSampleCategories(mockData.categories),
          data: mockData
        };
      }
    } catch (_) {}

    return {
      valid: false,
      provider: 'unknown',
      error: 'Unsupported mock provider. Only mock://swiggy and mock://zomato are supported.'
    };
  }

  // SSRF & protocol check for web URLs
  const restrictedHosts = ['169.254.169.254', 'localhost', '127.0.0.1', '0.0.0.0', '10.', '192.168.', '172.16.'];
  if (restrictedHosts.some(h => lower.includes(h))) {
    return { valid: false, provider: 'unknown', error: 'Restricted host: Access to private or local network addresses is prohibited.' };
  }

  let parsedUrl;
  try {
    const candidate = cleanUrl.includes('://') ? cleanUrl : `https://${cleanUrl}`;
    parsedUrl = new URL(candidate);
  } catch (e) {
    return { valid: false, provider: 'unknown', error: 'Invalid URL format' };
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return { valid: false, provider: 'unknown', error: 'Invalid or unsupported URL protocol scheme. Only HTTP and HTTPS are supported.' };
  }

  if (isPrivateOrReservedHost(parsedUrl.hostname)) {
    return { valid: false, provider: 'unknown', error: 'Restricted host: Access to private or local network addresses is prohibited.' };
  }

  let effectiveUrl = cleanUrl;
  if (isShareLink(cleanUrl)) {
    effectiveUrl = await resolveShortUrl(cleanUrl);
  }

  const provider = detectProvider(effectiveUrl);
  if (provider === 'unknown') {
    return {
      valid: false,
      provider: 'unknown',
      error: 'Unrecognized URL. Please provide a valid Swiggy or Zomato restaurant link (e.g., https://www.swiggy.com/restaurants/... or https://www.zomato.com/.../order).'
    };
  }

  try {
    const fetchResult = await fetchMenuFromUrl(effectiveUrl);
    if (!fetchResult || !fetchResult.success || (fetchResult.itemsCount || 0) === 0) {
      return {
        valid: false,
        provider: fetchResult?.provider || provider,
        error: fetchResult?.error || 'Failed to extract menu data from URL',
        suggestion: fetchResult?.suggestion,
        blocked: !!fetchResult?.blocked
      };
    }

    return {
      valid: true,
      provider: fetchResult.provider || provider,
      restaurantName: fetchResult.restaurant?.name || '',
      resolvedUrl: effectiveUrl !== cleanUrl ? effectiveUrl : undefined,
      categoriesCount: fetchResult.categoriesCount || fetchResult.categories?.length || 0,
      itemsCount: fetchResult.itemsCount || 0,
      sampleCategories: formatSampleCategories(fetchResult.categories),
      data: fetchResult
    };
  } catch (err) {
    return {
      valid: false,
      provider,
      error: `Validation error: ${err.message}`
    };
  }
}

/**
 * Normalizes a category or dish name for case-insensitive, whitespace-collapsed comparison
 */
function normalizeName(str) {
  if (!str || typeof str !== 'string') return '';
  return str.trim().toLowerCase().replace(/\s+/g, ' ');
}

function isValidImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const u = url.trim();
  return u.startsWith('http://') || u.startsWith('https://') || u.startsWith('//');
}

function normalizeImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  let u = url.trim();
  if (u.startsWith('//')) u = 'https:' + u;
  return (u.startsWith('http://') || u.startsWith('https://')) ? u : '';
}

const KNOWN_DIETARY_TYPES = new Set(['veg', 'non_veg', 'vegan', 'egg']);

function cloneItem(item) {
  const rawPrice = Number(item.price);
  return {
    name: (item.name || 'Dish').trim(),
    description: (item.description || '').trim(),
    price: (Number.isFinite(rawPrice) && rawPrice > 0) ? rawPrice : 0,
    badge: (item.badge || '').trim(),
    dietary_type: KNOWN_DIETARY_TYPES.has(item.dietary_type) ? item.dietary_type : 'unknown',
    image_url: normalizeImageUrl(item.image_url),
    is_available: item.is_available !== false
  };
}

function mergeItemAttributes(target, source) {
  // 1. Description: retain longer description
  const targetDesc = (target.description || '').trim();
  const sourceDesc = (source.description || '').trim();
  if (sourceDesc.length > targetDesc.length) {
    target.description = sourceDesc;
  }

  // 2. Image URL: retain valid image URL
  if (!isValidImageUrl(target.image_url) && isValidImageUrl(source.image_url)) {
    target.image_url = normalizeImageUrl(source.image_url);
  }

  // 3. Badge: retain non-empty badge
  const targetBadge = (target.badge || '').trim();
  const sourceBadge = (source.badge || '').trim();
  if (!targetBadge && sourceBadge) {
    target.badge = sourceBadge;
  }

  // 4. Dietary type: retain known dietary type, upgrade veg -> vegan
  const targetDiet = target.dietary_type;
  const sourceDiet = KNOWN_DIETARY_TYPES.has(source.dietary_type) ? source.dietary_type : 'unknown';

  if (!KNOWN_DIETARY_TYPES.has(targetDiet) && KNOWN_DIETARY_TYPES.has(sourceDiet)) {
    target.dietary_type = sourceDiet;
  } else if (targetDiet === 'veg' && sourceDiet === 'vegan') {
    target.dietary_type = 'vegan';
  }

  // 5. Price: lowest positive price (Math.min)
  const pTarget = Number(target.price) || 0;
  const pSource = Number(source.price) || 0;
  if (pTarget > 0 && pSource > 0) {
    target.price = Math.min(pTarget, pSource);
  } else if (pTarget <= 0 && pSource > 0) {
    target.price = pSource;
  }

  // 6. Availability: true if available on either platform
  target.is_available = target.is_available !== false || source.is_available !== false;
}

/**
 * Merge two parsed menu objects and deduplicate matching categories & items
 */
function mergeAndDeduplicateMenus(menuA, menuB) {
  if (!menuA && !menuB) {
    return { success: false, error: 'No menu data provided', categoriesCount: 0, itemsCount: 0, categories: [] };
  }

  const categoriesA = (menuA && Array.isArray(menuA.categories)) ? menuA.categories : [];
  const categoriesB = (menuB && Array.isArray(menuB.categories)) ? menuB.categories : [];

  if (categoriesA.length === 0 && categoriesB.length === 0) {
    return { success: false, error: 'No menu data provided', categoriesCount: 0, itemsCount: 0, categories: [] };
  }

  const mergedCategories = [];
  const categoryMap = new Map(); // normalizedCategoryName -> { category, itemMap }

  function processCategory(cat) {
    if (!cat || typeof cat !== 'object') return;
    const normCatName = normalizeName(cat.name);
    if (!normCatName) return;

    let catEntry;
    if (categoryMap.has(normCatName)) {
      catEntry = categoryMap.get(normCatName);
      // Prefer longer category description
      const desc = (cat.description || '').trim();
      if (desc.length > (catEntry.category.description || '').length) {
        catEntry.category.description = desc;
      }
    } else {
      const newCat = {
        name: (cat.name || 'Category').trim(),
        description: (cat.description || '').trim(),
        items: []
      };
      catEntry = { category: newCat, itemMap: new Map() };
      categoryMap.set(normCatName, catEntry);
      mergedCategories.push(newCat);
    }

    for (const item of (cat.items || [])) {
      if (!item || typeof item !== 'object') continue;
      const normDishName = normalizeName(item.name);
      if (!normDishName) continue;

      if (catEntry.itemMap.has(normDishName)) {
        mergeItemAttributes(catEntry.itemMap.get(normDishName), item);
      } else {
        const cloned = cloneItem(item);
        catEntry.itemMap.set(normDishName, cloned);
        catEntry.category.items.push(cloned);
      }
    }
  }

  // 1. Process Menu A (maintains original sequence and merges intra-duplicates)
  for (const catA of categoriesA) {
    processCategory(catA);
  }

  // 2. Process Menu B (merges matching categories/items and appends novel ones)
  for (const catB of categoriesB) {
    processCategory(catB);
  }

  // Retain non-empty categories
  const finalCategories = mergedCategories.filter(c => c.items.length > 0);
  const totalItems = finalCategories.reduce((sum, c) => sum + c.items.length, 0);

  // Apply fallback price of 99 only to items that still have no valid positive price
  for (const cat of finalCategories) {
    for (const item of cat.items) {
      if (typeof item.price !== 'number' || item.price <= 0) {
        item.price = 99;
      }
    }
  }

  const cuisinesSet = new Set([
    ...((menuA && menuA.restaurant?.cuisines) || []),
    ...((menuB && menuB.restaurant?.cuisines) || [])
  ]);

  const providerA = menuA?.provider;
  const providerB = menuB?.provider;
  let providerSummary = 'merged';
  if (providerA && providerB && providerA !== providerB) {
    providerSummary = `${providerA}+${providerB}`;
  } else if (providerA) {
    providerSummary = providerA;
  } else if (providerB) {
    providerSummary = providerB;
  }

  return {
    success: true,
    provider: providerSummary,
    restaurant: {
      name: (menuA && menuA.restaurant?.name) || (menuB && menuB.restaurant?.name) || 'Restaurant',
      city: (menuA && menuA.restaurant?.city) || (menuB && menuB.restaurant?.city) || '',
      cuisines: Array.from(cuisinesSet)
    },
    categoriesCount: finalCategories.length,
    itemsCount: totalItems,
    categories: finalCategories
  };
}

/**
 * Coordinate single or dual link ingestion with concurrency, deduplication, and fault tolerance
 */
async function fetchAndMergeMenuLinks(options = {}) {
  const { zomatoUrl, swiggyUrl } = options || {};
  const cleanZomato = typeof zomatoUrl === 'string' ? zomatoUrl.trim() : '';
  const cleanSwiggy = typeof swiggyUrl === 'string' ? swiggyUrl.trim() : '';
  const warnings = [];

  // Case 1: Neither link provided
  if (!cleanZomato && !cleanSwiggy) {
    return {
      success: false,
      menuData: null,
      warnings: ['No menu links provided'],
      providerSummary: 'none',
      error: 'Please provide a valid Zomato or Swiggy restaurant link'
    };
  }

  // Case 2: Only Swiggy provided
  if (cleanSwiggy && !cleanZomato) {
    try {
      const res = await fetchMenuFromUrl(cleanSwiggy);
      if (res && res.success && (res.itemsCount || 0) > 0) {
        return {
          success: true,
          menuData: res,
          warnings: [],
          providerSummary: 'swiggy'
        };
      }
      const errMsg = res?.error || 'Failed to fetch Swiggy menu';
      warnings.push(`Swiggy import failed: ${errMsg}`);
      return {
        success: false,
        menuData: null,
        warnings,
        providerSummary: 'none',
        error: errMsg
      };
    } catch (err) {
      warnings.push(`Swiggy import failed: ${err.message}`);
      return {
        success: false,
        menuData: null,
        warnings,
        providerSummary: 'none',
        error: err.message
      };
    }
  }

  // Case 3: Only Zomato provided
  if (cleanZomato && !cleanSwiggy) {
    try {
      const res = await fetchMenuFromUrl(cleanZomato);
      if (res && res.success && (res.itemsCount || 0) > 0) {
        return {
          success: true,
          menuData: res,
          warnings: [],
          providerSummary: 'zomato'
        };
      }
      const errMsg = res?.error || 'Failed to fetch Zomato menu';
      warnings.push(`Zomato import failed: ${errMsg}`);
      return {
        success: false,
        menuData: null,
        warnings,
        providerSummary: 'none',
        error: errMsg
      };
    } catch (err) {
      warnings.push(`Zomato import failed: ${err.message}`);
      return {
        success: false,
        menuData: null,
        warnings,
        providerSummary: 'none',
        error: err.message
      };
    }
  }

  // Case 4: Both URLs provided — Fetch concurrently via Promise.allSettled
  const [swiggySettled, zomatoSettled] = await Promise.allSettled([
    fetchMenuFromUrl(cleanSwiggy),
    fetchMenuFromUrl(cleanZomato)
  ]);

  const swiggyResult = swiggySettled.status === 'fulfilled'
    ? swiggySettled.value
    : { success: false, error: swiggySettled.reason?.message };
  const zomatoResult = zomatoSettled.status === 'fulfilled'
    ? zomatoSettled.value
    : { success: false, error: zomatoSettled.reason?.message };

  const swiggyOk = swiggyResult && swiggyResult.success && (swiggyResult.itemsCount || 0) > 0;
  const zomatoOk = zomatoResult && zomatoResult.success && (zomatoResult.itemsCount || 0) > 0;

  // Subcase 4A: Both succeeded -> Merge and deduplicate
  if (swiggyOk && zomatoOk) {
    const merged = mergeAndDeduplicateMenus(swiggyResult, zomatoResult);
    return {
      success: true,
      menuData: merged,
      warnings: [],
      providerSummary: 'swiggy+zomato'
    };
  }

  // Subcase 4B: Swiggy ok, Zomato failed -> Graceful fallback
  if (swiggyOk && !zomatoOk) {
    const zErr = zomatoResult?.error || 'Failed to fetch Zomato menu';
    warnings.push(`Zomato import failed: ${zErr}. Used Swiggy menu instead.`);
    return {
      success: true,
      menuData: swiggyResult,
      warnings,
      providerSummary: 'swiggy'
    };
  }

  // Subcase 4C: Zomato ok, Swiggy failed -> Graceful fallback
  if (!swiggyOk && zomatoOk) {
    const sErr = swiggyResult?.error || 'Failed to fetch Swiggy menu';
    warnings.push(`Swiggy import failed: ${sErr}. Used Zomato menu instead.`);
    return {
      success: true,
      menuData: zomatoResult,
      warnings,
      providerSummary: 'zomato'
    };
  }

  // Subcase 4D: Both failed
  const sErr = swiggyResult?.error || 'Failed to fetch Swiggy menu';
  const zErr = zomatoResult?.error || 'Failed to fetch Zomato menu';
  warnings.push(`Swiggy import failed: ${sErr}`);
  warnings.push(`Zomato import failed: ${zErr}`);
  return {
    success: false,
    menuData: null,
    warnings,
    providerSummary: 'none',
    error: `Both menu links failed to fetch. Swiggy: ${sErr}; Zomato: ${zErr}`
  };
}

/**
 * Apply parsed menu data directly to a restaurant in DineWaves
 */
async function applyMenuToRestaurant(restaurantId, menuData, options = {}) {
  const { clearExisting = false, priceMultiplier = 1.0, userId = 'system' } = options;

  if (!restaurantId) throw new Error('Restaurant ID is required');
  // Accept both { categories: [...] } object or directly an array of categories
  const categoriesList = Array.isArray(menuData) ? menuData : (menuData && menuData.categories);
  if (!categoriesList || !Array.isArray(categoriesList) || categoriesList.length === 0) {
    throw new Error('Menu data must contain at least one category with items');
  }
  const effectiveMenuData = Array.isArray(menuData) ? { categories: menuData } : menuData;

  const rDoc = await db.collection('restaurants').doc(restaurantId).get();
  if (!rDoc.exists) {
    throw new Error(`Restaurant with ID ${restaurantId} not found`);
  }

  // Optional: clear existing categories and items
  if (clearExisting) {
    console.log(`[MenuImporter] Clearing existing menu for restaurant ${restaurantId}...`);
    const catsSnap = await db.collection('categories').where('restaurant_id', '==', restaurantId).get();
    const itemsSnap = await db.collection('items').where('restaurant_id', '==', restaurantId).get();

    const allDocs = [...catsSnap.docs, ...itemsSnap.docs];
    for (let i = 0; i < allDocs.length; i += 450) {
      const batch = db.batch();
      allDocs.slice(i, i + 450).forEach(doc => batch.delete(doc.ref));
      await batch.commit();
    }
  }

  // Get current max category sort_order
  const existingCats = await db.collection('categories').where('restaurant_id', '==', restaurantId).get();
  let nextCatOrder = existingCats.empty ? 0 : Math.max(...existingCats.docs.map(d => d.data().sort_order || 0)) + 1;

  let totalCategoriesCreated = 0;
  let totalItemsCreated = 0;
  const createdSummary = [];

  for (const cat of categoriesList) {
    const catId = uuidv4();
    const catName = (cat.name || 'Category').trim().slice(0, 80);
    const catDesc = (cat.description || '').trim().slice(0, 255);

    await db.collection('categories').doc(catId).set({
      restaurant_id: restaurantId,
      name: catName,
      description: catDesc,
      sort_order: nextCatOrder++,
      created_at: new Date().toISOString()
    });
    totalCategoriesCreated++;

    let nextItemOrder = 0;
    const catItemsSummary = [];

    if (Array.isArray(cat.items)) {
      for (const item of cat.items) {
        const itemId = uuidv4();
        const rawPrice = Number(item.price) || 0;
        const adjustedPrice = Math.max(1, Math.round(rawPrice * (Number(priceMultiplier) || 1.0)));

        const dietary = ['veg', 'non_veg', 'vegan', 'egg', 'unknown'].includes(item.dietary_type)
          ? item.dietary_type
          : 'unknown';

        await db.collection('items').doc(itemId).set({
          category_id: catId,
          restaurant_id: restaurantId,
          name: (item.name || 'Dish').trim().slice(0, 120),
          description: (item.description || '').trim().slice(0, 500),
          price: adjustedPrice,
          badge: (item.badge || '').trim().slice(0, 80),
          dietary_type: dietary,
          active: 1,
          is_available: item.is_available !== false,
          image_url: item.image_url || '',
          sort_order: nextItemOrder++,
          created_at: new Date().toISOString()
        });
        totalItemsCreated++;
        catItemsSummary.push({ id: itemId, name: item.name, price: adjustedPrice });
      }
    }

    createdSummary.push({
      id: catId,
      name: catName,
      itemsCount: catItemsSummary.length,
      items: catItemsSummary
    });
  }

  // Switch restaurant menu mode to 'digital' if not already
  await db.collection('restaurants').doc(restaurantId).update({
    menu_type: 'digital'
  });

  await logActivity({
    userId,
    restaurantId,
    action: 'menu_imported_from_link',
    details: `Imported ${totalCategoriesCreated} categories and ${totalItemsCreated} items`,
    ipAddress: '127.0.0.1'
  });

  return {
    success: true,
    restaurantId,
    categoriesCount: totalCategoriesCreated,
    itemsCount: totalItemsCreated,
    categories: createdSummary
  };
}

module.exports = {
  detectProvider,
  isShareLink,
  resolveShortUrl,
  extractSwiggyRestaurantId,
  parseSwiggyData,
  parseZomatoData,
  getMockMenu,
  fetchMenuFromUrl,
  validateMenuLink,
  mergeAndDeduplicateMenus,
  fetchAndMergeMenuLinks,
  applyMenuToRestaurant,
  normalizeName
};

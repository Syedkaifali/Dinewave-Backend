require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const session = require('express-session');
const crypto = require('crypto');
const { onRequest } = require('firebase-functions/v2/https');
const { initializeDatabase, db, admin } = require('./config/db');
const useMockDB = process.env.USE_LOCAL_MOCK_DB === 'true';
let FirestoreStore;
if (!useMockDB) {
  try {
    FirestoreStore = require('@google-cloud/connect-firestore').FirestoreStore;
  } catch (e) {
    console.warn('Could not load @google-cloud/connect-firestore. Session store will fallback to MemoryStore.');
  }
}
const { isOwnerRole, isSubscriptionActive, requireSubscription } = require('./utils/subscriptionGate');

const app = express();
const PORT = process.env.PORT || 3001;

// Fail fast if critical secrets are missing
if (!process.env.SESSION_SECRET) {
  throw new Error('[STARTUP ERROR] SESSION_SECRET environment variable is required. Set it in .env or your hosting config.');
}

// Middleware
app.set('trust proxy', 1); 
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: [
        "'self'",
        "'unsafe-inline'",
        "https://cdnjs.cloudflare.com",
        "https://checkout.razorpay.com",
        "https://*.razorpay.com",
        "https://www.googletagmanager.com",
        "https://www.google-analytics.com",
        "https://ssl.google-analytics.com"
      ],
      scriptSrcElem: [
        "'self'",
        "'unsafe-inline'",
        "https://cdnjs.cloudflare.com",
        "https://checkout.razorpay.com",
        "https://*.razorpay.com",
        "https://www.googletagmanager.com",
        "https://www.google-analytics.com",
        "https://ssl.google-analytics.com"
      ],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: [
        "'self'",
        "data:",
        "https://storage.googleapis.com",
        "https://images.unsplash.com",
        "https://*.razorpay.com",
        "https://www.google-analytics.com",
        "https://www.googletagmanager.com",
        "https://*.zmtcdn.com",
        "https://*.swiggy.com",
        "https://*.cloudinary.com",
        "https://firebasestorage.googleapis.com",
        "https://lh3.googleusercontent.com"
      ],
      connectSrc: [
        "'self'",
        "https://*.razorpay.com",
        "https://api.razorpay.com",
        "https://lumberjack.razorpay.com",
        "https://ip-api.com",
        "https://ipapi.co",
        "https://www.google-analytics.com",
        "https://region1.google-analytics.com",
        "https://analytics.google.com",
        "https://stats.g.doubleclick.net"
      ],
      frameSrc: ["'self'", "https://*.razorpay.com", "https://api.razorpay.com"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'", "https://wa.me", "https://api.whatsapp.com"]
    }
  }
}));
app.use(compression());
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));
app.use(cookieParser());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again later.' }
});

// Baseline limiter applied to every request as a blanket abuse/DDoS throttle.
// Individual namespaces below add stricter, more specific limits on top of this.
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  // The Razorpay webhook is server-to-server and must never be throttled by IP.
  skip: (req) => req.path === '/api/payments/webhook',
  message: { error: 'Too many requests. Please slow down.' }
});

// Public, server-rendered menu pages hit Firestore + generate a QR on each load,
// so they are relatively expensive — throttle per-IP to prevent amplification DoS.
const menuPageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' }
});

const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' }
});

let sessionMiddleware;

app.use((req, res, next) => {
  if (!sessionMiddleware) {
    const sessionStore = !useMockDB && FirestoreStore ? new FirestoreStore({
      dataset: db,
      kind: 'user_sessions'
    }) : undefined;

    // Fail hard in production if the persistent session store could not be initialized.
    if (!useMockDB && !sessionStore) {
      throw new Error('[STARTUP ERROR] Persistent session store (@google-cloud/connect-firestore) failed to initialize. Refusing to start with an in-memory session store in production.');
    }

    sessionMiddleware = session({
      name: '__session', // Required for Firebase Hosting
      ...(sessionStore ? { store: sessionStore } : {}),
      secret: process.env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        path: '/',
        secure: !useMockDB, // Required for __session cookie on Firebase, false for local HTTP development
        // 'lax' protects against CSRF on cross-site sub-requests while still allowing
        // top-level navigations (e.g. returning from the Razorpay checkout redirect).
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      }
    });
  }
  return sessionMiddleware(req, res, next);
});

const portalIndexPath = path.join(__dirname, 'public', 'portal', 'index.html');
const portalSignupPath = path.join(__dirname, 'public', 'portal', 'signup.html');

/** True for /portal/app.js, /portal/styles.css — let express.static (or Hosting CDN) serve them */
function portalRequestIsLikelyStaticAsset(reqPath) {
  if (!reqPath.startsWith('/portal/')) return false;
  const extension = path.extname(reqPath).toLowerCase();
  return new Set(['.js', '.css', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico', '.woff', '.woff2', '.map']).has(extension);
}

/**
 * THE canonical signup URL.
 *
 * Account creation happens in exactly one place. This serves the real signup
 * page for the clean `/portal/signup` path (previously only
 * `/portal/signup.html` worked, and the extensionless form fell through to
 * portalSpaGate, which served the SPA shell — i.e. a sign-in box — so any
 * link without the `.html` quietly sent prospects to the wrong screen).
 *
 * `/portal/signup.html` is 301'd here so there is a single indexable URL and
 * analytics don't split the funnel across two paths.
 */
app.get('/portal/signup.html', (req, res) => {
  const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
  res.redirect(301, '/portal/signup' + qs);
});

app.get('/portal/signup', (req, res) => {
  // An already-signed-in user has no business on the signup form.
  if (req.session && req.session.userId) return res.redirect(302, '/portal');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  return res.sendFile(portalSignupPath);
});

/**
 * Firebase Hosting sends /portal and /portal/** to this function (not the static index bypass).
 * Enforce subscription for owners before serving the SPA shell; anonymous users still get the app (login UI).
 */
async function portalSpaGate(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const p = req.path;
  if (p !== '/portal' && p !== '/portal/') {
    if (!p.startsWith('/portal/')) return next();
    // Short-circuit for static assets — no Firestore lookup needed
    if (portalRequestIsLikelyStaticAsset(p)) return next();
  }
  try {
    // Only hit Firestore if the user has a session (they're logged in)
    if (req.session && req.session.userId) {
      const userSnap = await db.collection('users').doc(req.session.userId).get();
      if (userSnap.exists && userSnap.data().active) {
        const u = userSnap.data();
        // Pass full user object so expiry date is also checked
        if (isOwnerRole(u.role) && !isSubscriptionActive(u)) {
          const pay = req.query && String(req.query.payment || '');
          if (pay !== 'required') {
            return res.redirect(302, '/portal?payment=required');
          }
        }
      }
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    return res.sendFile(portalIndexPath, (err) => {
      if (err) next(err);
    });
  } catch (err) {
    next(err);
  }
}

app.use(portalSpaGate);

// Serve static files (after /portal HTML gate so /portal is not swallowed by public/portal/index.html alone)
app.use(express.static(path.join(__dirname, 'public')));

// NOTE: /api/uploads/:filename route removed.
// All uploads now go to Firebase Storage and are served directly from
// https://storage.googleapis.com/ — no server-side file serving needed.


// Routes
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const restaurantRoutes = require('./routes/restaurant');
const menuRoutes = require('./routes/menu');
const paymentRoutes = require('./routes/payment');
const cronRoutes = require('./routes/cron');
const teamRoutes = require('./routes/team');
const tableOrderingRoutes = require('./routes/tableOrdering');
const samplePreviewRoutes = require('./routes/samplePreviews');
const menuLinkImporter = require('./utils/menuLinkImporter');

const subGate = requireSubscription(db);

// Blanket baseline throttle across the whole app (webhook is skipped inside the limiter).
app.use(globalLimiter);

app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
app.use(['/api/admin', '/api/restaurants'], writeLimiter);

// Public, unauthenticated endpoints (customer ordering + payment creation) — throttle abuse
const publicActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' }
});
app.post('/api/orders', publicActionLimiter);
app.use('/api/payments/create-order', publicActionLimiter);
app.use('/api/payments/create', publicActionLimiter);
app.post('/api/demo-requests', publicActionLimiter, async (req, res) => {
  try {
    const clean = (value, max) => String(value || '').trim().slice(0, max);
    const name = clean(req.body.name, 100);
    const email = clean(req.body.email, 160).toLowerCase();
    const countryCode = clean(req.body.countryCode, 8);
    const phone = clean(req.body.phone, 24).replace(/[^0-9]/g, '');
    const city = clean(req.body.city, 100);
    const restaurantName = clean(req.body.restaurantName, 160);
    const website = clean(req.body.website, 160);

    if (website) return res.status(201).json({ success: true });
    if (!name || !email || !phone || !city || !restaurantName) {
      return res.status(400).json({ error: 'Please complete all required fields.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!/^\+\d{1,4}$/.test(countryCode) || phone.length < 6 || phone.length > 15) {
      return res.status(400).json({ error: 'Please enter a valid phone number.' });
    }

    await db.collection('demo_requests').add({
      name,
      email,
      country_code: countryCode,
      phone,
      city,
      restaurant_name: restaurantName,
      source: 'homepage',
      status: 'new',
      created_at: admin.firestore.Timestamp.now()
    });
    return res.status(201).json({ success: true, message: 'Your demo request has been received.' });
  } catch (err) {
    console.error('Demo request error:', err.message);
    return res.status(500).json({ error: 'Unable to save your request right now.' });
  }
});

app.use('/api/auth', authRoutes);

// Subscription gate — owner-facing namespaces (public GET .../menu exempt inside gate)
app.use('/api/restaurants', subGate, restaurantRoutes);
app.use('/api/team', subGate, teamRoutes);

app.use('/api/admin', adminRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/cron', cronRoutes);
app.use('/api/sample-previews', samplePreviewRoutes);
app.use('/api/integrations', require('./routes/integrations'));
app.post('/api/menu-links/validate', async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url || typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ valid: false, error: 'URL is required', message: 'Please provide a Swiggy or Zomato restaurant link.' });
    }
    const result = await menuLinkImporter.validateMenuLink(url.trim());
    return res.json(result);
  } catch (err) {
    return res.status(200).json({ valid: false, error: err.message, message: 'Could not validate the link. You can still continue.' });
  }
});
app.get('/api/pricing', (req, res) => res.json(require('./utils/pricing').getAllPricing()));
app.use('/api/menu', menuPageLimiter, menuRoutes);
app.use('/menu', menuPageLimiter, menuRoutes);
app.use('/sample', menuPageLimiter, menuRoutes);
app.use('/api', tableOrderingRoutes);

const marketingPages = new Set([
  'features', 'pricing', 'international', 'faq', 'about', 'contact', 'partners', 'resources',
  'bangalore', 'mumbai', 'delhi', 'chennai', 'hyderabad', 'pune',
  'privacy', 'terms', 'refund-cancellation',
  'status', 'security'
]);

app.get('/:marketingPage', (req, res, next) => {
  const { marketingPage } = req.params;
  if (!marketingPages.has(marketingPage)) return next();
  return res.sendFile(path.join(__dirname, 'public', `${marketingPage}.html`));
});

app.get('/blog/author/:slug', (req, res, next) => {
  if (!/^[a-z0-9-]+$/i.test(req.params.slug)) return next();
  return res.sendFile(path.join(__dirname, 'public', 'blog', 'author', `${req.params.slug}.html`), (err) => {
    if (err) next(err);
  });
});

app.get('/blog/:slug', (req, res, next) => {
  if (!/^[a-z0-9-]+$/i.test(req.params.slug)) return next();
  return res.sendFile(path.join(__dirname, 'public', 'blog', `${req.params.slug}.html`), (err) => {
    if (err) next(err);
  });
});

// Serve index.html for landing page
app.get('/', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Route every dashboard shell request through the subscription-aware portal gate.
app.get('/dashboard', (req, res) => {
  res.redirect(302, '/portal');
});

// Seeding route for Firestore — PROTECTED: super_admin only AND requires ENABLE_SEED_DB=true.
// This route WIPES users/restaurants/categories/items, so it must be explicitly enabled
// (e.g. only in a controlled staging/bootstrap environment) and never left on in production.
const { requireAuth } = require('./middleware/auth');
const SAMPLE_THEMES = new Set(['classic', 'dark', 'minimal', 'rustic', 'advanced', 'modern-dark', 'vintage-sage', 'premium-card', 'luxury-cream', 'white-glass', 'sunset-blush', 'imperial-onyx', 'arabian-nights', 'cafe-bistro', 'coastal-resort', 'grand-hotel', 'tokyo-izakaya', 'french-patisserie', 'aurora-glass', 'gallery-grid', 'bento-mosaic', 'magazine-spread', 'bistro-bookfold', 'elegant-noir-bookfold', 'warm-cream-bookfold', 'street-food-pop', 'classic-arched']);
const SAMPLE_VENUES = new Set(['cafe', 'restaurant', 'hotel', 'bar', 'casual']);

app.get('/sample-studio', requireAuth('super_admin'), (req, res) => {
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DineWaves Sample Studio</title><style>*{box-sizing:border-box}body{margin:0;background:#f7f8fa;color:#172033;font:15px/1.5 system-ui,sans-serif}.shell{width:min(960px,calc(100% - 32px));margin:40px auto}.head{display:flex;justify-content:space-between;gap:20px;align-items:center;margin-bottom:24px}.head h1{margin:0;font:700 36px/1.1 Georgia,serif}.head p{margin:8px 0 0;color:#64748b}.card{background:#fff;border:1px solid #dbe2ea;border-radius:20px;padding:24px;box-shadow:0 20px 50px -38px #0f172a}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}label{display:flex;flex-direction:column;gap:6px;font-weight:700;font-size:13px}input,select{height:48px;border:1px solid #cbd5e1;border-radius:10px;padding:0 12px;font-size:16px;background:#f8fafc}input:focus,select:focus{outline:3px solid rgba(166,41,0,.12);border-color:#a62900}.wide{grid-column:1/-1}button{min-height:48px;border:0;border-radius:10px;padding:0 18px;background:#a62900;color:#fff;font-weight:800;cursor:pointer}.result{margin-top:18px;padding:16px;border-radius:12px;background:#f1f5f9;display:none}.result a{color:#a62900;font-weight:800;word-break:break-all}.samples{margin-top:24px}.sample{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #e2e8f0}.sample small{display:block;color:#64748b}.sample a{color:#a62900}.sample button{min-height:34px;background:#475569;font-size:12px}@media(max-width:640px){.grid{grid-template-columns:1fr}.wide{grid-column:auto}.head{align-items:flex-start;flex-direction:column}}</style></head><body><main class="shell"><div class="head"><div><h1>Sample Studio</h1><p>Create seven-day branded outreach previews without real accounts, restaurants, orders, or payments.</p></div><a href="/portal">Back to portal</a></div><section class="card"><form id="sample-form"><div class="grid"><label>Restaurant name<input name="restaurantName" required maxlength="120"></label><label>Venue type<select name="venue"><option value="restaurant">Restaurant</option><option value="cafe">Café</option><option value="hotel">Hotel</option><option value="bar">Bar</option><option value="casual">Casual</option></select></label><label>Theme<select name="theme">${[...SAMPLE_THEMES].map(theme => `<option value="${theme}">${theme.replace(/-/g, ' ')}</option>`).join('')}</select></label><label>Brand colour<input name="brandColor" type="color" value="#a62900"></label><label class="wide">Tagline<input name="tagline" maxlength="180" placeholder="A short message for this prospect"></label></div><p id="status" role="status"></p><button type="submit">Create 7-day sample</button></form><div id="result" class="result"></div></section><section class="card samples"><h2>Recent samples</h2><div id="sample-list">Loading…</div></section></main><script>const form=document.getElementById('sample-form'),status=document.getElementById('status'),result=document.getElementById('result'),list=document.getElementById('sample-list');async function loadSamples(){const r=await fetch('/api/sample-previews');const data=await r.json();list.innerHTML=(data.samples||[]).map(s=>'<div class="sample"><div><strong>'+escapeHtml(s.restaurant_name)+'</strong><small>'+escapeHtml(s.venue)+' · expires '+new Date(s.expires_at).toLocaleDateString()+'</small><a href="'+s.url+'" target="_blank" rel="noopener">Open sample</a></div><button type="button" data-token="'+s.token+'">Disable</button></div>').join('')||'No samples yet.'}function escapeHtml(v){const d=document.createElement('div');d.textContent=String(v||'');return d.innerHTML}form.addEventListener('submit',async e=>{e.preventDefault();status.textContent='Creating…';const body=Object.fromEntries(new FormData(form));const r=await fetch('/api/sample-previews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok){status.textContent=data.error||'Unable to create sample';return}status.textContent='Sample created.';result.style.display='block';result.innerHTML='Share this private preview:<br><a target="_blank" rel="noopener" href="'+data.url+'">'+data.url+'</a>';form.reset();loadSamples()});list.addEventListener('click',async e=>{const b=e.target.closest('button[data-token]');if(!b)return;await fetch('/api/sample-previews/'+encodeURIComponent(b.dataset.token),{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{"active":false}'});loadSamples()});loadSamples();</script></body></html>`);
});

app.post('/api/sample-previews', requireAuth('super_admin'), async (req, res) => {
  const clean = (value, max) => String(value || '').trim().slice(0, max);
  const restaurantName = clean(req.body.restaurantName, 120);
  const venue = clean(req.body.venue, 30);
  const theme = clean(req.body.theme, 60);
  const brandColor = clean(req.body.brandColor, 7);
  const tagline = clean(req.body.tagline, 180);
  if (!restaurantName || !SAMPLE_VENUES.has(venue) || !SAMPLE_THEMES.has(theme) || !/^#[0-9a-fA-F]{6}$/.test(brandColor)) return res.status(400).json({ error: 'Invalid sample details.' });
  const token = crypto.randomBytes(18).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  await db.collection('sample_previews').doc(token).set({ restaurant_name: restaurantName, venue, theme, brand_color: brandColor, tagline, active: true, created_by: req.session.userId, created_at: now.toISOString(), expires_at: expiresAt.toISOString() });
  const url = `${req.protocol}://${req.get('host')}/sample/${token}`;
  res.status(201).json({ success: true, token, url, expires_at: expiresAt.toISOString() });
});

app.get('/api/sample-previews', requireAuth('super_admin'), async (req, res) => {
  const snapshot = await db.collection('sample_previews').get();
  const samples = snapshot.docs.map(doc => ({ token: doc.id, ...doc.data(), url: `${req.protocol}://${req.get('host')}/sample/${doc.id}` })).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 100);
  res.json({ samples });
});

app.patch('/api/sample-previews/:token', requireAuth('super_admin'), async (req, res) => {
  const token = String(req.params.token || '');
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return res.status(400).json({ error: 'Invalid sample token.' });
  const ref = db.collection('sample_previews').doc(token);
  const snapshot = await ref.get();
  if (!snapshot.exists) return res.status(404).json({ error: 'Sample not found.' });

  const clean = (value, max) => String(value || '').trim().slice(0, max);
  const updates = {};
  if (req.body.restaurantName !== undefined) {
    const value = clean(req.body.restaurantName, 120);
    if (!value) return res.status(400).json({ error: 'Restaurant name is required.' });
    updates.restaurant_name = value;
  }
  if (req.body.venue !== undefined) {
    const value = clean(req.body.venue, 30);
    if (!SAMPLE_VENUES.has(value)) return res.status(400).json({ error: 'Invalid venue.' });
    updates.venue = value;
  }
  if (req.body.theme !== undefined) {
    const value = clean(req.body.theme, 60);
    if (!SAMPLE_THEMES.has(value)) return res.status(400).json({ error: 'Invalid theme.' });
    updates.theme = value;
  }
  if (req.body.brandColor !== undefined) {
    const value = clean(req.body.brandColor, 7);
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) return res.status(400).json({ error: 'Invalid brand colour.' });
    updates.brand_color = value;
  }
  if (req.body.tagline !== undefined) updates.tagline = clean(req.body.tagline, 180);
  if (req.body.active !== undefined) updates.active = req.body.active === true;
  if (req.body.expiresAt !== undefined) {
    const expiresAt = new Date(req.body.expiresAt);
    const maxExpiry = Date.now() + 90 * 24 * 60 * 60 * 1000;
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now() || expiresAt.getTime() > maxExpiry) return res.status(400).json({ error: 'Expiry must be within the next 90 days.' });
    updates.expires_at = expiresAt.toISOString();
  }
  updates.updated_at = new Date().toISOString();
  await ref.update(updates);
  res.json({ success: true, sample: { token, ...snapshot.data(), ...updates } });
});

// POST-only (never GET) so it cannot be triggered by link prefetch, browser
// history, or a crafted <img>/navigation. Still gated by super_admin + env flag.
app.post('/api/seed-db', requireAuth('super_admin'), async (req, res) => {
  if (process.env.ENABLE_SEED_DB !== 'true') {
    return res.status(403).json({ error: 'Seeding is disabled. Set ENABLE_SEED_DB=true to enable.' });
  }
  try {
    const { db } = require('./config/db');
    const bcrypt = require('bcrypt');
    const crypto = require('crypto');
    const { v4: uuidv4 } = require('uuid');

    // Generate strong, random credentials each seed instead of shipping hardcoded
    // passwords. They are returned ONCE in this response so the operator can record them.
    const genPassword = () => crypto.randomBytes(18).toString('base64url');
    const adminPassword = genPassword();
    const demoPassword = genPassword();

    // ── Clear existing data ──────────────────────────────────────
    const clearCollection = async (colName) => {
      const snap = await db.collection(colName).get();
      const batch = db.batch();
      snap.docs.forEach(d => batch.delete(d.ref));
      if (snap.docs.length > 0) await batch.commit();
    };
    await clearCollection('users');
    await clearCollection('restaurants');
    await clearCollection('categories');
    await clearCollection('items');

    // ── Super Admin ──────────────────────────────────────────────
    const adminId = uuidv4();
    await db.collection('users').doc(adminId).set({
      name: 'Admin User',
      email: 'admin@dinewaves.com',
      password_hash: await bcrypt.hash(adminPassword, 12),
      role: 'super_admin',
      active: 1,
      created_at: new Date().toISOString()
    });

    // ── Demo Restaurant & Owner ──────────────────────────────────
    const restId = uuidv4();
    const ownerId = uuidv4();
    await db.collection('users').doc(ownerId).set({
      name: 'Rahul Sharma', email: 'demo@restaurant.com',
      password_hash: await bcrypt.hash(demoPassword, 12),
      role: 'owner', restaurant_id: restId, active: 1,
      subscription_status: 'active',
      plan: 'pro',
      subscription_end_date: '2030-12-31T23:59:59.000Z',
      created_at: new Date().toISOString()
    });

    await db.collection('restaurants').doc(restId).set({
      name: 'The Golden Fork', slug: 'the-golden-fork', owner_id: ownerId,
      type: 'Fine Dining', tagline: 'Farm to table, crafted with love',
      address: 'Sector 17, Chandigarh', phone: '+91 98765 43210',
      hours: '11:00 AM – 10:00 PM', website: 'www.goldenfork.com',
      currency: '₹', brand_color: '#C8411A', theme: 'classic',
      active: 1, created_at: new Date().toISOString()
    });

    // ── Menu Data ────────────────────────────────────────────────
    const menuData = [
      {
        name: 'Starters',
        items: [
          { name: 'Paneer Tikka',        price: 220, badge: 'Popular',       description: 'Cottage cheese marinated in spices, grilled in tandoor', image_url: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=600&q=80' },
          { name: 'Chicken Seekh Kebab', price: 280, badge: 'Chef\'s Special', description: 'Minced chicken mixed with aromatic herbs, skewered and grilled', image_url: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=600&q=80' },
          { name: 'Veg Spring Rolls',    price: 160, badge: 'Vegan 🌿',       description: 'Crispy rolls stuffed with fresh vegetables and glass noodles', image_url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80' },
          { name: 'Fish Amritsari',      price: 320, badge: 'New ✨',          description: 'Batter-fried fish marinated in Amritsari spices', image_url: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=600&q=80' },
          { name: 'Mushroom Galawati',   price: 190, badge: 'Vegan 🌿',       description: 'Slow-cooked mushroom patties with 25 aromatic spices', image_url: 'https://images.unsplash.com/photo-1608897013039-887f21d8c804?auto=format&fit=crop&w=600&q=80' },
          { name: 'Prawn Koliwada',      price: 380, badge: 'Signature',      description: 'Crispy fried prawns in traditional Mumbai spices', image_url: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=600&q=80' },
        ]
      },
      {
        name: 'Soups & Salads',
        items: [
          { name: 'Tomato Shorba',          price: 120, badge: '',          description: 'Spiced Indian tomato soup, garnished with cream and coriander', image_url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80' },
          { name: 'Dal Shorba',             price: 110, badge: 'Vegan 🌿', description: 'Lentil soup with cumin and hing tempering', image_url: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=600&q=80' },
          { name: 'Corn Spinach Salad',     price: 180, badge: 'Vegan 🌿', description: 'Fresh spinach, sweet corn, cherry tomatoes with lemon dressing', image_url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80' },
          { name: 'Chicken Caesar Salad',   price: 240, badge: '',          description: 'Grilled chicken, romaine lettuce, croutons and caesar dressing', image_url: 'https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=600&q=80' },
        ]
      },
      {
        name: 'Main Course',
        items: [
          { name: 'Butter Chicken',        price: 380, badge: 'Signature',      description: 'Tender chicken in a rich, creamy butter and tomato sauce', image_url: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=600&q=80' },
          { name: 'Paneer Lababdar',       price: 320, badge: 'Popular',        description: 'Cottage cheese in a makhani-style onion tomato gravy', image_url: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80' },
          { name: 'Dal Makhani',           price: 260, badge: 'Must Try',       description: 'Slow-cooked black lentils in butter and cream overnight', image_url: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80' },
          { name: 'Lamb Rogan Josh',       price: 480, badge: 'Chef\'s Special', description: 'Slow-braised Kashmir-style lamb in aromatic gravy', image_url: 'https://images.unsplash.com/photo-1606787366850-de6330128bfc?auto=format&fit=crop&w=600&q=80' },
          { name: 'Fish Curry',            price: 420, badge: 'Seasonal',       description: 'Fresh fish in a tangy Goan coconut-based curry', image_url: 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=600&q=80' },
          { name: 'Palak Paneer',          price: 290, badge: 'Vegan 🌿',      description: 'Cottage cheese in a smooth, spiced spinach gravy', image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=600&q=80' },
          { name: 'Hyderabadi Dum Biryani',price: 420, badge: 'Must Try',      description: 'Long-grain basmati layered with spiced chicken, slow-cooked on dum', image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80' },
          { name: 'Veg Biryani',           price: 310, badge: 'Popular',        description: 'Fragrant basmati rice with seasonal vegetables and whole spices', image_url: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=600&q=80' },
        ]
      },
      {
        name: 'Breads',
        items: [
          { name: 'Butter Naan',      price: 55,  badge: '',         description: 'Soft leavened bread baked in tandoor with butter', image_url: 'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&w=600&q=80' },
          { name: 'Garlic Naan',      price: 65,  badge: 'Popular',  description: 'Naan topped with minced garlic and coriander', image_url: 'https://images.unsplash.com/photo-1608039829572-78524f79c4c7?auto=format&fit=crop&w=600&q=80' },
          { name: 'Laccha Paratha',   price: 60,  badge: '',         description: 'Multi-layered whole wheat bread from the tandoor', image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80' },
          { name: 'Stuffed Kulcha',   price: 80,  badge: 'New ✨',   description: 'Naan stuffed with spiced potato and paneer filling', image_url: 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=600&q=80' },
          { name: 'Missi Roti',       price: 50,  badge: 'Vegan 🌿', description: 'Gram flour flatbread with onion, chilli and fenugreek', image_url: 'https://images.unsplash.com/photo-1613564834644-a1707b973b4d?auto=format&fit=crop&w=600&q=80' },
        ]
      },
      {
        name: 'Desserts',
        items: [
          { name: 'Gulab Jamun',        price: 120, badge: 'Popular',       description: 'Soft milk-solid dumplings in rose-flavoured sugar syrup (2 pcs)', image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80' },
          { name: 'Ras Malai',          price: 140, badge: 'Signature',     description: 'Soft paneer medallions in chilled saffron-flavoured milk', image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80' },
          { name: 'Gajar Ka Halwa',     price: 130, badge: 'Seasonal',      description: 'Slow-cooked carrot pudding with khoya and cardamom', image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=600&q=80' },
          { name: 'Kulfi Falooda',      price: 160, badge: 'Chef\'s Special', description: 'Indian ice cream with rose falooda, basil seeds and jelly', image_url: 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=600&q=80' },
          { name: 'Chocolate Lava Cake',price: 220, badge: 'New ✨',         description: 'Warm chocolate cake with molten centre, served with vanilla ice cream', image_url: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=600&q=80' },
        ]
      },
      {
        name: 'Beverages',
        items: [
          { name: 'Mango Lassi',       price: 120, badge: 'Popular',  description: 'Thick, chilled yoghurt drink blended with Alphonso mango', image_url: 'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=600&q=80' },
          { name: 'Rose Sharbat',      price: 90,  badge: 'Vegan 🌿', description: 'Chilled rose syrup drink with basil seeds', image_url: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80' },
          { name: 'Masala Chaas',      price: 80,  badge: 'Vegan 🌿', description: 'Spiced buttermilk with roasted cumin and coriander', image_url: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=600&q=80' },
          { name: 'Fresh Lime Soda',   price: 80,  badge: '',          description: 'Sweet or salted lime soda, your choice', image_url: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80' },
          { name: 'Masala Chai',       price: 70,  badge: 'Must Try',  description: 'Indian spiced tea with ginger, cardamom and tulsi', image_url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80' },
          { name: 'Cold Coffee',       price: 140, badge: '',          description: 'Chilled coffee blended with milk and ice cream', image_url: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80' },
        ]
      }
    ];

    let catOrder = 0;
    for (const cat of menuData) {
      const catId = uuidv4();
      await db.collection('categories').doc(catId).set({
        restaurant_id: restId,
        name: cat.name,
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

    res.json({
      success: true,
      message: `Firestore seeded: 6 categories, 34 items with images for The Golden Fork`,
      // Returned once here only — these random passwords are not stored in plaintext anywhere.
      credentials: {
        super_admin: { email: 'admin@dinewaves.com', password: adminPassword },
        demo_owner: { email: 'demo@restaurant.com', password: demoPassword }
      }
    });
  } catch (err) {
    console.error('Seed DB Error:', err);
    res.status(500).json({ error: 'Seeding failed.' });
  }
});

app.use((err, req, res, next) => {
  // Log full details server-side, but never leak internal error messages/stack to clients.
  console.error('Error:', err);
  const status = err.status || 500;
  const message = status < 500 && err.message ? err.message : 'Internal Server Error';
  res.status(status).json({ error: message });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

// Export the app for Firebase Cloud Functions
exports.app = onRequest({ 
  region: 'us-central1',
  memory: '1GiB',
  timeoutSeconds: 60,
  maxInstances: 10,
  invoker: 'public'
}, app);

// Local development support
if (require.main === module) {
  initializeDatabase().then(async () => {
    await require("./utils/pricing").loadPricingFromDB();
    app.listen(PORT, () => {
      console.log(`DineWaves backend running on http://localhost:${PORT}`);
    });
  }).catch(err => {
    console.error('Failed to initialize database:', err);
  });
}

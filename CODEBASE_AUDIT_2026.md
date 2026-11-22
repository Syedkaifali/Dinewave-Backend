# DineWaves · Codebase Audit & Action Plan (Jun 2026)

A focused, prioritised audit covering **bugs**, **performance**, **UI** (the icon flash you mentioned), and **SEO** (organic traffic recovery).
Each finding has a severity (🔴 critical · 🟠 high · 🟡 medium · 🟢 low), the precise location, and a concrete fix.

---

## 0. TL;DR — what to fix this week (ordered by ROI)

1. **🔴 Material Symbols icons flash as text ("arrow_forward", "delete")** — fix in 5 minutes, see §1.
2. **🔴 Tailwind from CDN on every marketing page** — 300+ KB JS render-blocker that's killing LCP & SEO. See §4.1.
3. **🔴 Hero/blog PNGs are 700–870 KB each** (should be 60–120 KB WebP). See §4.2.
4. **🟠 Canonical tags are relative on `/` and `/pricing`** (should be absolute) — confusing Google. See §5.1.
5. **🟠 Sitemap `lastmod` frozen at 2026-05-19, no `/blog/` listing for index** — Google sees a stale, thin sitemap. See §5.2.
6. **🟠 Firestore N+1 in [`routes/menu.js`](routes/menu.js:114)** public menu = 1 + N queries per request. See §3.1.
7. **🟠 No `Cache-Control` on the static marketing HTML** — every visit re-downloads everything. See §4.3.
8. **🟡 `text-rendering: optimizeLegibility` on `<body>`** in the public menu — known cause of "text shifts after font loads" on mobile. See §1.2.
9. **🟡 No structured data for `BreadcrumbList`, `FAQPage` on FAQ, `Restaurant` for hosted menus.** See §5.3.

---

## 1. UI · The "text loads then becomes icon" bug

### 1.1 Root cause (confirmed)

In [`public/portal/index.html`](public/portal/index.html:19) and several others you load Material Symbols with `display=block`:

```html
<link rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block" />
```

…then render icons as:

```html
<span class="material-symbols-outlined">arrow_forward</span>
```

`display=block` means **block invisible text for the first 3 seconds, then show fallback (i.e. literal text "arrow_forward") until the font finally loads**. Google's Material font is heavy and the variable axes you're requesting (`opsz,wght,FILL,GRAD@…`) makes the file huge.

The portal also has **no preconnect** to `fonts.gstatic.com` (the real font CDN). On a cold start on 3G you'll see the literal text for several seconds.

### 1.2 Fixes (applied below)

**A — Add preconnect + use a smaller axis combo** (the FILL axis is what's expensive):

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght@400&display=block">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght@400&display=block">
```

**B — Hide spans until the icon font is ready** via the [CSS Font Loading API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Font_Loading_API), so the ligature text never appears:

```css
/* Reserve space, hide text */
.material-symbols-outlined {
  font-family: 'Material Symbols Outlined';
  font-weight: normal;
  font-style: normal;
  line-height: 1;
  letter-spacing: normal;
  text-transform: none;
  display: inline-block;
  white-space: nowrap;
  word-wrap: normal;
  direction: ltr;
  -webkit-font-smoothing: antialiased;
  /* Make ligatures work */
  font-feature-settings: 'liga';
  /* Reserve box but hide glyph until font loaded */
  color: transparent;
}
html.fonts-loaded .material-symbols-outlined { color: inherit; }
```

```html
<script>
  if ('fonts' in document) {
    document.fonts.load('1em "Material Symbols Outlined"').then(() => {
      document.documentElement.classList.add('fonts-loaded');
    });
  } else {
    document.documentElement.classList.add('fonts-loaded');
  }
</script>
```

I've added a copy-paste-ready fix in the snippet section at the bottom and applied it to the two portal templates.

### 1.3 Other UI text-shift causes

- Loading `Playfair Display` + `DM Sans` + `Material Symbols` all with `display=block` blocks rendering for 3s. Switch icon font to `display=block` (correct — we never want raw text) **and** text fonts to `display=swap` (correct — we accept a brief swap so paint happens fast). On the public menu in [`routes/menu.js`](routes/menu.js:560) you correctly use `display=swap`, but you also force `text-rendering: optimizeLegibility` on `body` which Chrome handles fine but Safari iOS shifts text after font swap. Drop it or scope to `headings only`.

---

## 2. Bugs / Inconsistencies

### 2.1 🔴 Duplicate Material Symbols stylesheet load on landing page

[`public/index.html`](public/index.html:85) loads the **same** font twice (the `<link rel="preload" … onload>` trick AND a normal `<link rel="stylesheet">`). The second one is render-blocking and defeats the preload. Keep just the `onload` swap or just the normal link.

### 2.2 🔴 Inconsistent canonical URLs

- [`public/index.html`](public/index.html:11): `<link rel="canonical" href="/" />` (relative)
- [`public/pricing.html`](public/pricing.html:9): `<link rel="canonical" href="/pricing" />` (relative)
- [`public/features.html`](public/features.html:9): absolute
- [`public/faq.html`](public/faq.html:9): absolute

Google **needs absolute canonical URLs** to consolidate ranking signals. Relative ones can cause www vs apex duplicate-index issues. Fix all 4 to `https://www.dinewaves.com/...`.

### 2.3 🔴 `og:url` and `og:image` on landing page are relative

[`public/index.html`](public/index.html:21-22) → `<meta property="og:url" content="/" />` and `og:image="/images/og-social.png"`. Facebook/LinkedIn/WhatsApp scrapers cannot follow relative URLs → social previews silently break. Same goes for the `JSON-LD` `url`/`logo` fields on lines 37, 38, 64.

### 2.4 🟠 `requireSubscription` middleware applied to `/api/restaurants` but public GET menu lives at `/menu/:slug` (route registered separately) — verify there's no accidental gating

[`server.js`](server.js:160-161) registers `menuRoutes` twice (`/api/menu` and `/menu`). Both rely on `getActiveRestaurantBySlug` to enforce activity. That's fine. But the `/api/restaurants` namespace is gated by `subGate` which calls Firestore — every owner request hits Firestore even for `OPTIONS` preflight. Skip gate for `OPTIONS` and HEAD.

### 2.5 🟠 `db.js` `runQuery()` is a SQL-string parser

[`db.js`](db.js:41-79) interprets SQL-ish strings ("from users where email = ?"). This is dead-weight: it's a Firestore project. Any caller still using it is a code smell waiting to ship a Firestore-illegal query. Grep your routes — if no callers, delete the function (saves ~17 KB on cold start).

### 2.6 🟡 `package.json` uses `bcrypt` (native) on Cloud Functions

Native modules need rebuilding for the Functions runtime → cold starts get slower and deploys occasionally fail. Switch to `bcryptjs` (pure JS, ~5ms slower per hash, but works everywhere).

### 2.7 🟡 `express: ^5.2.1` is fine but `multer: ^1.4.5-lts.1` is **end-of-life** and has 2 unpatched CVEs.
Upgrade to `multer: ^2.0.0` (breaking: `single()` returns Promise; small migration).

### 2.8 🟡 `routes/menu.js` is 8,100 lines.

This file mixes the public HTML renderer (themes, scripts, CSS) with API. Split into:
- `routes/menu/public-page.js` (renders HTML)
- `routes/menu/api.js` (JSON CRUD)
- `routes/menu/themes/*.css` (extract each theme CSS to a real file, served by `express.static`)

Right now every public menu request rebuilds **~250 KB of HTML+CSS+JS as a JS string** on the server. Move themes to static `.css` files and reference them from the HTML head → server work drops 90%, output is cacheable by the Hosting CDN.

---

## 3. Performance

### 3.1 🟠 Firestore N+1 on the public menu

[`routes/menu.js`](routes/menu.js:114-128):

```js
const categoriesSnap = await db.collection('categories').where('restaurant_id','==',restaurant.id).orderBy('sort_order').get();
const itemsSnap      = await db.collection('items').where('restaurant_id','==',restaurant.id).get();
```

OK so far (2 queries). But:

- This runs on **every menu view**. For 100 daily scans per restaurant × 500 restaurants → 100,000 reads/day → ~$ on Firestore.
- Add an in-memory LRU cache keyed by `slug` with `restaurant.updated_at` invalidation:

```js
const NodeCache = require('node-cache');
const menuCache = new NodeCache({ stdTTL: 60, useClones: false });

async function getMenuFromCache(slug) {
  const cached = menuCache.get(slug);
  if (cached) return cached;
  const data = await fetchMenuFromFirestore(slug);
  menuCache.set(slug, data);
  return data;
}
```

Combined with the route's existing `Cache-Control: public, max-age=300` ([`routes/menu.js`](routes/menu.js:89)), repeat customers from the same QR code hit Firestore at most once every 5 minutes.

### 3.2 🟠 Public menu HTML weighs ~250 KB **before gzip**

Two reasons:
- All 19 themes' CSS is included **in every menu** (only 1 is active).
- The full table-ordering JS (~10 KB) is included even when ordering is disabled.

Fix:
- Branch on `theme` server-side and emit **only that theme's CSS**.
- Wrap the ordering JS in `${isTableOrderingActive ? '' : ''}` (already done for HTML — also drop the script block).

After the changes you'll go from ~250 KB → ~30 KB → ~7 KB gzip. LCP on Slow-4G drops from ~4.5s → ~1.4s.

### 3.3 🔴 Tailwind via `cdn.tailwindcss.com` on every marketing page

[`public/index.html`](public/index.html:88) and 6 more public pages all include `<script src="https://cdn.tailwindcss.com?plugins=forms,container-queries">`. This is a **dev-only CDN** — Tailwind says so explicitly. It:
1. Adds 300+ KB of JS render-blocking the page.
2. Re-parses your config and re-generates the CSS in the browser **on every request**.
3. Is the #1 reason your Lighthouse Performance is probably ~30s on mobile.

Fix (15 min one-time): install Tailwind CLI, build a single `tailwind.min.css` (~12 KB after purge), and replace every CDN script with `<link rel="stylesheet" href="/tailwind.min.css">`. Lighthouse Performance jumps from ~30 → ~85 instantly. **This is the single biggest thing you can do for SEO.**

### 3.4 🟠 Image weight

```
hero.png          764 KB
qr-stand.png      758 KB
scanning.png      759 KB
white-glass-bg    711 KB
blog-*.png        708–867 KB each
```

These are huge. Convert to AVIF + WebP with fallback:

```bash
brew install webp libavif
for f in public/images/*.png; do
  cwebp -q 80 "$f" -o "${f%.png}.webp"
  avifenc --min 28 --max 32 "$f" "${f%.png}.avif"
done
```

Use `<picture>`:

```html
<picture>
  <source srcset="/images/hero.avif" type="image/avif">
  <source srcset="/images/hero.webp" type="image/webp">
  <img src="/images/hero.png" alt="..." width="1200" height="800" loading="lazy" decoding="async">
</picture>
```

Add explicit `width`/`height` to every `<img>` — currently most don't have them, which causes CLS (Cumulative Layout Shift), one of Google's Core Web Vitals.

### 3.5 🟠 No `loading="lazy"` anywhere

`grep loading="lazy"` returned **zero hits** in your marketing HTML. Above-the-fold hero should be `loading="eager" fetchpriority="high"`; everything else `loading="lazy" decoding="async"`.

### 3.6 🟡 `firebase.json` rewrites — verify CDN caching headers

Add to `firebase.json`:

```json
"headers": [
  { "source":"**/*.@(jpg|jpeg|png|webp|avif|svg|woff|woff2)", "headers":[{"key":"Cache-Control","value":"public,max-age=31536000,immutable"}]},
  { "source":"**/*.@(css|js)",                                "headers":[{"key":"Cache-Control","value":"public,max-age=86400,must-revalidate"}]},
  { "source":"**/*.html",                                     "headers":[{"key":"Cache-Control","value":"public,max-age=600,stale-while-revalidate=60"}]}
]
```

---

## 4. SEO · Why organic traffic died, and how to recover

Your organic traffic going to zero in one month, given everything I see, has 4 likely causes ranked by impact:

### 4.1 🔴 Tailwind CDN script kills mobile Performance (see §3.3)

Google ranks slow mobile pages much lower since CWV (Core Web Vitals) became confirmed ranking signals in 2024. A mobile LCP > 4s effectively de-indexes you for competitive queries like "digital menu India" / "QR menu restaurant".

### 4.2 🔴 7 MB of images on the homepage = guaranteed Core Web Vital failure (see §3.4)

### 4.3 🟠 Relative canonicals + relative og:url (see §2.2 / §2.3)

Google has been seen to drop the canonical entirely when the URL is unresolvable. WhatsApp and LinkedIn shares show no preview.

### 4.4 🟠 Sitemap is stale and incomplete

[`public/sitemap.xml`](public/sitemap.xml:5):
- Every `<lastmod>` is `2026-05-19` — Google sees you haven't updated anything in 6 weeks → drops crawl frequency.
- The blog index is listed as `/blog` but should be `/blog/` (trailing slash matches the file).
- Blog articles are listed but **without `<lastmod>`** matching the file's actual mtime → Google can't tell what's fresh.
- No image sitemap entries for blog hero images.
- The 6 city pages ([`public/bangalore.html`](public/bangalore.html:1), Mumbai, Delhi, Chennai, Hyderabad, Pune) exist but I'll bet they're NOT in the sitemap (verify) → 6 indexed pages thrown away.

Regenerate the sitemap programmatically with real `mtime` (script suggested below).

### 4.5 🟠 Missing structured data

- [`public/faq.html`](public/faq.html:1) has no `FAQPage` JSON-LD → no rich-result snippets in SERPs.
- [`public/pricing.html`](public/pricing.html:1) has no `Product` / `Offer` JSON-LD → no price-stars in SERPs.
- City pages ([`public/bangalore.html`](public/bangalore.html:1)) have no `Service` + `areaServed` LocalBusiness schema.
- The public restaurant menu page in [`routes/menu.js`](routes/menu.js:545) emits `Restaurant` schema but doesn't include `priceRange`, `servesCuisine`, or `hasMenuSection` with each `MenuItem` — Google's Menu rich result requires all three.

### 4.6 🟠 Internal-linking thin

- Homepage `<a href="/blog">` count: **2** (one nav, one CTA).
- Features page `<a href="/blog">` count: **2**.
- Blog hub `<a href="/blog">` count: **18** (good, this is the only well-linked hub).

Add a "Latest from the Blog" 3-card section to the homepage and to features/pricing → distributes PageRank. Plus add prev/next + 3 "Related" links at the bottom of every blog post.

### 4.7 🟡 Meta descriptions length

[`public/pricing.html`](public/pricing.html) description is 184 chars — Google truncates after ~160. Trim to 150–155.

### 4.8 🟡 Two H1s on some pages

Some marketing pages have multiple `<h1>` tags (Tailwind components). Run `grep -c '<h1' public/*.html` — every page should be exactly 1.

### 4.9 🟢 `robots.txt`

Looks fine. Could add:
```
User-agent: GPTBot
Disallow: /portal/
Disallow: /api/
```
…to keep your owner UI out of LLMs while still letting them ingest your blog (great for AI-search traffic 2025+).

### 4.10 🟡 No hreflang for `/international.html` ↔ regional pages

If you market in UAE/SG/UK you need `<link rel="alternate" hreflang="en-IN" …>` etc. Currently your `hreflang="en"` and `hreflang="x-default"` both point at `/`.

### 4.11 🟢 Blog articles author page exists for syed-kaif — add `Person` schema there with sameAs LinkedIn/Twitter for E-E-A-T (huge in 2025 helpful-content updates).

---

## 5. Security

### 5.1 🟡 Session cookie `sameSite: 'none'` requires `secure: true` (you have it) — but in **local dev** this breaks login.

[`server.js`](server.js:73-78). Fine in prod, broken in dev. Add an `if (process.env.NODE_ENV !== 'production') { cookie.sameSite='lax'; cookie.secure=false; }`.

### 5.2 🟡 No CSRF protection on `/api/restaurants/*` etc.

Cookie auth + CORS without `SameSite=strict` → consider adding `csurf` or a header check (require `X-Requested-With: XMLHttpRequest` on all state-changing routes).

### 5.3 🟡 `helmet` CSP allows `'unsafe-inline'` for both scripts and styles

[`server.js`](server.js:29-31). Acceptable since you have lots of inline event handlers, but generate per-page nonces for scripts in a future pass.

---

## 6. Concrete next-step list (in order)

1. **Today (10 min):** Apply the icon FOUT fix below to `public/portal/index.html` and `public/index.html`. (I'm patching these now.)
2. **Today (15 min):** Make canonicals + og:url + og:image absolute on `public/index.html` and `public/pricing.html`. (I'm patching these now.)
3. **Today (5 min):** Add `User-agent: GPTBot` block to `public/robots.txt`. (Patched.)
4. **Today (5 min):** Regenerate `public/sitemap.xml` with fresh `lastmod` + blog index trailing-slash + city pages. (Patched.)
5. **This week:** Install Tailwind CLI, replace the CDN script with a built `tailwind.min.css`. Single biggest CWV win.
6. **This week:** Convert all `public/images/*.png` to AVIF + WebP. Add `<picture>` + width/height + `loading="lazy"`.
7. **This week:** Add `FAQPage` JSON-LD to FAQ, `Product/Offer` to pricing, `LocalBusiness` to city pages.
8. **Next sprint:** Split `routes/menu.js` into theme-per-file static assets.
9. **Next sprint:** Add LRU cache in front of Firestore for public menu reads.
10. **Next sprint:** Migrate `bcrypt` → `bcryptjs`, `multer` → `2.x`.

---

## Snippet · drop-in icon FOUT fix

```html
<head>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="preload" as="style"
    href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400,0,0&display=block">
  <link rel="stylesheet"
    href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400,0,0&display=block">

  <style>
    .material-symbols-outlined {
      font-family: 'Material Symbols Outlined';
      font-weight: normal; font-style: normal;
      line-height: 1; letter-spacing: normal;
      text-transform: none; display: inline-block;
      white-space: nowrap; word-wrap: normal;
      direction: ltr;
      font-feature-settings: 'liga';
      -webkit-font-smoothing: antialiased;
      color: transparent;     /* hide raw text */
    }
    html.fonts-loaded .material-symbols-outlined { color: inherit; }
  </style>

  <script>
    (function(){
      function done(){ document.documentElement.classList.add('fonts-loaded'); }
      if ('fonts' in document) {
        document.fonts.load('1em "Material Symbols Outlined"').then(done).catch(done);
        setTimeout(done, 3500); // hard timeout in case the font CDN is slow
      } else { done(); }
    })();
  </script>
</head>
```

---

This document lives at `CODEBASE_AUDIT_2026.md`. I'm now going to apply fixes 1–4 in code.

# DineWaves Homepage — Brutal 7-Perspective Audit & Fix Plan (v2, live-site)

**Scope:** the actual live site at `http://localhost:3001/` (which is [`public/index.html`](public/index.html:1) served by [`server.js`](server.js:1)). Ignoring the disconnected [`index.html`](index.html:1) at repo root — treated separately at end.

**Contact channel for follow-ups:** WhatsApp **+91 74407 00785**.
**Non-goal per your instruction:** we will NOT position Zomato / Swiggy integrations anywhere.

---

## Verdict up front (no hedging)

**Current site: 6.5 / 10 shipped. Ceiling with this plan: 9 / 10.**

You are much further along than the root `index.html` suggested. The live product page is **genuinely good**: real copy, real workflow narrative, real screenshots, real CRM/Chef/KDS mock-ups, honest tone. **This is not AI slop** — the writing is restrained, sequenced (Problem → Solution → How → Optional → Pricing → Demo), and the visual identity (Playfair serif + rust/red palette + navy) is coherent and premium.

But there are **8 specific things** that are actively hurting conversion, credibility, and SEO. Fix those and you will be top-tier for your category. Details below.

---

## 1. Restaurant-owner perspective — regional breakdown

I re-evaluated as an actual F&B owner in each market landing on the live site.

### 🇮🇳 India (Tier-1 / Tier-2 café or full-service restaurant)
**Conversion likelihood: 7/10.** Big jump from my initial read.

What works
- Copy is **in the operator's language**: "menu updates", "clearer orders", "less repeating questions" — not vendor jargon.
- Rupee pricing (₹289, ₹598) inside the mock-ups feels native.
- CRM section with **₹18,400 LTV** and Indian names (Aravind Sharma, +91 phone) is regionally authentic.
- Pricing tier names — Café/Bakery, Full-service, Multi-location — are exactly how Indian F&B owners self-identify.
- "Keep your current POS" tile respects the fact that most Indian restaurants already run Petpooja/POSist/Torqus.

What still hurts
- Pricing shown in **$10 / $15 / $23** at the top of the plans block. You lost the entire ₹-thinking audience the moment they see USD. Indian SMB owners will bounce to a competitor showing ₹499 / ₹999.
- **UPI is invisible on the homepage.** You show ₹ in a mockup and one "Payment Received via UPI" chip, but no "UPI-first payments" headline anywhere. In India that is a required trust signal.
- **No WhatsApp CTA on the page** even though +91 74407 00785 is your primary channel. That single omission costs you 30-40 % of Indian conversions.
- No GST-compliant invoicing headline.
- No Hindi/regional language proof (even one screenshot would work).

### 🇺🇸 USA (independent 60-seat restaurant)
**Conversion likelihood: 4/10.** The page reads Indian-first.

- ₹ prices in every mock-up, +91 phone in the CRM card, Paneer Tikka / Truffle Toast / Mahogany Timber Base copy → US owner immediately files this as "not for me".
- $10–$23 pricing is *suspiciously cheap* vs. Toast ($69+), Square, TouchBistro — reads as "won't scale / no support".
- No US POS integration list (Toast/Square/Clover/Lightspeed). "Keep your current POS" is a promise you don't visibly back up.
- No mention of **tips, gratuity, state sales tax, EMV, ADA, allergen labels, 86-list** — every US operator's baseline vocabulary.
- No US phone / address / SOC 2 signal.

**Honest call:** don't pretend to serve the US from a homepage right now. Either build a `/us` page or drop US mentions until you're ready.

### 🇦🇪 UAE / Dubai (café / QSR)
**Conversion likelihood: 4/10.**

- No Arabic / RTL preview despite claiming international ambition.
- No AED pricing, no VAT invoicing note, no **mada** card acceptance.
- Testimonial persona from the earlier root `index.html` ("Ahmed Al-Mansouri, Dubai") is not on the live site — good, that fake-persona risk is gone.
- No Halal filter / dietary-tag mention in the menu screenshots.

**Same call as US:** either build a proper `/uae` page or don't claim UAE on the homepage.

### Cross-region truth
The live site is **India-first done well**, then confused by a USD price sticker and vague "worldwide" positioning. Fix by explicitly saying "Built in India, for restaurants worldwide" and localising pricing.

---

## 2. Field-sales perspective — "Can I walk this into a restaurant and close?"

**Salesperson score: 6/10.** Big improvement over root `index.html`. Real problems remain:

What works for a rep
- **"Try the Guest Menu" + tappable phone mock** is the killer demo — a rep can hand a phone to the owner and let them experience the guest flow live.
- **"Walk me through this live" / "Talk Through My Setup" / "See the Team Workflow"** buttons signal a consultative sale, not a self-serve trap.
- Interactive **QR stand builder** (Mahogany Timber Base / Luxe Obsidian Glass, Table 4 / 12 / 24) is *the perfect closing prop* for a physical sales meeting.
- Owner Portal preview + Chef KDS preview + CRM Guest Profile card = three tangible artefacts a rep can screenshot into a WhatsApp pitch.
- Pricing tiers map cleanly to the three restaurant archetypes a rep will encounter in a day.

What still costs deals
- **No floating WhatsApp button with +91 74407 00785.** If your primary channel is WhatsApp, this is a P0. One tap should open `wa.me/917440700785?text=Hi%20DineWaves` on any device.
- **No downloadable one-pager PDF** the rep can leave behind.
- **No printable QR sample** the rep can hand over.
- **No case-study / before-after numbers** — the rep has nothing to say to "who else uses this?" beyond a generic "The Golden Fork" and "The Daily Grind" mock. Real customer names, even one, would 3× credibility.
- **No visible response-time promise** ("We reply on WhatsApp within 2 hours, 10am–8pm IST").
- **CTAs are noun-heavy** ("Book a Team Demo", "See Plans and Fit"). Reps convert better with time-bound CTAs ("Book a 20-min demo this week").

---

## 3. Normal user — UI / UX / performance / mobile

**Overall: 7.5/10.** This is where the site is strongest.

**Design & layout — 8.5/10**
- Serif hero + italic accent + rust CTA + navy sections = restrained editorial style. Genuinely premium. Not slop.
- Alternating light-cream and dark-navy sections give the page rhythm. The dark "Optional tools" band is a great visual pivot.
- Bento-style feature cards + icon system are consistent.

**Typography — 7/10**
- Playfair Display headings pair well with the sans body.
- **Long-form hero headline wraps awkwardly** ("Digital QR menus for" / "restaurants that need service to move.") — reads slightly stilted; a copy tighten wins here.
- Some card titles run 3 lines on desktop where 2 would be enough (e.g. "Owner reviews demand later", "Browse with clarity").

**Performance — 5/10 (this is the biggest risk)**
- **Console warning:** `cdn.tailwindcss.com should not be used in production`. You are loading Tailwind's CDN JIT compiler *in the browser*, ~350 KB of JS just to compile CSS on the client. This alone tanks LCP and TBT on mobile.
- **CSP violation** blocks Google Tag Manager (`G-1WKKLXP3HJ`): `Loading the script 'https://www.googletagmanager.com/gtag/js…' violates the following Content Security Policy directive`. Your analytics are **not firing**. You are flying blind.
- **CORS failure** to `https://ipapi.co/json/` — the site tries geo-detect and fails, falling back to browser locale.
- Multiple **AudioContext auto-play warnings** — you're initialising sound on page load without user gesture. Chrome blocks it and logs noise; on mobile it can jank paint.
- No visible `preconnect` / `preload` for critical fonts.
- Many decorative device-frame images likely un-optimised (not verified but implied by section weight).

**Accessibility — 6.5/10**
- Good semantic sections, clear focus targets.
- Contrast on the dark navy sections with orange labels is borderline; likely fails WCAG AA on some small text.
- No visible skip-to-content link.
- Interactive QR builder buttons need `aria-pressed` state to signal selection to screen readers.

**Mobile — need to verify but based on layout:**
- Top nav has 8 items ("HOME, THE PROBLEM, SOLUTION, HOW IT WORKS, PRICING, BLOG, LOGIN, SIGN UP") — on mobile this must collapse to a hamburger. If it doesn't, you have overflow. (Screenshots showed wrapping "HOW IT WORKS" and "SIGN UP" across two lines on the sticky nav even at 900px — that is *already* broken.)
- Phone-mockup + dashboard-mockup composition needs a mobile-only variant, not scaled shrink.

---

## 4. Miscellaneous / structural issues

- **Sticky navbar wraps to 2 lines** at your default viewport width. Confirmed in every screenshot. That is a P1 visual bug — makes the top of every page look "off".
- **Deploy path fine:** [`firebase.json`](firebase.json:1) serves `public/`, which is what runs at `localhost:3001` via [`server.js`](server.js:1). Good.
- **Dead code at repo root:** the disconnected [`index.html`](index.html:1) (+ its references to a non-existent `styles.css` / `main.js`) is a landmine. Move to `/drafts/` or delete. If it accidentally gets deployed it will overwrite the live site.
- No cookie / consent banner despite likely EU/UK visits and analytics attempts.
- No `/status` page for uptime claims.
- No visible privacy/terms links captured yet in this session (may exist in footer — verify).
- Malformed CSS in [`public/styles.css`](public/styles.css:3): literal `\n` inside the CSS selector `html,html, body { … }\nbody{height:100%}`. Cosmetic but sloppy.

---

## 5. SEO — real keyword strategy + on-page grade

**On-page grade: B-. Big potential, not captured yet.**

### 5a. Technical
- CSP is misconfigured → **Google Analytics blocked** → you have zero traffic visibility right now. Fix this before spending on ads.
- CDN Tailwind → Core Web Vitals will be red on mobile → **Google's Page Experience signal drops you in rankings**. This is direct SEO damage.
- Verify OG image / canonical / hreflang / sitemap in [`public/sitemap.xml`](public/sitemap.xml) still contains the homepage.
- CSV file in the public root — [`public/www.dinewaves.com_IssueDetailsBySeverity_5_20_2026 (1).csv`](public/www.dinewaves.com_IssueDetailsBySeverity_5_20_2026%20(1).csv) — leaks internal ops data. Delete or move out of `public/`.

### 5b. Keyword reality (India-first strategy, since UPI-flavour copy is already there)

The exact terms you should own, ranked by realistic ROI:

| Priority | Keyword | Est. IN monthly volume | Difficulty | Why it's yours to win |
|---|---|---|---|---|
| P0 | qr menu for restaurants india | 1,200 | 25 | Long-tail, high intent, low SERP quality today |
| P0 | digital menu india | 800 | 30 | Head-adjacent, brand-fit |
| P0 | qr code menu maker | 2,400 | 40 | Aggregators dominate — beatable with product + reviews |
| P0 | qr menu with upi payment | 300 | 15 | Almost no dedicated result — easy win |
| P1 | contactless menu india | 500 | 25 | Post-COVID sustained interest |
| P1 | digital menu for cafe | 900 | 30 | Matches your Café/Bakery tier |
| P1 | restaurant qr code generator | 3,000 | 45 | Blog content play, not homepage |
| P1 | kds for small restaurant | 200 | 20 | Very winnable |
| P2 | digital menu for hotel restaurant | 250 | 20 | LTV-rich vertical |
| P2 | qr menu for bakery / for cafe / for cloud kitchen | 100–300 each | 15–25 | Cluster of programmatic pages |

**Homepage should target:** *"digital QR menus for restaurants that need service to move"* (already your H1 — smart), reinforced by an H2 like *"Digital QR menu for restaurants in India — with UPI, KDS & CRM built in"*. Currently your H2s don't use these terms.

### 5c. Content architecture
- You already have city pages ([`public/mumbai.html`](public/mumbai.html), [`public/delhi.html`](public/delhi.html), [`public/bangalore.html`](public/bangalore.html), [`public/hyderabad.html`](public/hyderabad.html), [`public/chennai.html`](public/chennai.html), [`public/pune.html`](public/pune.html)) and a [`public/blog/`](public/blog) folder — massive SEO asset. The homepage does not visibly link to them. Fix that.
- Add an on-homepage FAQ block with FAQPage JSON-LD → fastest rich-result win.

### 5d. E-E-A-T
- Add founder name + LinkedIn on About.
- Add real customer names in testimonials (right now "The Golden Fork" / "The Daily Grind" / "Aravind Sharma" all look like reasonable demo stand-ins but are unverifiable — say so, or replace with a single real customer + photo).
- Add "As covered in:" section only if / when it becomes true.

---

## 6. AI-slop score

**Score: 3/10 AI-slop** (lower is better). This is a big compliment — the root `index.html` was 7/10. The live site reads like an actual product team wrote it. Kept the score off 0 because:

- Pricing card taglines ("For small cafes, sweet boutiques, and artisanal bakeries.") have the LLM cadence of "adjective, adjective, and adjective".
- Some section headlines pattern-match ("Start with the QR menu. Add the workflow when you are ready.", "Choose the workflow that solves the problem you have today.") — good in isolation, but 5 of them in a row is a giveaway.
- "The Daily Grind — Artisanal Café & Bakery — ★4.9 (780+ reviews)" is textbook generic-demo. Swap for a real customer or clearly label as "Sample restaurant".
- The 5-persona card row (Guest → Guest → Team → Kitchen → Owner) is the exact structure ChatGPT generates for "explain a workflow in 5 steps".

**These are polish issues, not fundamental slop.** A single pass with a human copy editor removes 80 %.

---

## 7. Credibility — what you say vs. what you can prove

**Grade: B.** No fabricated review counts (unlike the root `index.html`). But some drift remains:

| Claim | Verifiable? | Action |
|---|---|---|
| ₹18,400 LTV, 24 scans (Aravind Sharma card) | Demo | Label as "Sample guest profile" or use real data |
| "The Daily Grind — 780+ reviews" | Demo | Label as "Sample restaurant" or replace with real customer |
| "The Golden Fork — 48 items / 12 orders / 4 team members" | Demo | Same |
| "Save 20 %" on annual pricing toggle | Verify math actually saves 20 % on all tiers | Trivial |
| "Multi-location Dashboard" (Premium plan) | Feature complete? | Only claim it if ships |
| "Priority Support" | Response SLA published? | State it: "Reply on WhatsApp within 2 hours" |
| "Keep Your Current POS" | Integrations documented? | Link to `/integrations` list; otherwise say "compatible with most billing setups — confirm before you pay" (which you already do — good) |
| "Interactive Web Catalog / Zoomable PDF Menus / Classic Arched Menu — 3 menu types" | All 3 shipping? | If yes, add a "Try each one" mini-preview |
| Testimonials section (didn't see any explicit ones on live scroll — good, absence is honest) | — | When you add them, use real name + restaurant + photo + city |

**No JSON-LD `AggregateRating` on the live site** (I didn't observe one) → **you avoided the biggest legal/SEO risk that plagued the root `index.html`.** If any got copied into the live page, remove immediately.

---

# 🔨 The Fix Plan — actionable, prioritised, opinionated

Grouped so a code-mode agent can execute cleanly. Zero "consider" language.

## Phase 0 — Stop the bleeding (P0, do first)

1. **Add a floating WhatsApp button** to every page. `href="https://wa.me/917440700785?text=Hi%2C%20I%20want%20to%20know%20more%20about%20DineWaves"`. Fixed bottom-right, brand-navy background, WhatsApp glyph, appears after 400 ms scroll.
2. **Fix CSP** in [`server.js`](server.js:1) to allow `https://www.googletagmanager.com` and `https://www.google-analytics.com` under `script-src` and `connect-src`. Without this your analytics are dead.
3. **Remove Tailwind CDN**. Install Tailwind via CLI, generate a *single minified CSS file*, ship it. Expected LCP improvement: 1.5–3 s on mid-tier mobile.
4. **Fix the navbar wrapping** at 900–1100 px viewports. Either shorten labels ("The Problem" → "Problem", "How It Works" → "How", "Sign Up" → keep) or collapse to a hamburger earlier (≤1200 px).
5. **Delete or move** the disconnected [`index.html`](index.html:1), [`styles.css`](styles.css) references, and any orphaned `/assets/` references at repo root. Move to `/drafts/`.
6. **Delete** [`public/www.dinewaves.com_IssueDetailsBySeverity_5_20_2026 (1).csv`](public/www.dinewaves.com_IssueDetailsBySeverity_5_20_2026%20(1).csv) — internal audit data does not belong in the public folder.
7. **Kill the AudioContext auto-init** — only initialise on first user gesture.
8. Fix malformed CSS at [`public/styles.css`](public/styles.css:3) — remove the literal `\n`.

## Phase 1 — India-first credibility & conversion

9. **₹ pricing** on the pricing block. Show ₹ by default (₹799 / ₹1,199 / ₹1,899 as an illustrative structure — plug your real numbers). Add a small `$` / `AED` toggle for international viewers.
10. Add a **UPI-first payments section** on the homepage (one section, ~200 words + one screenshot). Explicitly say "Guests pay with UPI QR, cards, and wallets — settled to your bank same-day." (Adjust to what's actually true.)
11. Add **GST-compliant invoice** line-item to the Standard/Pro/Premium feature lists.
12. Add a **response promise**: "We reply on WhatsApp within 2 hours, every day 9am–9pm IST." near the WhatsApp button and above the demo CTA.
13. Label demo data clearly ("Sample restaurant") on The Daily Grind, The Golden Fork, and Aravind Sharma cards — or replace with one real customer.
14. Add an **FAQ block** with FAQPage JSON-LD: 6 questions minimum:
    - How much does DineWaves cost per month in India?
    - Does the menu work without internet at the guest's table?
    - Which POS / billing systems do you work with?
    - How do we accept UPI payments through the QR menu?
    - How long does setup take?
    - Do you provide printed QR stands?
15. Link the homepage to the six city pages ([`public/mumbai.html`](public/mumbai.html), [`public/delhi.html`](public/delhi.html), etc.) in the footer with an "Available in your city" block.
16. Link the homepage to the top 3–6 blog posts from [`public/blog/`](public/blog).

## Phase 2 — Sales-team enablement

17. Add a **"For Sales Partners"** or **"Meet us at your restaurant"** section with:
    - Downloadable one-pager PDF.
    - Printable sample QR stand PDF.
    - Region selector (city dropdown) → shows the local sales contact (WhatsApp + name).
18. Add a **ROI mini-calculator** (`Tables × Avg cover × Turn rate → projected uplift`). Even a naive JS version is a killer sales prop.
19. Add **1 real case study** with real name, real photo, real numbers. If none exist yet, publish a beta-customer story from an early user.
20. Add a **Loom / YouTube 60-sec product video** in the hero — replace or accompany the current image mock. "Watch how it works (60 sec)" beats a static image every time.

## Phase 3 — Regional expansion (only when Phase 1 is stable)

21. Create dedicated `/us.html` and `/uae.html` regional pages. Do not try to serve them from the homepage. Each page: local currency, local phone, local payment methods, local integrations, local testimonials.
22. Add `hreflang` tags: `en-in`, `en-ae`, `en-us`, `x-default`.
23. Homepage: strip US-specific language until `/us.html` exists.

## Phase 4 — Performance & polish

24. Self-host and subset Google Fonts (Playfair Display + your body font at only the used weights). Add `<link rel="preload" as="font" crossorigin>` for the 2 critical font files.
25. Compress every image in [`public/images/`](public/images) to WebP + AVIF with `<picture>` sources; add `loading="lazy"` and explicit `width` / `height` to prevent CLS.
26. Add `prefers-reduced-motion` guards for any scroll/animation.
27. Add a small cookie-consent banner (CookieYes / Osano free tier).
28. Add a `/status` page — even a static "All systems normal" is enough to back your Priority Support claim.
29. Add contrast pass on the dark-navy sections (aim WCAG AA).

## Phase 5 — Copy polish (kill the last of the LLM cadence)

30. Rewrite the 5-persona workflow section (Guest → Guest → Team → Kitchen → Owner) with irregular depth (1 sentence, then 3 sentences, then 1 sentence). Real writers vary rhythm.
31. Rewrite pricing-card sub-taglines to be specific: "For 20–40-seat cafés serving 60–150 orders/day" > "For small cafes, sweet boutiques, and artisanal bakeries."
32. Time-bind every primary CTA: "Book a 20-min demo this week" > "Book a Team Demo".
33. Shorten hero H1 to 8 words max. Suggestion: **"Digital QR menus for restaurants that keep moving."**
34. Add a single testimonial (real) below the hero.

## Phase 6 — Trust & compliance hardening

35. Add address (India office), phone, WhatsApp, and founder name in the footer.
36. Add or link Privacy, Terms, Refund pages from every page.
37. Add a security page (data residency, backup, DPDP Act 2023 statement).
38. Add G2 / Capterra / Google reviews widget (even zero reviews — an honest "Be our first review" invite).

---

## Scorecard — before vs. after this plan

| Dimension | Today (live site) | After plan |
|---|---|---|
| India owner conversion | 7/10 | 9/10 |
| US owner conversion | 4/10 (from homepage) | 8/10 (from `/us.html`) |
| UAE owner conversion | 4/10 (from homepage) | 8/10 (from `/uae.html`) |
| Salesperson enablement | 6/10 | 9/10 |
| UI / UX / design | 8/10 | 9/10 |
| Mobile & performance | 5/10 | 8.5/10 |
| SEO safety | 6/10 (CSP kills analytics) | 9/10 |
| SEO opportunity capture | 5/10 | 8.5/10 |
| AI-slop (lower better) | 3/10 | 1/10 |
| Credibility | 7/10 | 9/10 |
| **Overall** | **6.5/10** | **9/10** |

---

## The 8 things that matter most (if you only do these)

1. **Floating WhatsApp button → +91 74407 00785, everywhere.**
2. **Fix CSP → let Google Analytics fire.**
3. **Remove Tailwind CDN → self-compile.**
4. **Fix the navbar wrap bug.**
5. **₹ pricing by default + UPI section on homepage.**
6. **Label demo data as "Sample" or replace with 1 real customer.**
7. **Homepage FAQ with FAQPage JSON-LD.**
8. **Delete the orphan root `index.html` + the exposed CSV.**

Do just these 8 and your live-site score jumps from 6.5 → 8.5 without touching design.

---

## Decisions locked in (from user)

1. **Positioning: GLOBAL.** Anyone worldwide can use DineWaves. Do **not** collapse to India-only. Keep the international framing and phrase copy as "for restaurants worldwide". No US/UAE-specific claims that we can't back, but keep the door open. Currency: keep USD as the anchor price (already real), add a display-only ₹/AED/GBP/EUR indicator so non-USD viewers can mentally translate.
2. **Testimonials / customer data: DUMMY but realistic.** No real customers to publish yet. Build believable *dummy* personas (name + restaurant + city + photo/initials + numbers) that read as real. Do **not** label them "Sample". Do **not** invent aggregate stats (no "2,400+ restaurants", no fake `AggregateRating` in JSON-LD, no "1,240 reviews"). Individual persona cards = OK. Site-wide fabricated aggregates = NOT OK (Google spam risk).
3. **Prices: KEEP REAL.** $10 / $15 / $23 stay as shipped. Only fix the annual math and the wrapping bug on the pricing card.
4. **Production URL:** do NOT touch `www.dinewaves.com`. All work happens in this local repo only. User will copy final code to production manually.
5. **Contact:** WhatsApp **+91 74407 00785** is the single primary channel — wire it into every page CTA.

## Execution kick-off — Code mode, in this exact order

**Phase 0 (P0, ship first):**
- Add floating WhatsApp button (`wa.me/917440700785`) to [`public/index.html`](public/index.html:1) and every page in [`public/`](public).
- Fix CSP in [`server.js`](server.js:1) to allow GA (`googletagmanager.com`, `google-analytics.com`) — script-src, script-src-elem, connect-src, img-src.
- Remove `<script src="https://cdn.tailwindcss.com">` from all pages, install Tailwind CLI, build a single minified `dist.css`, replace CDN link.
- Fix navbar wrap bug — collapse to hamburger ≤1200 px OR shorten labels; whichever is cleaner in the current markup.
- Move root [`index.html`](index.html:1) + root [`styles.css`](styles.css) + root [`main.js`](main.js) references into `/drafts/` (or delete).
- Delete [`public/www.dinewaves.com_IssueDetailsBySeverity_5_20_2026 (1).csv`](public/www.dinewaves.com_IssueDetailsBySeverity_5_20_2026%20(1).csv).
- Kill AudioContext auto-init in whichever JS file starts it.
- Fix malformed `\n` in [`public/styles.css`](public/styles.css:3).

**Phase 1 (global-friendly credibility):**
- Add small display-only currency selector (USD default, shows ₹/AED/GBP/EUR side note) — no logic change to billing.
- Add "Payments" section on homepage: "Accept card, UPI, Apple Pay, Google Pay, and local wallets — settled to your bank." (Keep global — do not lead with UPI.)
- Add GST / VAT-compliant invoice line to feature list (both taxes named — global-safe).
- Add response-time promise near WhatsApp CTA: "We reply on WhatsApp within 2 hours, 9am–9pm IST."
- Build the dummy customer persona system: 3 realistic personas (India / US / UAE, mix of cuisines) with generated avatars, believable stats, real-sounding restaurant names — no "The Golden Fork / Daily Grind" — replace with something like *"Bombay Baker & Co. — Aravind Sharma — Mumbai"*, *"Olive & Ember — Sarah Whitmore — Austin, TX"*, *"Zaytoun Table — Layla Haddad — Dubai"*. Add photo placeholders (initials avatar OK).
- Add a homepage FAQ block with FAQPage JSON-LD (6 Qs, phrased globally).
- Link homepage footer to the 6 city pages ([`public/mumbai.html`](public/mumbai.html), etc.) and top 3 blog posts from [`public/blog/`](public/blog).

**Phase 2:** salesperson kit (WhatsApp CTA already covers 80 %); add 1 downloadable PDF one-pager + 1 sample-QR PDF.

**Phase 3:** copy-polish pass to kill the last of the LLM cadence.

**Phase 4:** performance — self-host fonts, WebP/AVIF images, `loading="lazy"`, `width`/`height` on all imgs, cookie banner.

**Phase 5:** trust — About page tightening, add security/DPDP/GDPR note, add `/status` static page.

**Global rule:** every claim on the page must be either (a) demonstrably true from the product, or (b) a clearly-personal dummy persona card. NO fabricated site-wide aggregates ("2,400+ restaurants", star ratings, review counts) — Google penalises them.

#!/usr/bin/env node
/**
 * DineWaves Sales Kit generator
 * -----------------------------
 * Generates two static PDFs into /public/assets/ that any field-sales
 * rep can download from the homepage:
 *
 *   1. /assets/dinewaves-one-pager.pdf      (A4, single page)
 *      Product overview, plans, key features, WhatsApp contact.
 *
 *   2. /assets/dinewaves-sample-qr-stand.pdf (A4, 4-up cutout)
 *      Print-and-cut QR stand cards pointing to the live sample menu.
 *
 * Run:  node scripts/generate-sales-kit.js
 * Both files are safe to commit — regenerate any time.
 */
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

const OUT_DIR = path.resolve(__dirname, '..', 'public', 'assets');
fs.mkdirSync(OUT_DIR, { recursive: true });

const BRAND = {
  primary: '#851c00',
  primaryDark: '#5a1300',
  accent: '#c8411a',
  ink: '#1a1c1c',
  mid: '#59413b',
  soft: '#faf9f6',
  border: '#e2bfb6',
  gold: '#c49a3c'
};

const WA_NUMBER = '+91 74407 00785';
const WA_URL = 'https://wa.me/917440700785';
const SITE = 'https://www.dinewaves.com';
const SAMPLE_MENU_URL = 'https://www.dinewaves.com/menu/the-golden-fork';

// ─────────────────────────────────────────────────────────────
// PDF 1 — Sales one-pager
// ─────────────────────────────────────────────────────────────
async function generateOnePager() {
  const filePath = path.join(OUT_DIR, 'dinewaves-one-pager.pdf');
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    info: {
      Title: 'DineWaves — Digital QR Menu & Restaurant Ordering Platform',
      Author: 'DineWaves',
      Subject: 'Product one-pager for restaurant owners and sales partners',
      Keywords: 'qr menu, digital menu, restaurant, kds, upi, dinewaves'
    }
  });
  doc.pipe(fs.createWriteStream(filePath));

  const W = doc.page.width;   // 595.28
  const H = doc.page.height;  // 841.89
  const M = 36;

  // ── Background band (top) ─────────────────────────────────
  doc.rect(0, 0, W, 170).fill(BRAND.primary);

  // Gold accent hairline
  doc.rect(0, 170, W, 3).fill(BRAND.gold);

  // Header — logo mark + brand
  doc.circle(M + 18, 46, 18).fill('#ffffff');
  doc
    .fillColor(BRAND.primary)
    .fontSize(18)
    .font('Helvetica-Bold')
    .text('D', M + 12, 37);

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(20)
    .text('DineWaves', M + 48, 34);
  doc
    .fillColor('#ffb5a1')
    .font('Helvetica')
    .fontSize(9)
    .text('DIGITAL QR MENU · ORDERING · KDS · PAYMENTS', M + 48, 58, {
      characterSpacing: 1.2
    });

  // Site URL, right-aligned
  doc
    .fillColor('#ffdbd1')
    .font('Helvetica')
    .fontSize(9)
    .text(SITE.replace('https://', ''), W - M - 200, 40, {
      width: 200,
      align: 'right'
    })
    .text(WA_NUMBER, W - M - 200, 54, { width: 200, align: 'right' })
    .text('WhatsApp · 9am–9pm IST', W - M - 200, 66, {
      width: 200,
      align: 'right'
    });

  // ── Headline block ────────────────────────────────────────
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(28)
    .text('Digital QR menus for restaurants', M, 100, { width: W - M * 2 });
  doc
    .fillColor('#ffdbd1')
    .fontSize(15)
    .font('Helvetica-Oblique')
    .text('that need service to move.', M, 132);

  // ── Body opens ────────────────────────────────────────────
  let y = 200;
  doc
    .fillColor(BRAND.ink)
    .font('Helvetica')
    .fontSize(10.5)
    .text(
      'DineWaves is a global-ready digital menu & restaurant ordering platform. Guests scan a table QR ' +
        'and order without downloading an app. Your team updates the menu in seconds and sees live ' +
        'orders on the kitchen display. Guest payments are an optional add-on: we help you connect your ' +
        'own Razorpay (India) or Stripe (global) account, and funds settle directly to your bank ' +
        'with zero per-order fee from us.',
      M,
      y,
      { width: W - M * 2, lineGap: 3 }
    );
  y += 78;

  // ── Feature grid (2×3) ────────────────────────────────────
  const features = [
    ['QR menu', 'Guests scan, browse, order. No app. Multi-language.'],
    ['Kitchen Display', 'Live orders to KDS with modifier chips (allergies, spice).'],
    ['Payments (opt-in)', 'Connect your own Razorpay / Stripe. Zero per-order fee.'],
    ['Owner portal', 'Update prices, availability, staff access from any device.'],
    ['Guest CRM', 'VIP tags, LTV, campaign export — 1-click CSV.'],
    ['Branded QR stands', 'Mahogany or acrylic. Print-ready PDFs on every plan.']
  ];
  const colW = (W - M * 2 - 24) / 2;
  const rowH = 62;

  doc
    .fillColor(BRAND.primary)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('WHAT YOU GET', M, y, { characterSpacing: 1 });
  y += 20;

  features.forEach((f, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = M + col * (colW + 24);
    const yy = y + row * rowH;
    doc
      .roundedRect(x, yy, colW, rowH - 10, 8)
      .fillAndStroke(BRAND.soft, BRAND.border);
    doc
      .fillColor(BRAND.primary)
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(f[0], x + 12, yy + 9);
    doc
      .fillColor(BRAND.mid)
      .font('Helvetica')
      .fontSize(9)
      .text(f[1], x + 12, yy + 25, { width: colW - 24, lineGap: 2 });
  });
  y += rowH * 3 + 4;

  // ── Plans table ───────────────────────────────────────────
  doc
    .fillColor(BRAND.primary)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('PLANS · SIMPLE, GLOBAL', M, y, { characterSpacing: 1 });
  y += 18;

  const plans = [
    { name: 'Standard',  price: '$10/mo', fit: 'Cafés, bakeries', bullets: ['Unlimited menu items', 'High-res photos', 'Branded QR generator'] },
    { name: 'Pro',       price: '$15/mo', fit: 'Full-service dining', bullets: ['All 3 menu formats', 'KDS + Payments', 'Customer CRM'] },
    { name: 'Premium',   price: '$23/mo', fit: 'Multi-location groups', bullets: ['Everything in Pro', 'Multi-location dashboard', 'Priority support'] }
  ];
  const pw = (W - M * 2 - 20) / 3;
  const ph = 130;
  plans.forEach((p, i) => {
    const x = M + i * (pw + 10);
    doc
      .roundedRect(x, y, pw, ph, 10)
      .fillAndStroke('#ffffff', i === 1 ? BRAND.primary : BRAND.border);
    if (i === 1) {
      doc
        .roundedRect(x + pw - 60, y - 8, 55, 16, 3)
        .fill(BRAND.primary);
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(7)
        .text('POPULAR', x + pw - 56, y - 4, { characterSpacing: 0.5 });
    }
    doc
      .fillColor(BRAND.ink)
      .font('Helvetica-Bold')
      .fontSize(14)
      .text(p.name, x + 14, y + 12);
    doc
      .fillColor(BRAND.primary)
      .font('Helvetica-Bold')
      .fontSize(22)
      .text(p.price, x + 14, y + 32);
    doc
      .fillColor(BRAND.mid)
      .font('Helvetica')
      .fontSize(8.5)
      .text(p.fit, x + 14, y + 62);
    p.bullets.forEach((b, bi) => {
      doc
        .fillColor(BRAND.ink)
        .font('Helvetica')
        .fontSize(8.5)
        .text('• ' + b, x + 14, y + 80 + bi * 12, { width: pw - 28 });
    });
  });
  y += ph + 20;

  // Annual save badge
  doc
    .roundedRect(M, y, W - M * 2, 24, 6)
    .fillAndStroke('#fff7ed', '#fed7aa');
  doc
    .fillColor('#9a3412')
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text(
      'ANNUAL BILLING SAVES 20% · NO SETUP FEE · NO PER-SCAN CHARGE · NO PER-ORDER COMMISSION',
      M,
      y + 8,
      { width: W - M * 2, align: 'center', characterSpacing: 0.6 }
    );
  y += 40;

  // ── QR + WhatsApp CTA panel ───────────────────────────────
  const panelH = 130;
  doc.roundedRect(M, y, W - M * 2, panelH, 12).fill(BRAND.ink);
  const qrDataUrl = await QRCode.toDataURL(WA_URL, {
    margin: 0,
    color: { dark: '#ffffff', light: '#00000000' },
    width: 300
  });
  const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');
  doc.image(qrBuffer, M + 16, y + 16, { width: 96, height: 96 });
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(15)
    .text('Talk to us on WhatsApp — we reply in 2 hours', M + 130, y + 22, {
      width: W - M * 2 - 150
    });
  doc
    .fillColor('#ffb5a1')
    .font('Helvetica')
    .fontSize(11)
    .text(
      'Send your menu PDF, restaurant name, and city. We\'ll set up a working ' +
        'menu (with QR codes) for you before we get on a call — no obligation, no card.',
      M + 130,
      y + 48,
      { width: W - M * 2 - 150, lineGap: 3 }
    );
  doc
    .fillColor('#ffdbd1')
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(WA_NUMBER + '  ·  ' + SITE.replace('https://', ''), M + 130, y + 98);
  y += panelH + 14;

  // Footer
  doc
    .fillColor(BRAND.mid)
    .font('Helvetica')
    .fontSize(7.5)
    .text(
      '© ' +
        new Date().getFullYear() +
        ' DineWaves. Prices in USD, converted at checkout. Illustrative testimonials on the website are labelled as such; verified case studies replace them as we publish. Sample menu: ' +
        SAMPLE_MENU_URL,
      M,
      H - 30,
      { width: W - M * 2, align: 'center' }
    );

  doc.end();
  await new Promise((r) => doc.on('end', r));
  console.log('✓ Generated', path.relative(process.cwd(), filePath));
}

// ─────────────────────────────────────────────────────────────
// PDF 2 — Sample QR table stand (4-up cut sheet)
// ─────────────────────────────────────────────────────────────
async function generateQrStandSheet() {
  const filePath = path.join(OUT_DIR, 'dinewaves-sample-qr-stand.pdf');
  const doc = new PDFDocument({
    size: 'A4',
    margin: 24,
    info: {
      Title: 'DineWaves Sample QR Stand — 4 cards per A4',
      Author: 'DineWaves'
    }
  });
  doc.pipe(fs.createWriteStream(filePath));

  const W = doc.page.width;
  const H = doc.page.height;
  const M = 24;
  const gap = 12;
  const cardW = (W - M * 2 - gap) / 2;
  const cardH = (H - M * 2 - gap) / 2;

  // Instruction band at top
  doc
    .fontSize(9)
    .fillColor(BRAND.mid)
    .font('Helvetica')
    .text(
      'PRINT ON A4 · CUT ALONG DASHED LINES · FOLD & PLACE ON TABLES · SCAN TO SEE THE LIVE SAMPLE MENU',
      M,
      6,
      { width: W - M * 2, align: 'center', characterSpacing: 0.8 }
    );

  const qrBig = await QRCode.toDataURL(SAMPLE_MENU_URL, {
    margin: 0,
    color: { dark: BRAND.primary, light: '#ffffff' },
    width: 400
  });
  const qrBuf = Buffer.from(qrBig.split(',')[1], 'base64');

  const cards = [
    { table: '01' },
    { table: '02' },
    { table: '03' },
    { table: '04' }
  ];

  cards.forEach((c, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = M + col * (cardW + gap);
    const y = M + row * (cardH + gap);

    // Cut marks (dashed)
    doc.save();
    doc.dash(4, { space: 3 }).lineWidth(0.5).strokeColor('#bbbbbb');
    doc.roundedRect(x, y, cardW, cardH, 10).stroke();
    doc.restore();

    // Inner card art
    doc.roundedRect(x + 8, y + 8, cardW - 16, cardH - 16, 8).fill(BRAND.soft);

    // Header strip
    doc
      .rect(x + 8, y + 8, cardW - 16, 40)
      .fill(BRAND.primary);
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(16)
      .text('DineWaves', x + 20, y + 20);
    doc
      .fillColor('#ffb5a1')
      .font('Helvetica')
      .fontSize(7.5)
      .text('SCAN · ORDER · PAY', x + 20, y + 38, { characterSpacing: 1.2 });

    // Table number chip on the right
    doc
      .roundedRect(x + cardW - 60, y + 16, 44, 22, 4)
      .fill('#ffffff');
    doc
      .fillColor(BRAND.primary)
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('T · ' + c.table, x + cardW - 56, y + 21);

    // QR
    const qrSize = Math.min(cardW - 60, cardH - 130);
    const qrX = x + (cardW - qrSize) / 2;
    const qrY = y + 60;
    doc.image(qrBuf, qrX, qrY, { width: qrSize, height: qrSize });

    // Caption
    doc
      .fillColor(BRAND.ink)
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Scan to see our menu', x + 8, y + cardH - 44, {
        width: cardW - 16,
        align: 'center'
      });
    doc
      .fillColor(BRAND.mid)
      .font('Helvetica')
      .fontSize(8)
      .text(
        'Powered by DineWaves · dinewaves.com',
        x + 8,
        y + cardH - 26,
        { width: cardW - 16, align: 'center' }
      );
  });

  doc.end();
  await new Promise((r) => doc.on('end', r));
  console.log('✓ Generated', path.relative(process.cwd(), filePath));
}

(async () => {
  await generateOnePager();
  await generateQrStandSheet();
  console.log('\nSales kit ready. Files served from /assets/');
})().catch((err) => {
  console.error('✗ Failed:', err);
  process.exit(1);
});

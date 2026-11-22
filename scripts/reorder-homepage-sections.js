#!/usr/bin/env node
/**
 * Reorder <section> blocks inside <main>...</main> of public/index.html
 * to a coherent landing-page narrative.
 *
 * Uses a proper balanced <section>/</section> depth counter — nested
 * sections stay attached to their parent. Top-level sections are the
 * only ones reordered.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'public', 'index.html');

// Target flow (attention → intent → close).
// Unknown / anonymous sections preserve their original relative order at the end.
const TARGET_ORDER = [
  'hero',
  'problem',
  'solution',
  'operations',
  'owner-controls',
  'peak-service',
  'fit-guide',
  'payments',
  'pricing',
  'demo',
  'evidence',
  'proof',
  'launch',
  'sales-kit',
  'testimonials',   // moved to bottom per user request
  'faq',            // moved to bottom per user request
  'final-cta',
  'calculator'
];

let html = fs.readFileSync(FILE, 'utf8');
const mainRe = /(<main[^>]*>)([\s\S]*?)(<\/main>)/i;
const m = html.match(mainRe);
if (!m) { console.error('❌ No <main>...</main>'); process.exit(1); }
const [_, openMain, mainInner, closeMain] = m;

// Tokenise: find every <section...> and </section> occurrence, ordered.
const TOKEN_RE = /<section\b[^>]*>|<\/section>/gi;
const tokens = [];
let tm;
while ((tm = TOKEN_RE.exec(mainInner)) !== null) {
  tokens.push({ text: tm[0], index: tm.index, isOpen: !tm[0].startsWith('</') });
}

// Walk with depth counter; slice top-level sections.
const sections = [];          // { id, body, startInMain, endInMain }
const gaps = [];              // raw HTML between top-level sections (and head/tail)
let depth = 0;
let sectionStart = -1;
let cursor = 0;

for (const t of tokens) {
  if (t.isOpen) {
    if (depth === 0) {
      // gap between previous top-level end (or main start) and this open tag
      gaps.push(mainInner.slice(cursor, t.index));
      sectionStart = t.index;
    }
    depth++;
  } else {
    depth--;
    if (depth === 0) {
      const end = t.index + t.text.length;
      const body = mainInner.slice(sectionStart, end);
      const idMatch = body.match(/^<section\b[^>]*\bid=["']([^"']+)["']/);
      sections.push({ id: idMatch ? idMatch[1] : null, body });
      cursor = end;
      sectionStart = -1;
    } else if (depth < 0) {
      console.error('❌ Unbalanced </section> at index', t.index);
      process.exit(1);
    }
  }
}
gaps.push(mainInner.slice(cursor));   // trailing gap

console.log(`Found ${sections.length} top-level <section> blocks`);
sections.forEach((s, i) => console.log(`  ${i + 1}. #${s.id || '(no-id)'}`));

// Bucket by id, preserve original order for buckets with multiple entries
const byId = new Map();
for (let i = 0; i < sections.length; i++) {
  const key = sections[i].id || `__anon_${i}`;
  if (!byId.has(key)) byId.set(key, []);
  byId.get(key).push(sections[i]);
}

const ordered = [];
const seen = new Set();
for (const id of TARGET_ORDER) {
  if (byId.has(id)) {
    ordered.push(...byId.get(id));
    seen.add(id);
  }
}
// Append leftovers in original order
for (let i = 0; i < sections.length; i++) {
  const key = sections[i].id || `__anon_${i}`;
  if (seen.has(key)) continue;
  ordered.push(sections[i]);
  seen.add(key);
}

console.log('\nNew order:');
ordered.forEach((s, i) => console.log(`  ${i + 1}. #${s.id || '(no-id)'}`));

if (ordered.length !== sections.length) {
  console.error(`❌ Count mismatch: original=${sections.length} new=${ordered.length}`);
  process.exit(1);
}

// Rebuild main inner: preserve original head-gap and tail-gap, join sections with a uniform gap
// gaps.length === sections.length + 1
const headGap = gaps[0];
const tailGap = gaps[gaps.length - 1];
const midGap = '\n\n        ';   // 8-space indent matches original section indentation
const rebuiltInner = headGap + ordered.map(s => s.body).join(midGap) + tailGap;

// Sanity check: rebuilt inner should have same token count.
const originalTokens = mainInner.match(TOKEN_RE) || [];
const rebuiltTokens  = rebuiltInner.match(TOKEN_RE) || [];
if (originalTokens.length !== rebuiltTokens.length) {
  console.error(`❌ Section token count changed: orig=${originalTokens.length} new=${rebuiltTokens.length}. Aborting.`);
  process.exit(1);
}

const rebuiltHtml = html.replace(mainRe, () => openMain + rebuiltInner + closeMain);
fs.writeFileSync(FILE, rebuiltHtml, 'utf8');
console.log(`\n✓ Wrote reordered ${path.relative(process.cwd(), FILE)}`);
console.log(`   Original main-inner length: ${mainInner.length} → ${rebuiltInner.length} chars`);

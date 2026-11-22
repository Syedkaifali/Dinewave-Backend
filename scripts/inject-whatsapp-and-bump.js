#!/usr/bin/env node
/**
 * 1. Ensure every public/*.html loads /js/dw-whatsapp.js (injects before </body> once).
 * 2. Bump polish.css cache-buster version.
 * 3. Bump tailwind.min.css cache-buster version.
 *
 * Skips index-old.html, apple-vision/, v2-ultimate/.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'public');
const V = Date.now();

const SKIP_FILES = new Set(['index-old.html']);
const SKIP_DIRS = ['v2-ultimate', 'apple-vision'];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const files = walk(ROOT).filter((f) => {
  const rel = path.relative(ROOT, f);
  if (SKIP_FILES.has(path.basename(f))) return false;
  if (SKIP_DIRS.some((d) => rel.startsWith(d + path.sep))) return false;
  return true;
});

let changed = 0;
const WA_SCRIPT_RE = /<script[^>]+src=["']\/js\/dw-whatsapp\.js[^"']*["'][^>]*>\s*<\/script>/gi;
const CK_SCRIPT_RE = /<script[^>]+src=["']\/js\/dw-cookie\.js[^"']*["'][^>]*>\s*<\/script>/gi;
const NEW_WA_TAG = `<script src="/js/dw-whatsapp.js?v=${V}" defer></script>`;
const NEW_CK_TAG = `<script src="/js/dw-cookie.js?v=${V}" defer></script>`;

// Add loading="lazy" + decoding="async" to <img> tags that don't yet have them.
// Skip images that already opt out with fetchpriority="high" or eager.
function addLazyLoad(src) {
  return src.replace(/<img\b([^>]*?)>/gi, function (full, attrs) {
    if (/\bloading=/i.test(attrs)) return full;
    if (/\bfetchpriority=["']?high/i.test(attrs)) return full;
    // Skip inline SVG-ish attribute soups; only match real HTML imgs
    return '<img' + attrs + ' loading="lazy" decoding="async">';
  });
}

for (const file of files) {
  let src = fs.readFileSync(file, 'utf8');
  const before = src;

  // Bump polish.css version
  src = src.replace(
    /href=["']\/css\/polish\.css(\?[^"']*)?["']/g,
    `href="/css/polish.css?v=${V}"`
  );
  // Bump tailwind.min.css version
  src = src.replace(
    /href=["']\/css\/tailwind\.min\.css(\?[^"']*)?["']/g,
    `href="/css/tailwind.min.css?v=${V}"`
  );

  // Inject or refresh the WhatsApp + Cookie script tags (right before </body>)
  if (WA_SCRIPT_RE.test(src)) {
    src = src.replace(WA_SCRIPT_RE, NEW_WA_TAG);
  } else if (src.includes('</body>')) {
    src = src.replace(/<\/body>/i, `    ${NEW_WA_TAG}\n</body>`);
  }
  if (CK_SCRIPT_RE.test(src)) {
    src = src.replace(CK_SCRIPT_RE, NEW_CK_TAG);
  } else if (src.includes('</body>')) {
    src = src.replace(/<\/body>/i, `    ${NEW_CK_TAG}\n</body>`);
  }

  // Add loading="lazy" + decoding="async" to <img> tags that don't have them
  src = addLazyLoad(src);

  if (src !== before) {
    fs.writeFileSync(file, src, 'utf8');
    changed++;
    console.log('✓', path.relative(process.cwd(), file));
  }
}

console.log(`\nDone. ${changed} file(s) updated.  Cache-bust v=${V}`);

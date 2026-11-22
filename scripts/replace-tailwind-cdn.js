#!/usr/bin/env node
/**
 * Replace `<script src="https://cdn.tailwindcss.com..."></script>`
 * with `<link rel="stylesheet" href="/css/tailwind.min.css?v=..."/>`
 * in every HTML file under public/.
 *
 * Also strips the `<script id="tailwind-config">...</script>` block since
 * config is now compiled into the CSS.
 *
 * Safe to run multiple times (idempotent).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'public');
const VERSION = Date.now();
const REPLACEMENT_LINK = `<link rel="stylesheet" href="/css/tailwind.min.css?v=${VERSION}"/>`;

// Regexes
const CDN_SCRIPT_RE = /<script\s+src=["']https:\/\/cdn\.tailwindcss\.com[^"']*["']\s*><\/script>/gi;
const CONFIG_SCRIPT_RE =
  /<script\s+id=["']tailwind-config["'][^>]*>[\s\S]*?<\/script>/gi;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

// Skip these (legacy / archived / experimental)
const SKIP = new Set([
  'index-old.html'
]);
const SKIP_DIRS = ['v2-ultimate', 'apple-vision'];

const files = walk(ROOT).filter((f) => {
  const rel = path.relative(ROOT, f);
  if (SKIP.has(path.basename(f))) return false;
  if (SKIP_DIRS.some((d) => rel.startsWith(d + path.sep))) return false;
  return true;
});

let changedCount = 0;
for (const file of files) {
  let src = fs.readFileSync(file, 'utf8');
  const before = src;

  // Only insert the link once — remove any previously-inserted versioned link first
  src = src.replace(
    /<link\s+rel=["']stylesheet["']\s+href=["']\/css\/tailwind\.min\.css[^"']*["']\s*\/?>/gi,
    ''
  );

  // Replace CDN script (first occurrence gets the link, subsequent removed)
  let replaced = false;
  src = src.replace(CDN_SCRIPT_RE, () => {
    if (!replaced) {
      replaced = true;
      return REPLACEMENT_LINK;
    }
    return '';
  });

  // Strip config block (compiled into the CSS now)
  src = src.replace(CONFIG_SCRIPT_RE, '');

  if (src !== before) {
    fs.writeFileSync(file, src, 'utf8');
    changedCount++;
    console.log('✓', path.relative(process.cwd(), file));
  }
}

console.log(`\nDone. ${changedCount} file(s) updated.`);

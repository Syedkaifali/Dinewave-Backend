#!/usr/bin/env node
/**
 * Safe brand renamer:  DineWaves / Dinewaves / dinewaves  →  DineWaves / Dinewaves / dinewaves
 *
 * Skips:
 *   • Firebase project ID and any string that contains it (`dinewaves-b0471`, `dinewaves-b0471.firebasestorage.app`)
 *   • Already-plural occurrences (DineWaves / Dinewaves / dinewaves) — handled by negative lookahead
 *   • node_modules, .git, lock files, binaries, the PDF, the audit/portfolio reports
 *   • This script itself
 *
 * Run:  node scripts/brand-rename.js          # dry-run, prints planned changes
 *       node scripts/brand-rename.js --write  # actually writes files
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WRITE = process.argv.includes('--write');

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.firebase', '.vscode', '.kilocode', '.agents',
  'public/video',
]);
const SKIP_FILES = new Set([
  'package-lock.json',
  'menucraft.db',
  'serviceAccountKey.json',           // contains literal project id — leave as-is
  '.firebaserc',                      // points at the immutable Firebase project id
  'scripts/brand-rename.js',          // this script must not be rewritten
  'CODEBASE_AUDIT_2026.md',           // already mentions the new brand correctly
  'DINEWAVES_PORTFOLIO.html',
  'DINEWAVES_PORTFOLIO.pdf',
  'DINEWAVES_FEATURE_PORTFOLIO.md',
]);
const ALLOWED_EXTS = new Set([
  '.html', '.htm', '.css', '.js', '.json', '.md', '.txt', '.xml',
  '.example', '.bak', '.yaml', '.yml', '.ps1',
]);

// Build the replacement regex.
// Three case variants. Each uses a negative lookahead so we don't double-pluralise
// ("DineWaves" → "DineWavess") and so we leave the Firebase project ID alone.
//
// Negative lookahead breakdown:
//   (?!s)             — already-plural form (no s, won't match if next char IS s)
//   (?!-b0471)        — Firebase project id "dinewaves-b0471"
//   (?!_dev|_development) — leftover dev DB names in .env.bak
const REPLACERS = [
  { re: /DineWaves(?!s)(?!-b0471)(?!_dev|_development)/g, to: 'DineWaves' },
  { re: /Dinewaves(?!s)(?!-b0471)(?!_dev|_development)/g, to: 'Dinewaves' },
  { re: /dinewaves(?!s)(?!-b0471)(?!_dev|_development)/g, to: 'dinewaves' },
];

let touched = 0;
let totalReplacements = 0;
const samples = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.relative(ROOT, abs);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || SKIP_DIRS.has(rel)) continue;
      walk(abs);
      continue;
    }
    if (SKIP_FILES.has(entry.name) || SKIP_FILES.has(rel)) continue;
    const ext = path.extname(entry.name);
    if (!ALLOWED_EXTS.has(ext)) continue;
    processFile(abs, rel);
  }
}

function processFile(abs, rel) {
  let src;
  try { src = fs.readFileSync(abs, 'utf8'); }
  catch { return; }
  let next = src;
  let fileCount = 0;
  for (const r of REPLACERS) {
    next = next.replace(r.re, (m) => { fileCount++; totalReplacements++; return r.to; });
  }
  if (fileCount === 0) return;
  touched++;
  if (samples.length < 8) {
    // grab first changed line as a peek
    const oldLines = src.split('\n');
    const newLines = next.split('\n');
    for (let i = 0; i < oldLines.length; i++) {
      if (oldLines[i] !== newLines[i]) {
        samples.push(`${rel}:${i+1}\n  - ${oldLines[i].trim()}\n  + ${newLines[i].trim()}`);
        break;
      }
    }
  }
  if (WRITE) fs.writeFileSync(abs, next, 'utf8');
}

walk(ROOT);

console.log(`${WRITE ? '✓ Wrote' : '› Would write'}  ${touched}  files`);
console.log(`${WRITE ? '✓ Made' : '› Would make'}  ${totalReplacements}  replacements`);
console.log('\nSample diffs:\n' + samples.join('\n\n'));
if (!WRITE) console.log('\n(re-run with --write to apply)');

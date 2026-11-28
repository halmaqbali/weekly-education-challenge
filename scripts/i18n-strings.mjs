// Lists the English interface strings passed to t() / translate() in the
// participant-facing code, so the Arabic dictionary can be checked for gaps.
// Usage: node scripts/i18n-strings.mjs [--missing]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(process.cwd(), 'src');
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (!p.endsWith(join('pages', 'admin'))) walk(p); }
    else if (/\.(ts|tsx)$/.test(name)) files.push(p);
  }
})(root);

export function collectStrings() {
  const found = new Set();
  const re = /\b(?:t|translate)\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(re)) found.add((m[1] ?? m[2]).replace(/\\(['"\\])/g, '$1'));
  }
  return [...found].sort();
}

if (process.argv[1]?.endsWith('i18n-strings.mjs')) {
  const strings = collectStrings();
  if (process.argv.includes('--missing')) {
    const ar = readFileSync(join(root, 'i18n', 'ar.ts'), 'utf8');
    const missing = strings.filter((s) => !ar.includes(JSON.stringify(s)));
    console.log(missing.join('\n'));
    process.exit(missing.length ? 1 : 0);
  }
  console.log(strings.join('\n'));
}

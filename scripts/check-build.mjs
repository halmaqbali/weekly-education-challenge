// Verifies the production build is ready for GitHub Pages and leaks no secrets.
// Usage: VITE_BASE_PATH=/<repo>/ npm run build && npm run test:build
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const base = (process.env.VITE_BASE_PATH || '/weekly-education-challenge/').replace(/\/?$/, '/');
const failures = [];
const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) failures.push(msg); };

const files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    statSync(p).isDirectory() ? walk(p) : files.push(p);
  }
})(dist);

const index = readFileSync(join(dist, 'index.html'), 'utf8');
check(existsSync(join(dist, '404.html')), '404.html exists for GitHub Pages SPA routing');
check(existsSync(join(dist, '404.html')) && readFileSync(join(dist, '404.html'), 'utf8') === index, '404.html matches index.html');
check(existsSync(join(dist, '.nojekyll')), '.nojekyll exists');
check(index.includes(`src="${base}assets/`), `script assets use the base path ${base}`);
check(index.includes(`href="${base}favicon.svg"`), 'favicon uses the base path');

const text = files.filter((f) => /\.(js|css|html)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
const forbidden = [
  [/service_role/i, 'service-role key reference'],
  [/sb_secret_[A-Za-z0-9]/, 'Supabase secret key'],
  [/\bre_[A-Za-z0-9]{20,}/, 'Resend API key'],
  [/SUPABASE_SERVICE_ROLE_KEY|RESEND_API_KEY|TURNSTILE_SECRET/, 'server-side secret variable name'],
  [/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]*cm9sZSI6InNlcnZpY2Vfcm9sZS/, 'service-role JWT'],
  [/7 place de Fontenoy|wars begin in the minds/i, 'seeded explanation text (answer data must stay in the database)'],
  [/"correct_option"\s*:\s*"[A-D]"/, 'embedded correct answers'],
];
for (const [re, label] of forbidden) check(!re.test(text), `bundle contains no ${label}`);

if (failures.length) { console.error(`\n${failures.length} build check(s) failed`); process.exit(1); }
console.log('\nAll build checks passed');

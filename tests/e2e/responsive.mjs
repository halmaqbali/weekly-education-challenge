// End-to-end responsiveness and GitHub Pages routing test.
//
// 1. Builds the app with the GitHub Pages base path into .tmp/e2e-dist.
// 2. Serves it the way GitHub Pages does (unknown paths get 404.html).
// 3. Drives Chromium with Playwright at phone, tablet and desktop sizes,
//    with Supabase API calls answered by fixtures, and checks that every
//    page renders its key content without horizontal scrolling.
//
// Usage: npm run test:e2e            (add SCREENSHOTS=1 to save docs/screenshots)
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const ROOT = process.cwd();
const BASE = '/weekly-education-challenge/';
const OUT = join(ROOT, '.tmp/e2e-dist');
const SUPABASE = 'https://mock.supabase.co';

execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, {
  stdio: 'inherit',
  env: { ...process.env, VITE_BASE_PATH: BASE, VITE_SUPABASE_URL: SUPABASE, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e', VITE_TURNSTILE_SITE_KEY: '' },
});

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith(BASE)) { res.writeHead(404); res.end('Not found'); return; }
  const rel = normalize(url.pathname.slice(BASE.length) || 'index.html').replace(/^(\.\.[/\\])+/, '');
  let file = join(OUT, rel);
  let status = 200;
  if (!existsSync(file) || statSync(file).isDirectory()) {
    file = existsSync(join(file, 'index.html')) ? join(file, 'index.html') : join(OUT, '404.html');
    status = file.endsWith('404.html') ? 404 : 200;
  }
  res.writeHead(status, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(4180, r));
const ORIGIN = 'http://localhost:4180';

// ---- Fixtures -------------------------------------------------------------
const now = Date.now();
const iso = (ms) => new Date(now + ms).toISOString();
const DAY = 86_400_000;
const quizzes = [
  { id: 'q4', week_number: 4, title: 'Week 4: Education for Peace and Sustainable Development', topic: 'Education for Peace and Sustainable Development', description: 'Global citizenship, sustainability and peace.', opens_at: iso(13 * DAY), closes_at: iso(20 * DAY), phase: 'upcoming', question_count: 5 },
  { id: 'q3', week_number: 3, title: 'Week 3: Digital Education and Artificial Intelligence', topic: 'Digital Education and Artificial Intelligence', description: 'Digital literacy, AI and open resources.', opens_at: iso(6 * DAY), closes_at: iso(13 * DAY), phase: 'upcoming', question_count: 5 },
  { id: 'q2', week_number: 2, title: 'Week 2: Sustainable Development Goal 4', topic: 'Sustainable Development Goal 4', description: 'Explore SDG 4, the global goal for quality education.', opens_at: iso(-DAY), closes_at: iso(6 * DAY), phase: 'open', question_count: 5, my_attempt_status: null },
  { id: 'q1', week_number: 1, title: 'Week 1: Introduction to UNESCO', topic: 'Introduction to UNESCO', description: 'What UNESCO is and how it works.', opens_at: iso(-8 * DAY), closes_at: iso(-DAY), phase: 'closed', question_count: 5, my_attempt_status: 'submitted' },
];
// Arabic versions from the real sample data, matched by the English text.
const sample = JSON.parse(readFileSync(join(ROOT, 'supabase/seed-data/sample-questions.json'), 'utf8'));
const sampleQuestions = sample.weeks.flatMap((w) => w.questions);
for (const q of quizzes) {
  const w = sample.weeks.find((x) => x.week_number === q.week_number);
  Object.assign(q, { title_ar: w.title_ar, topic_ar: w.topic_ar, description_ar: w.description_ar });
}
const overview = { server_time: new Date().toISOString(), quizzes };
const attempt = {
  server_time: new Date().toISOString(), participant_name: 'Amal Al Harthy', quiz: quizzes[2],
  attempt: { id: 'a1', status: 'in_progress', started_at: iso(-3600_000), last_saved_at: iso(-60_000), submitted_at: null, score: null, max_score: 5, percentage: null },
  review_available: false,
  questions: [
    ['Which Sustainable Development Goal focuses on quality education?', ['SDG 2', 'SDG 4', 'SDG 7', 'SDG 13']],
    ['What is the primary objective of SDG 4?', ['Increase industrial production', 'Reduce transportation costs', 'Ensure inclusive and equitable quality education and promote lifelong learning opportunities for all', 'Increase international tourism']],
    ['What does lifelong learning mean?', ['Learning only during childhood', 'Learning only at university', 'Learning only during employment', "Continuing to learn throughout one's life"]],
    ['Which practice supports inclusive education?', ['Providing accessible learning opportunities for students with disabilities', 'Excluding students with learning difficulties', 'Restricting education to selected communities', 'Preventing adults from accessing education']],
    ['What is the target year of the UN 2030 Agenda for Sustainable Development?', ['2025', '2030', '2040', '2050']],
  ].map(([text, opts], i) => ({
    quiz_question_id: `qq${i}`, number: i + 1, question_text: text,
    question_text_ar: sampleQuestions.find((q) => q.question_text === text)?.question_text_ar,
    options: opts.map((t, j) => ({ id: `o${i}${j}`, text: t, text_ar: sampleQuestions.find((q) => q.question_text === text)?.options_ar[j] })),
    selected_option_id: i === 0 ? 'o01' : null, correct_option_id: null, is_correct: null, explanation: null, reference_url: null,
  })),
};
const dashboard = {
  profile: { full_name: 'Amal Al Harthy', email: 'amal@example.org', notifications_opt_in: true, privacy_accepted_at: iso(-20 * DAY), created_at: iso(-20 * DAY) },
  stats: { completed: 1, total_points: 4, perfect_scores: 0, average_score: 4, weeks_participated: 1, current_streak: 1, best_streak: 1 },
  history: [{ quiz_id: 'q1', week_number: 1, title: quizzes[3].title, topic: quizzes[3].topic, status: 'submitted', score: 4, max_score: 5, submitted_at: iso(-5 * DAY), phase: 'closed', review_available: true }],
  achievements: [
    { code: 'first_steps', name: 'First Steps', description: 'Complete your first weekly challenge.', icon: 'sparkles', earned_at: iso(-5 * DAY) },
    { code: 'perfect_score', name: 'Perfect Score', description: 'Answer all five questions correctly in a week.', icon: 'trophy', earned_at: null },
    { code: 'streak_3', name: 'On a Roll', description: 'Take part three weeks in a row.', icon: 'flame', earned_at: null },
    { code: 'dedicated', name: 'Dedicated Learner', description: 'Complete four weekly challenges.', icon: 'book', earned_at: null },
  ],
};
const user = { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'amal@example.org', email_confirmed_at: iso(-20 * DAY), app_metadata: {}, user_metadata: {}, created_at: iso(-20 * DAY) };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = {
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, role: 'authenticated', exp: Math.floor(now / 1000) + 3600 })}.sig`,
  refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(now / 1000) + 3600, user,
};

async function mockSupabase(page) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route(`${SUPABASE}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    const reply = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/rpc/get_quiz_overview')) return reply(overview);
    if (path.endsWith('/rpc/is_admin')) return reply(false);
    if (path.endsWith('/rpc/get_attempt')) return reply(attempt);
    if (path.endsWith('/rpc/get_my_dashboard')) return reply(dashboard);
    if (path.endsWith('/auth/v1/verify')) return reply({ code: 403, error_code: 'otp_expired', msg: 'Email link is invalid or has expired' }, 403);
    if (path.endsWith('/auth/v1/user')) return reply(user);
    return reply({ message: `unmocked ${path}` }, 404);
  });
}

const viewports = [
  { name: 'phone', width: 375, height: 812, isMobile: true, hasTouch: true },
  { name: 'tablet', width: 768, height: 1024, isMobile: true, hasTouch: true },
  { name: 'desktop', width: 1366, height: 900 },
];
const pages = [
  { path: '', expect: 'Weekly Education Knowledge Challenge', role: 'heading', check: async (p) => { await p.getByText('Sustainable Development Goal 4').first().waitFor(); await p.getByText('Quiz closes in').waitFor(); } },
  { path: 'register', expect: 'Join the challenge', role: 'heading' },
  { path: 'sign-in', expect: 'Welcome back', role: 'heading' },
  { path: 'privacy', expect: 'Privacy policy', role: 'heading' },
  { path: 'auth/confirm?token_hash=used&type=email&next=/quiz', expect: 'Confirm sign-in', role: 'heading', check: async (p) => { await p.getByRole('button', { name: 'Confirm and sign in' }).click(); await p.getByRole('heading', { name: 'Link expired' }).waitFor(); } },
  { path: 'quiz', auth: true, expect: 'Question 2 of 5', role: 'text', check: async (p) => { if ((await p.getByRole('radio').count()) !== 4) throw new Error('expected 4 answer options'); } },
  { path: 'dashboard', auth: true, expect: 'Hello, Amal Al Harthy', role: 'heading', check: async (p) => { await p.getByText('Completed quizzes').waitFor(); } },
  { path: 'does-not-exist', expect: 'Page not found', role: 'text' },
];

const browser = await chromium.launch();
const failures = [];
let passed = 0;
const shots = process.env.SCREENSHOTS === '1';
if (shots) mkdirSync(join(ROOT, 'docs/screenshots'), { recursive: true });

for (const vp of viewports) {
  for (const pg of pages) {
    const label = `${vp.name} /${pg.path}`;
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: shots ? 2 : 1 });
    await context.addInitScript(() => localStorage.setItem('wekc.lang', 'en'));
    if (pg.auth) await context.addInitScript((s) => localStorage.setItem('sb-mock-auth-token', s), JSON.stringify(session));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await mockSupabase(page);
    try {
      await page.goto(`${ORIGIN}${BASE}${pg.path}`, { waitUntil: 'networkidle' });
      const target = pg.role === 'heading' ? page.getByRole('heading', { name: pg.expect }).first() : page.getByText(pg.expect).first();
      await target.waitFor({ timeout: 8000 });
      if (pg.check) await pg.check(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) throw new Error(`horizontal overflow of ${overflow}px`);
      if (vp.name === 'phone') {
        const small = await page.evaluate(() => [...document.querySelectorAll('button, a[href], [role=radio], label:has(input[type=radio])')]
          .filter((el) => el.offsetParent !== null && !el.closest('nav, footer, p, .sr-only') && !el.classList.contains('sr-only'))
          .map((el) => [el.textContent?.trim().slice(0, 30) || el.getAttribute('aria-label') || el.tagName, el.getBoundingClientRect().height])
          .filter(([, h]) => h > 0 && h < 32));
        if (small.length > 0) throw new Error(`tap targets smaller than 32px: ${JSON.stringify(small)}`);
      }
      if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
      if (shots && (vp.name !== 'tablet') && ['', 'quiz', 'dashboard', 'register'].includes(pg.path)) {
        await page.screenshot({ path: join(ROOT, `docs/screenshots/${vp.name}-${pg.path || 'home'}.png`), fullPage: vp.name === 'phone' ? false : true });
      }
      passed++;
      console.log(`✓ ${label}`);
    } catch (err) {
      failures.push(`${label}: ${err.message}`);
      console.log(`✗ ${label}: ${err.message}`);
    }
    await context.close();
  }
}

// Arabic, right-to-left: key pages on a phone and a desktop.
// No saved choice here, so these also check that Arabic is the default.
const arabicPages = [
  { path: '', expect: 'تحدي المعرفة التربوية الأسبوعي', role: 'heading', check: async (p) => { await p.getByText('الهدف 4 من أهداف التنمية المستدامة').first().waitFor(); } },
  { path: 'register', expect: 'انضم إلى التحدي', role: 'heading' },
  { path: 'quiz', auth: true, expect: 'السؤال 2 من 5', role: 'text', check: async (p) => { await p.getByText('ما الغاية الرئيسية للهدف 4 من أهداف التنمية المستدامة؟').waitFor(); } },
  { path: 'dashboard', auth: true, expect: 'مرحبًا، Amal Al Harthy', role: 'heading', check: async (p) => { await p.getByText('الخطوات الأولى').waitFor(); } },
  { path: 'privacy', expect: 'سياسة الخصوصية', role: 'heading' },
  { path: 'auth/confirm?token_hash=abc&type=signup', expect: 'أكّد بريدك الإلكتروني', role: 'heading', check: async (p) => { await p.getByRole('button', { name: 'تأكيد والبدء' }).waitFor(); } },
];
for (const vp of viewports.filter((v) => v.name !== 'tablet')) {
  for (const pg of arabicPages) {
    const label = `${vp.name} /${pg.path} (Arabic)`;
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: shots ? 2 : 1 });
    if (pg.auth) await context.addInitScript((s) => localStorage.setItem('sb-mock-auth-token', s), JSON.stringify(session));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await mockSupabase(page);
    try {
      await page.goto(`${ORIGIN}${BASE}${pg.path}`, { waitUntil: 'networkidle' });
      const target = pg.role === 'heading' ? page.getByRole('heading', { name: pg.expect }).first() : page.getByText(pg.expect).first();
      await target.waitFor({ timeout: 8000 });
      if (pg.check) await pg.check(page);
      const dir = await page.evaluate(() => document.documentElement.dir);
      if (dir !== 'rtl') throw new Error(`expected dir=rtl, got ${dir}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) throw new Error(`horizontal overflow of ${overflow}px`);
      if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
      if (shots && ['', 'quiz', 'dashboard'].includes(pg.path)) {
        await page.screenshot({ path: join(ROOT, `docs/screenshots/${vp.name}-${pg.path || 'home'}-ar.png`), fullPage: vp.name === 'phone' ? false : true });
      }
      passed++;
      console.log(`✓ ${label}`);
    } catch (err) {
      failures.push(`${label}: ${err.message}`);
      console.log(`✗ ${label}: ${err.message}`);
    }
    await context.close();
  }
}

// First visit opens in Arabic; the switch changes the page without reloading and is remembered.
{
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await mockSupabase(page);
  try {
    await page.goto(`${ORIGIN}${BASE}`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'تحدي المعرفة التربوية الأسبوعي' }).waitFor({ timeout: 5000 });
    if ((await page.evaluate(() => document.documentElement.dir)) !== 'rtl') throw new Error('first visit is not right-to-left');
    await page.getByRole('button', { name: 'Switch to English' }).tap();
    await page.getByRole('heading', { name: 'Weekly Education Knowledge Challenge' }).waitFor({ timeout: 5000 });
    if ((await page.evaluate(() => document.documentElement.dir)) !== 'ltr') throw new Error('direction did not switch');
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Weekly Education Knowledge Challenge' }).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'التبديل إلى العربية' }).tap();
    await page.getByRole('heading', { name: 'تحدي المعرفة التربوية الأسبوعي' }).waitFor({ timeout: 5000 });
    passed++;
    console.log('✓ phone: language switch');
  } catch (err) {
    failures.push(`language switch: ${err.message}`);
    console.log(`✗ language switch: ${err.message}`);
  }
  await context.close();
}

// Answer selection works by touch on a phone.
{
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => localStorage.setItem('wekc.lang', 'en'));
  await context.addInitScript((s) => localStorage.setItem('sb-mock-auth-token', s), JSON.stringify(session));
  const page = await context.newPage();
  await mockSupabase(page);
  let saved = null;
  await page.route(`${SUPABASE}/rest/v1/rpc/save_answer`, async (route) => { saved = JSON.parse(route.request().postData()); await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ saved_at: new Date().toISOString() }) }); });
  try {
    await page.goto(`${ORIGIN}${BASE}quiz`, { waitUntil: 'networkidle' });
    await page.getByText('Reduce transportation costs').tap();
    await page.getByText('Progress saved').waitFor({ timeout: 5000 });
    if (saved?.p_option_id !== 'o11') throw new Error(`unexpected save payload ${JSON.stringify(saved)}`);
    passed++;
    console.log('✓ phone: tapping an answer saves progress');
  } catch (err) {
    failures.push(`phone tap: ${err.message}`);
    console.log(`✗ phone tap: ${err.message}`);
  }
  await context.close();
}

await browser.close();
server.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

# Weekly Education Knowledge Challenge

A public weekly quiz platform about UNESCO, education and sustainable development, in English and Arabic. Participants register with their name and email (no password), confirm through a secure link, and answer five multiple-choice questions every week. They see their score and full explanations, with official UNESCO and UN references, once the week closes and the administrator publishes the results.

> This is an independent educational initiative. It does not use the UNESCO logo and does not claim affiliation with UNESCO or the United Nations.

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript (strict), Vite, Tailwind CSS 4, React Router |
| Auth | Supabase passwordless email (magic link with `token_hash`, works across devices) |
| Bot protection | Cloudflare Turnstile verified by Supabase Auth, honeypot fields, rate limits |
| Database | Supabase PostgreSQL with Row Level Security on every table |
| Backend logic | `SECURITY DEFINER` SQL functions (grading, scheduling, admin) and Supabase Edge Functions (account deletion, opt-in notifications) |
| Email | Custom SMTP (Resend) for auth emails, Resend API for notifications |
| Hosting | GitHub Pages, deployed by GitHub Actions |

## Features

**Participants**
- English and Arabic: a language switch in the header, full right-to-left layout in Arabic, and questions, answers and explanations shown in the chosen language (English is used where a question has no Arabic version yet). The site opens in Arabic for first-time visitors; a visitor who switches to English keeps that choice on the device, and `?lang=en` opens the site in English.
- Homepage with this week's topic, week number, live countdown (synced to the server clock), previous and upcoming topics, objectives and sign-in.
- Registration (full name, email, privacy consent, optional notification consent), verification email, resend with cooldown, expired-link handling, magic-link sign-in for returning participants.
- Distraction-free quiz: participant name, title, question number, progress bar, Previous / Next, Review Answers, Submit with confirmation. Answers save on every click; participants can leave and resume until closing time.
- Same five questions for everyone each week; question and answer order is randomised per participant and fixed for their attempt.
- Server-side grading, one final submission per participant per quiz (enforced by a unique constraint), score out of 5, percentage, motivational message.
- Scores, review of selected answers, correct answers, explanations, references and score-based badges stay hidden until the quiz closes **and** an administrator publishes its results (Admin > Quizzes > Manage > Publish results). Results can be hidden again.
- Dashboard: current challenge, completed quizzes, scores, total points, average, weeks participated, current and best streak, achievement badges, score chart.
- Account page: edit name, change notification consent, download all personal data (JSON), permanently delete the account.

**Administrators**
- Overview: registered and verified participants, weekly participants, submissions, average score, completion rate, participation and registration trends.
- Arabic versions of questions, answer options, explanations and quiz titles are optional fields in the editors and optional `_ar` columns in CSV/JSON import and export. Changing a translation creates a new question version, like any content edit. The admin area itself is in English.
- Question bank independent of quizzes: create, edit (creates a new version), archive or restore, search and filter by category, topic, difficulty and status, preview, usage history, version history, CSV or JSON import (all-or-nothing with row-level errors), CSV or JSON export.
- Weekly quizzes: create and schedule in Asia/Muscat time, choose five questions manually or automatically (by topic, category, difficulty, avoiding questions used in recent weeks, least-used first), preview with answers, publish, return to draft, close early, delete drafts, publish or hide results. Overlapping schedules are rejected.
- Participants: name, email, verification status, registration date, quizzes, points, history, deletion.
- CSV reports: participants, weekly results, individual answers, participation statistics, question-level performance.
- Settings: reschedule the sample weeks from a chosen start date, grant or revoke administrators, audit log.

## Project structure

```
.
├── .github/workflows/deploy.yml   Test, build and deploy to GitHub Pages
├── docs/                          Setup, deployment, database and launch checklists, screenshots
├── public/                        favicon, .nojekyll
├── scripts/
│   ├── generate-seed.mjs          Builds supabase/seed.sql from the sample JSON
│   ├── test-db.sh                 Throwaway Postgres with migrations and seed (local tests)
│   ├── run-db-tests.sh            Runs the database test suite
│   └── check-build.mjs            GitHub Pages and secret-leak checks on dist/
├── src/
│   ├── components/{ui,layout,auth,quiz,charts}
│   ├── hooks/                     useAuth, useAsync, useCountdown
│   ├── lib/                       env, supabase client, validation, time (Muscat), csv, import parsing, errors
│   ├── pages/                     Home, Register, SignIn, AuthConfirm, Quiz, Dashboard, Account, Privacy
│   │   └── admin/                 Overview, Questions, QuestionEditor, Quizzes, QuizEditor, Participants, Reports, Settings
│   ├── services/                  Thin wrappers around database functions and Edge Functions
│   └── types/domain.ts            Types for every API payload
├── supabase/
│   ├── migrations/                Schema, security (RLS), participant functions, admin functions
│   ├── functions/                 delete-account, notify-participants (Deno)
│   ├── templates/                 Magic-link and confirmation email templates
│   ├── seed-data/sample-questions.json
│   ├── seed.sql                   Generated: categories, badges, 20 questions, 4 sample weeks
│   └── config.toml                Local Supabase CLI settings
└── tests/
    ├── unit/                      Validation, helpers, registration/sign-in/verification pages, quiz UI
    ├── db/                        Integration tests against real Postgres with Supabase roles
    └── e2e/responsive.mjs         Playwright: phone/tablet/desktop, GitHub Pages routing
```

## Quick start (local)

```bash
npm install
cp .env.example .env.local        # add your Supabase URL and publishable key
npm run dev                       # http://localhost:5173
```

With the Supabase CLI you can run everything locally: `supabase start` applies the migrations and seed and gives you a local URL and key. Emails appear in Inbucket at http://localhost:54324.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type check and production build (writes `dist/404.html` for Pages routing) |
| `npm test` | Unit and component tests (Vitest + Testing Library) |
| `npm run test:db` | Starts a local Postgres, applies migrations and seed, runs the database suite |
| `npm run test:build` | Checks `dist/` for base paths, the 404 fallback and leaked secrets or answers |
| `npm run test:e2e` | Builds for GitHub Pages and checks phone, tablet and desktop layouts with Playwright |
| `npm run seed:generate` | Regenerates `supabase/seed.sql` after editing the sample JSON |

## Documentation

- [Supabase setup](docs/SUPABASE_SETUP.md): project, migrations, auth, email templates, Resend SMTP, Turnstile, first administrator, Edge Functions, scheduling.
- [GitHub Pages deployment](docs/DEPLOYMENT.md)
- [Database architecture and security](docs/DATABASE.md)
- [Production launch checklist](docs/PRODUCTION_CHECKLIST.md)

## Security model in brief

- The browser only ever has the Supabase publishable key. Client roles can only `SELECT`, and RLS limits that to the caller's own rows. Every write goes through validated database functions.
- Correct answers live only in `question_answer_keys`, readable by administrators. Participants get questions through `get_attempt()`, which adds the score, correctness, explanations and references only after the quiz closes and its results are published (`weekly_quizzes.results_published_at`). Participants cannot read their own score from `quiz_attempts` before then either. The build check fails if answer data ever lands in the bundle.
- Administrator rights come from `user_roles`, which no client can write, and every admin function checks it on the server.
- Quiz open and close times are enforced in the database from the clock, so a stale status or a manipulated client cannot extend a quiz.
- Questions are versioned and versions are immutable, so editing a question never changes past quizzes or results.

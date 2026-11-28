# GitHub Pages deployment

The workflow in `.github/workflows/deploy.yml` runs on every push to `main`:

1. **test**: type check, unit and component tests, database tests against Postgres 16 (migrations, RLS, grading, scheduling), production build checks and Playwright responsiveness tests.
2. **build**: builds with the base path `/<repo>/` and your public configuration.
3. **deploy**: publishes `dist/` to GitHub Pages.

Pull requests run the tests only.

## One-time setup

1. Push the code to a GitHub repository (default branch `main`).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables** (these values are public by design, so they are *variables*, not secrets):

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` (or the legacy anon key) |
| `VITE_TURNSTILE_SITE_KEY` | Turnstile site key |
| `VITE_ORGANISER_NAME` | Organisation shown in the footer and privacy policy |
| `VITE_CONTACT_EMAIL` | Contact email for privacy requests |

Do not add the service-role key, Resend key, Turnstile secret or any SMTP password to GitHub. The build fails if a secret-looking key is configured as the publishable key, and `npm run test:build` fails if one appears in the bundle.

4. Push to `main` or run the workflow manually (**Actions → Test and deploy → Run workflow**).

## Routing on GitHub Pages

- `VITE_BASE_PATH` is set to `/<repo>/` automatically, so assets and the router basename are correct.
- GitHub Pages has no SPA fallback, so the build writes `404.html` as a copy of `index.html`. Deep links such as `/<repo>/auth/confirm?token_hash=...` load the app, which then shows the right page. The query string is preserved, so email links work.
- `public/.nojekyll` stops Jekyll from processing the output.

## Custom domain

If you add a custom domain (**Settings → Pages → Custom domain**), the site is served from the root: change both `VITE_BASE_PATH` lines in the workflow to `/`, and update the Supabase Site URL and redirect URLs to the new domain.

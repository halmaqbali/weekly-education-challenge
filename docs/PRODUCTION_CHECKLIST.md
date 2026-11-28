# Before launch

Manual configuration that cannot be done from the repository:

- [ ] Supabase project created; migrations and `seed.sql` applied.
- [ ] Auth URL configuration: Site URL and redirect URLs point to the GitHub Pages address.
- [ ] Magic Link and Confirm signup templates replaced with the files in `supabase/templates/`.
- [ ] Resend domain verified (SPF, DKIM, DMARC) and custom SMTP enabled in Supabase.
- [ ] Turnstile widget created; secret key in Supabase Attack Protection; site key in the `VITE_TURNSTILE_SITE_KEY` repository variable.
- [ ] First administrator added with the SQL in SUPABASE_SETUP.md step 6.
- [ ] pg_cron enabled (and `refresh-quiz-statuses` scheduled).
- [ ] Edge Functions deployed and their secrets set; optional weekly notification job scheduled.
- [ ] GitHub repository variables set; Pages source set to GitHub Actions; first deployment green.
- [ ] Organiser name and contact email set; privacy policy text reviewed by whoever is responsible for data protection in your organisation (for Oman, check the Personal Data Protection Law requirements).
- [ ] Sample schedule start date chosen (Admin → Settings), or sample quizzes replaced by real ones.
- [ ] Supabase plan reviewed: free projects pause after inactivity; enable backups (point-in-time recovery on paid plans).
- [ ] End-to-end check on a real phone: register, confirm email, take a quiz, resume, submit, see the dashboard.
- [ ] If you use the UNESCO name in promotion, keep the "independent initiative" wording and do not use the UNESCO logo without authorisation.

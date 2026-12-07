# Supabase setup

Replace `<user>` with your GitHub user or organisation and `<repo>` with the repository name. The site URL will be `https://<user>.github.io/<repo>/`.

## 1. Create the project

1. Create a project at https://supabase.com/dashboard. Choose a region close to your participants (for Oman, `ap-south-1` Mumbai or `me-central-1` if offered).
2. From **Project Settings → API**, note the **Project URL** and the **publishable key** (`sb_publishable_...`, or the legacy `anon` key). Never use the secret / service-role key in the frontend.

## 2. Apply the migrations and seed

With the Supabase CLI:

```bash
npm install -g supabase   # or: brew install supabase/tap/supabase
supabase login
supabase link --project-ref <project-ref>
supabase db push                       # applies supabase/migrations/*
psql "$(supabase db url)" -f supabase/seed.sql   # or paste seed.sql into the SQL editor
```

Without the CLI (simplest): open **SQL Editor → New query**, paste the whole of `supabase/setup.sql` (all migrations plus the seed in one file), and click **Run**. Run it once, on an empty project. After changing migrations or the seed, regenerate it with `npm run setup:sql`.

**Already set up with an earlier `setup.sql`?** To add English + Arabic support, paste `supabase/upgrade-bilingual.sql` into the SQL Editor and click **Run**. It adds the Arabic columns, refreshes the database functions and fills in the Arabic text of the 20 sample questions and four sample weeks. It does not add, delete or reschedule anything, so quizzes, attempts and scores are kept. Only empty Arabic fields are filled, and only on sample content whose English wording is unchanged. It is safe to run more than once and ends with a small table showing how much sample content has Arabic.

The seed creates the four sample weeks starting from the most recent Sunday (Asia/Muscat), so week 1 is open immediately. To choose another start date, sign in as an administrator and use **Admin → Settings → Sample quiz schedule**, or run:

```sql
select private.schedule_sample_quizzes('2027-01-03');
```

## 3. Automatic opening and closing

The database computes each quiz's phase from the clock on every request, so schedules are always enforced. To keep the stored status column tidy as well, enable **pg_cron** (Database → Extensions). The migration schedules `refresh-quiz-statuses` every minute when pg_cron is available. If you enable pg_cron after migrating, run:

```sql
select cron.schedule('refresh-quiz-statuses', '* * * * *', 'select public.refresh_quiz_statuses();');
```

## 4. Authentication settings

**Authentication → Sign In / Providers → Email**
- Enable Email provider: on. Confirm email: on. Secure email change: on.
- Email OTP expiration: 3600 seconds.
- Passwords are not used by the app.

**Authentication → URL Configuration**
- Site URL: `https://<user>.github.io/<repo>/auth/confirm?next=/quiz`
- Redirect URLs: `https://<user>.github.io/<repo>/**` and, for development, `http://localhost:5173/**`

The app always sends `emailRedirectTo = https://<user>.github.io/<repo>/auth/confirm?next=...`. The templates append `&token_hash=...&type=email`, so the redirect must contain a `?` (it does), and the Site URL above is a safe fallback.

**Authentication → Emails → Templates**
- *Magic Link*: subject "Your sign-in link for the Weekly Education Knowledge Challenge", body from `supabase/templates/magic_link.html`.
- *Confirm signup*: subject "Confirm your email for the Weekly Education Knowledge Challenge", body from `supabase/templates/confirmation.html`.

Both templates link to the site's `/auth/confirm` page with `token_hash`, and that page asks the person to press **Confirm** before it uses the token. This matters for work and university mailboxes: Microsoft Outlook Safe Links and similar scanners open every link in an email to check it, and because sign-in links work only once, a link that signed in on open would already be used up when the person clicks it. Do not switch back to `{{ .ConfirmationURL }}`, which is consumed by the scanner's visit.

The templates deliberately do not include the participant's name, so a bot cannot use the name field to inject links into emails sent from your domain.

**Authentication → Rate Limits**: keep the defaults or tighten them, for example 30 emails per hour, 30 verifications per 5 minutes per IP. The app also enforces a 60-second resend cooldown.

**Authentication → Attack Protection**: enable CAPTCHA, provider **Cloudflare Turnstile**, and paste the Turnstile **secret key**. Put the **site key** in the `VITE_TURNSTILE_SITE_KEY` repository variable. Create the Turnstile widget at https://dash.cloudflare.com → Turnstile, with hostname `<user>.github.io`.

## 5. Email delivery with Resend (custom SMTP)

1. Create an account at https://resend.com and add your sending domain (for example `mail.example.org`). Add the DNS records Resend shows (SPF, DKIM and, recommended, DMARC) and wait for **Verified**.
2. Create an API key with **Sending access** only.
3. In Supabase: **Authentication → Emails → SMTP Settings → Enable custom SMTP**
   - Sender email: `challenge@mail.example.org` · Sender name: `Weekly Education Knowledge Challenge`
   - Host `smtp.resend.com` · Port `465` · Username `resend` · Password: the Resend API key
4. Send yourself a test registration and check that the link opens `/auth/confirm` on your Pages site.

The Resend key lives only in Supabase (and in Edge Function secrets below), never in GitHub or the frontend.

## 6. First administrator

Register through the website and confirm your email. Then, in the SQL editor (which runs with full privileges):

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'you@example.org';
```

Sign out and in again; the **Admin** link appears. Further administrators can be granted from **Admin → Settings**.

## 7. Edge Functions

```bash
supabase functions deploy delete-account
supabase functions deploy notify-participants --no-verify-jwt
cp supabase/functions/.env.example supabase/functions/.env   # fill in values; never commit this file
supabase secrets set --env-file supabase/functions/.env
```

- `delete-account`: participants delete their own account from **Account settings**; administrators delete participants from **Admin → Participants**. Deleting the auth user cascades to the profile, attempts, answers and badges.
- `notify-participants`: emails only participants who opted in, once per quiz. Call it as an administrator, or schedule it. Example pg_cron job (needs the `pg_net` extension) running Sundays at 00:05 Muscat (20:05 UTC Saturday):

```sql
select cron.schedule('weekly-notify', '5 20 * * 6', $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/notify-participants',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<NOTIFY_CRON_SECRET>'),
    body := '{}'::jsonb);
$$);
```

Store the cron secret with Supabase Vault for production rather than in the job text if you prefer.

## 8. Data deletion procedure

- Participant self-service: **Account → Delete my account** (type DELETE).
- Request by email: an administrator deletes the participant in **Admin → Participants**. The action is recorded in the audit log with the actor; the deleted person's data is removed.
- Data export: **Account → Download my data** returns every stored field as JSON.

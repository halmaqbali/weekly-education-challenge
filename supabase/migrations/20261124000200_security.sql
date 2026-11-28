-- =====================================================================
-- Security helpers, signup trigger, Row Level Security and privileges
-- =====================================================================

-- ---------------------------------------------------------------------
-- Authorization helpers
-- ---------------------------------------------------------------------
-- Admin status comes only from public.user_roles, which no client can write.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = auth.uid() and r.role = 'admin'
  );
$$;

create or replace function private.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1 from public.user_roles r where r.user_id = v_uid and r.role = 'admin'
  ) then
    raise exception 'Administrator privileges required' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Returns the caller's id, requiring a signed-in user with a confirmed email.
create or replace function private.require_verified_user()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null
  ) then
    raise exception 'Email address not verified' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function private.log_audit(
  p_action text, p_entity_type text, p_entity_id text, p_details jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;

-- Fixed-window rate limiter keyed on the caller.
create or replace function private.check_rate_limit(p_action text, p_max integer, p_window interval)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid);
  v_window timestamptz := date_bin(p_window, now(), timestamptz '2000-01-01');
  v_hits   integer;
begin
  insert into private.rate_limits as rl (user_id, action, window_start, hits)
  values (v_uid, p_action, v_window, 1)
  on conflict (user_id, action, window_start) do update set hits = rl.hits + 1
  returning hits into v_hits;

  if v_hits > p_max then
    raise exception 'Too many requests. Please wait a moment and try again.'
      using errcode = 'PT429';
  end if;

  -- Opportunistic cleanup of stale windows.
  if random() < 0.01 then
    delete from private.rate_limits where window_start < now() - interval '1 day';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Participant name validation (shared by signup trigger and profile RPC)
-- ---------------------------------------------------------------------
-- Rejects names that look like spam payloads (links, markup). Bots commonly
-- abuse signup forms to inject URLs into transactional emails.
create or replace function private.clean_full_name(p_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if char_length(v) < 2 or char_length(v) > 120 then
    raise exception 'Full name must be between 2 and 120 characters' using errcode = '22023';
  end if;
  if v ~* '(https?:|www\.|://|[<>{}\[\]\\/@]|\.(com|net|org|ru|xyz|top|io)\b)' then
    raise exception 'Full name contains characters that are not allowed' using errcode = '22023';
  end if;
  if v !~ '^[[:alpha:]]' then
    raise exception 'Full name must start with a letter' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- ---------------------------------------------------------------------
-- Profile creation on signup
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta     jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name     text;
  v_privacy  boolean := coalesce((v_meta ->> 'privacy_accepted')::boolean, false);
  v_notify   boolean := coalesce((v_meta ->> 'notifications_opt_in')::boolean, false);
begin
  if v_meta ? 'full_name' then
    v_name := private.clean_full_name(v_meta ->> 'full_name');
  else
    -- Users created by an administrator from the dashboard.
    v_name := initcap(split_part(coalesce(new.email, 'Participant'), '@', 1));
    if char_length(v_name) < 2 then v_name := 'Participant'; end if;
  end if;

  insert into public.profiles (
    id, full_name, privacy_accepted_at, privacy_policy_version,
    notifications_opt_in, notifications_opt_in_at
  ) values (
    new.id, v_name,
    case when v_privacy then now() end,
    case when v_privacy then coalesce(v_meta ->> 'privacy_policy_version', '1.0') end,
    v_notify and v_privacy,
    case when v_notify and v_privacy then now() end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles                 enable row level security;
alter table public.user_roles               enable row level security;
alter table public.categories               enable row level security;
alter table public.questions                enable row level security;
alter table public.question_versions        enable row level security;
alter table public.question_options         enable row level security;
alter table public.question_answer_keys     enable row level security;
alter table public.weekly_quizzes           enable row level security;
alter table public.weekly_quiz_questions    enable row level security;
alter table public.quiz_attempts            enable row level security;
alter table public.participant_answers      enable row level security;
alter table public.achievements             enable row level security;
alter table public.participant_achievements enable row level security;
alter table public.audit_logs               enable row level security;
alter table public.app_settings             enable row level security;

-- Profiles: participants see only themselves; administrators see everyone.
-- All writes go through SECURITY DEFINER functions.
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy user_roles_select_own_or_admin on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy categories_select_all on public.categories
  for select to anon, authenticated using (true);

-- Question bank: administrators only. Participants never read these tables
-- directly; quiz content is served by functions that strip answer keys.
create policy questions_admin_select on public.questions
  for select to authenticated using ((select public.is_admin()));
create policy question_versions_admin_select on public.question_versions
  for select to authenticated using ((select public.is_admin()));
create policy question_options_admin_select on public.question_options
  for select to authenticated using ((select public.is_admin()));
create policy question_answer_keys_admin_select on public.question_answer_keys
  for select to authenticated using ((select public.is_admin()));
create policy weekly_quiz_questions_admin_select on public.weekly_quiz_questions
  for select to authenticated using ((select public.is_admin()));

-- Quizzes: anyone may see quizzes that are no longer drafts.
create policy weekly_quizzes_select_public on public.weekly_quizzes
  for select to anon, authenticated
  using (status <> 'draft' or (select public.is_admin()));

-- Attempts: own records only (administrators see all).
create policy quiz_attempts_select_own_or_admin on public.quiz_attempts
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Individual answers expose correctness, so participants read them only
-- through get_attempt(), which withholds correctness until the quiz closes.
create policy participant_answers_admin_select on public.participant_answers
  for select to authenticated using ((select public.is_admin()));

create policy achievements_select_all on public.achievements
  for select to anon, authenticated using (true);

create policy participant_achievements_select_own_or_admin on public.participant_achievements
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy audit_logs_admin_select on public.audit_logs
  for select to authenticated using ((select public.is_admin()));

create policy app_settings_admin_select on public.app_settings
  for select to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Table privileges: clients may only read (subject to RLS). Every write
-- goes through validated SECURITY DEFINER functions.
-- ---------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.categories, public.weekly_quizzes, public.achievements to anon;
grant select on
  public.profiles, public.user_roles, public.categories, public.questions,
  public.question_versions, public.question_options, public.question_answer_keys,
  public.weekly_quizzes, public.weekly_quiz_questions, public.quiz_attempts,
  public.participant_answers, public.achievements, public.participant_achievements,
  public.audit_logs, public.app_settings
to authenticated;

revoke all on all tables in schema private from anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

-- Policies reference public.is_admin(); it reveals only the caller's own status.
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

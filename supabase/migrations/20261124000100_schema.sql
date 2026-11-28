-- =====================================================================
-- Weekly Education Knowledge Challenge: core schema
-- =====================================================================
-- Design notes
--  * The question bank is independent of weekly quizzes. Question content
--    lives in immutable `question_versions`; editing a question creates a
--    new version so that published quizzes and historical results never
--    change.
--  * Correct answers live only in `question_answer_keys`, which is readable
--    by administrators only. Participants receive questions through
--    SECURITY DEFINER functions that never include the key while a quiz
--    is open.
--  * One attempt per participant per quiz is enforced by a unique
--    constraint on quiz_attempts (quiz_id, user_id).
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------
create type public.question_difficulty as enum ('easy', 'medium', 'hard');
create type public.question_status     as enum ('active', 'inactive', 'archived');
create type public.quiz_status         as enum ('draft', 'scheduled', 'published', 'closed');
create type public.attempt_status      as enum ('in_progress', 'submitted');
create type public.app_role            as enum ('admin');
create type public.achievement_rule    as enum ('quizzes_completed', 'perfect_scores', 'streak', 'total_points');

-- ---------------------------------------------------------------------
-- Generic updated_at trigger
-- ---------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Participants and roles
-- ---------------------------------------------------------------------
create table public.profiles (
  id                       uuid primary key references auth.users (id) on delete cascade,
  full_name                text not null
                           check (char_length(btrim(full_name)) between 2 and 120),
  privacy_accepted_at      timestamptz,
  privacy_policy_version   text,
  notifications_opt_in     boolean not null default false,
  notifications_opt_in_at  timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
comment on table public.profiles is 'Public-facing participant profile. Contains no authorization data.';

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Roles are kept in their own table, writable only through SECURITY DEFINER
-- functions (or the service role). They never depend on a profile field.
create table public.user_roles (
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        public.app_role not null,
  granted_at  timestamptz not null default now(),
  granted_by  uuid references auth.users (id) on delete set null,
  primary key (user_id, role)
);

-- ---------------------------------------------------------------------
-- Question bank
-- ---------------------------------------------------------------------
create table public.categories (
  id           smallint generated always as identity primary key,
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name         text not null unique check (char_length(name) between 2 and 80),
  description  text,
  created_at   timestamptz not null default now()
);

create sequence public.question_code_seq;

create table public.questions (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique
                   default ('Q-' || lpad(nextval('public.question_code_seq')::text, 4, '0')),
  category_id      smallint not null references public.categories (id) on delete restrict,
  topic            text not null check (char_length(btrim(topic)) between 2 and 120),
  difficulty       public.question_difficulty not null default 'medium',
  status           public.question_status not null default 'active',
  current_version  integer not null default 1 check (current_version > 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid references auth.users (id) on delete set null
);
create index questions_category_idx   on public.questions (category_id);
create index questions_status_idx     on public.questions (status);
create index questions_topic_idx      on public.questions (lower(topic));
create index questions_difficulty_idx on public.questions (difficulty);

create trigger questions_touch before update on public.questions
  for each row execute function private.touch_updated_at();

-- Immutable content snapshots.
create table public.question_versions (
  id             uuid primary key default gen_random_uuid(),
  question_id    uuid not null references public.questions (id) on delete restrict,
  version        integer not null check (version > 0),
  question_text  text not null check (char_length(btrim(question_text)) between 5 and 1000),
  explanation    text not null check (char_length(btrim(explanation)) between 5 and 2000),
  reference_url  text not null check (reference_url ~ '^https://[^\s]+$' and char_length(reference_url) <= 500),
  created_at     timestamptz not null default now(),
  created_by     uuid references auth.users (id) on delete set null,
  unique (question_id, version),
  unique (id, question_id)
);
create index question_versions_question_idx on public.question_versions (question_id);

create table public.question_options (
  id                   uuid primary key default gen_random_uuid(),
  question_version_id  uuid not null references public.question_versions (id) on delete cascade,
  position             smallint not null check (position between 1 and 4),
  option_text          text not null check (char_length(btrim(option_text)) between 1 and 500),
  unique (question_version_id, position),
  unique (id, question_version_id)
);

-- Correct answers. Readable by administrators only (see RLS migration).
create table public.question_answer_keys (
  question_version_id  uuid primary key references public.question_versions (id) on delete cascade,
  correct_option_id    uuid not null,
  foreign key (correct_option_id, question_version_id)
    references public.question_options (id, question_version_id) on delete cascade
);

-- Versions, options and keys are append-only.
create or replace function private.forbid_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Published question content is immutable; create a new version instead'
    using errcode = 'check_violation';
end;
$$;

create trigger question_versions_immutable before update on public.question_versions
  for each row execute function private.forbid_mutation();
create trigger question_options_immutable before update on public.question_options
  for each row execute function private.forbid_mutation();
create trigger question_answer_keys_immutable before update on public.question_answer_keys
  for each row execute function private.forbid_mutation();

-- ---------------------------------------------------------------------
-- Weekly quizzes
-- ---------------------------------------------------------------------
create table public.weekly_quizzes (
  id            uuid primary key default gen_random_uuid(),
  week_number   integer not null unique check (week_number > 0),
  title         text not null check (char_length(btrim(title)) between 3 and 200),
  topic         text not null check (char_length(btrim(topic)) between 2 and 120),
  description   text check (description is null or char_length(description) <= 2000),
  opens_at      timestamptz not null,
  closes_at     timestamptz not null,
  status        public.quiz_status not null default 'draft',
  published_at  timestamptz,
  closed_at     timestamptz,
  is_sample     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id) on delete set null,
  check (closes_at > opens_at)
);
create index weekly_quizzes_window_idx on public.weekly_quizzes (opens_at, closes_at);
create index weekly_quizzes_status_idx on public.weekly_quizzes (status);

create trigger weekly_quizzes_touch before update on public.weekly_quizzes
  for each row execute function private.touch_updated_at();

create table public.weekly_quiz_questions (
  id                   uuid primary key default gen_random_uuid(),
  quiz_id              uuid not null references public.weekly_quizzes (id) on delete cascade,
  question_id          uuid not null references public.questions (id) on delete restrict,
  question_version_id  uuid not null,
  position             smallint not null check (position between 1 and 5),
  created_at           timestamptz not null default now(),
  unique (quiz_id, position),
  unique (quiz_id, question_id),
  foreign key (question_version_id, question_id)
    references public.question_versions (id, question_id) on delete restrict
);
create index weekly_quiz_questions_question_idx on public.weekly_quiz_questions (question_id);
create index weekly_quiz_questions_version_idx  on public.weekly_quiz_questions (question_version_id);

-- ---------------------------------------------------------------------
-- Attempts and answers
-- ---------------------------------------------------------------------
create table public.quiz_attempts (
  id              uuid primary key default gen_random_uuid(),
  quiz_id         uuid not null references public.weekly_quizzes (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  status          public.attempt_status not null default 'in_progress',
  question_order  uuid[] not null,
  option_order    jsonb not null,
  started_at      timestamptz not null default now(),
  last_saved_at   timestamptz not null default now(),
  submitted_at    timestamptz,
  score           smallint check (score between 0 and 5),
  max_score       smallint not null default 5 check (max_score = 5),
  -- Database-level duplicate-submission protection.
  constraint quiz_attempts_one_per_participant unique (quiz_id, user_id),
  constraint quiz_attempts_submission_consistency check (
    (status = 'submitted' and submitted_at is not null and score is not null)
    or (status = 'in_progress' and submitted_at is null and score is null)
  )
);
create index quiz_attempts_user_idx        on public.quiz_attempts (user_id);
create index quiz_attempts_quiz_status_idx on public.quiz_attempts (quiz_id, status);

create table public.participant_answers (
  id                  uuid primary key default gen_random_uuid(),
  attempt_id          uuid not null references public.quiz_attempts (id) on delete cascade,
  quiz_question_id    uuid not null references public.weekly_quiz_questions (id) on delete cascade,
  selected_option_id  uuid not null references public.question_options (id) on delete restrict,
  is_correct          boolean,
  answered_at         timestamptz not null default now(),
  unique (attempt_id, quiz_question_id)
);
create index participant_answers_question_idx on public.participant_answers (quiz_question_id);

-- ---------------------------------------------------------------------
-- Achievements
-- ---------------------------------------------------------------------
create table public.achievements (
  id           smallint generated always as identity primary key,
  code         text not null unique check (code ~ '^[a-z0-9_]+$'),
  name         text not null,
  description  text not null,
  icon         text not null default 'star',
  rule         public.achievement_rule not null,
  threshold    integer not null check (threshold > 0),
  sort_order   smallint not null default 0
);

create table public.participant_achievements (
  user_id         uuid not null references public.profiles (id) on delete cascade,
  achievement_id  smallint not null references public.achievements (id) on delete cascade,
  quiz_id         uuid references public.weekly_quizzes (id) on delete set null,
  awarded_at      timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- ---------------------------------------------------------------------
-- Audit log, settings, rate limiting
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references auth.users (id) on delete set null,
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx   on public.audit_logs (actor_id);

create table public.app_settings (
  key         text primary key check (key ~ '^[a-z0-9_]+$'),
  value       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id) on delete set null
);

create table private.rate_limits (
  user_id       uuid not null,
  action        text not null,
  window_start  timestamptz not null,
  hits          integer not null default 0,
  primary key (user_id, action, window_start)
);

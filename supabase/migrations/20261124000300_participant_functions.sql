-- =====================================================================
-- Participant-facing functions: quiz schedule, attempts, grading,
-- dashboard and profile management.
--
-- Error codes use PostgREST's PTxxx convention so the API returns the
-- matching HTTP status (PT403, PT404, PT409, PT422, PT429).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Schedule: the effective phase is always computed from the clock, so the
-- schedule is enforced even if the status-refresh job has not yet run.
-- ---------------------------------------------------------------------
create or replace function public.quiz_phase(
  p_status public.quiz_status, p_opens timestamptz, p_closes timestamptz
)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_status = 'draft' then 'draft'
    when p_status = 'closed' or now() >= p_closes then 'closed'
    when now() < p_opens then 'upcoming'
    else 'open'
  end;
$$;

create or replace function private.quiz_json(q public.weekly_quizzes)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', q.id,
    'week_number', q.week_number,
    'title', q.title,
    'topic', q.topic,
    'description', q.description,
    'title_ar', q.title_ar,
    'topic_ar', q.topic_ar,
    'description_ar', q.description_ar,
    'opens_at', q.opens_at,
    'closes_at', case when q.status = 'closed' and q.closed_at is not null
                      then least(q.closes_at, greatest(q.closed_at, q.opens_at))
                      else q.closes_at end,
    'phase', public.quiz_phase(q.status, q.opens_at, q.closes_at),
    'question_count', (select count(*) from public.weekly_quiz_questions w where w.quiz_id = q.id)
  );
$$;

-- Keeps the stored status in step with the schedule (run by pg_cron).
create or replace function public.refresh_quiz_statuses()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_n     integer;
begin
  update public.weekly_quizzes
     set status = 'published', published_at = coalesce(published_at, now())
   where status = 'scheduled' and opens_at <= now() and closes_at > now();
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  update public.weekly_quizzes
     set status = 'closed', closed_at = coalesce(closed_at, closes_at)
   where status in ('scheduled', 'published') and closes_at <= now();
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  return v_count;
end;
$$;

-- Public schedule for the homepage. Includes the caller's own attempt
-- status when signed in.
create or replace function public.get_quiz_overview()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'server_time', now(),
    'quizzes', coalesce(jsonb_agg(
      private.quiz_json(q) || jsonb_build_object(
        'my_attempt_status',
        (select a.status from public.quiz_attempts a
          where a.quiz_id = q.id and a.user_id = auth.uid())
      )
      order by q.week_number desc
    ), '[]'::jsonb)
  )
  from public.weekly_quizzes q
  where q.status <> 'draft';
$$;

-- ---------------------------------------------------------------------
-- Attempts
-- ---------------------------------------------------------------------
create or replace function public.get_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := private.require_verified_user();
  v_quiz      public.weekly_quizzes;
  v_attempt   public.quiz_attempts;
  v_phase     text;
  v_review    boolean := false;
  v_questions jsonb := '[]'::jsonb;
  v_name      text;
begin
  select * into v_quiz from public.weekly_quizzes where id = p_quiz_id and status <> 'draft';
  if not found then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;
  v_phase := public.quiz_phase(v_quiz.status, v_quiz.opens_at, v_quiz.closes_at);
  select full_name into v_name from public.profiles where id = v_uid;

  select * into v_attempt from public.quiz_attempts
   where quiz_id = p_quiz_id and user_id = v_uid;

  if found then
    v_review := v_attempt.status = 'submitted' and v_phase = 'closed';

    -- Question content is returned while answering, and for review after
    -- the quiz has closed. Correctness data is included only for review.
    if v_attempt.status = 'in_progress' or v_review then
      select coalesce(jsonb_agg(jsonb_build_object(
               'quiz_question_id', w.id,
               'number', ord.n,
               'question_text', v.question_text,
               'question_text_ar', v.question_text_ar,
               'options', (
                 select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.option_text, 'text_ar', o.option_text_ar) order by oo.n)
                   from jsonb_array_elements_text(v_attempt.option_order -> (w.id::text))
                        with ordinality as oo(option_id, n)
                   join public.question_options o on o.id = oo.option_id::uuid
               ),
               'selected_option_id', pa.selected_option_id,
               'correct_option_id', case when v_review then k.correct_option_id end,
               'is_correct',        case when v_review then coalesce(pa.is_correct, false) end,
               'explanation',       case when v_review then v.explanation end,
               'explanation_ar',    case when v_review then v.explanation_ar end,
               'reference_url',     case when v_review then v.reference_url end
             ) order by ord.n), '[]'::jsonb)
        into v_questions
        from unnest(v_attempt.question_order) with ordinality as ord(quiz_question_id, n)
        join public.weekly_quiz_questions w on w.id = ord.quiz_question_id
        join public.question_versions v on v.id = w.question_version_id
        left join public.question_answer_keys k on v_review and k.question_version_id = v.id
        left join public.participant_answers pa
               on pa.attempt_id = v_attempt.id and pa.quiz_question_id = w.id;
    end if;
  end if;

  return jsonb_build_object(
    'server_time', now(),
    'participant_name', v_name,
    'quiz', private.quiz_json(v_quiz),
    'attempt', case when v_attempt.id is null then null else jsonb_build_object(
        'id', v_attempt.id,
        'status', v_attempt.status,
        'started_at', v_attempt.started_at,
        'last_saved_at', v_attempt.last_saved_at,
        'submitted_at', v_attempt.submitted_at,
        'score', v_attempt.score,
        'max_score', v_attempt.max_score,
        'percentage', case when v_attempt.score is null then null
                           else round(v_attempt.score * 100.0 / v_attempt.max_score) end
      ) end,
    'review_available', v_review,
    'questions', v_questions
  );
end;
$$;

create or replace function public.start_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := private.require_verified_user();
  v_quiz    public.weekly_quizzes;
  v_order   uuid[];
  v_options jsonb;
begin
  select * into v_quiz from public.weekly_quizzes where id = p_quiz_id and status <> 'draft';
  if not found then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;

  if exists (select 1 from public.quiz_attempts where quiz_id = p_quiz_id and user_id = v_uid) then
    return public.get_attempt(p_quiz_id);
  end if;

  if public.quiz_phase(v_quiz.status, v_quiz.opens_at, v_quiz.closes_at) <> 'open' then
    raise exception 'This quiz is not open for participation' using errcode = 'PT403';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_uid and p.privacy_accepted_at is not null) then
    raise exception 'Please accept the privacy policy before taking part' using errcode = 'PT403';
  end if;

  perform private.check_rate_limit('start_attempt', 30, interval '1 hour');

  -- Same five questions for everyone; order of questions and options is
  -- randomised per participant and fixed for the attempt.
  select array_agg(w.id order by random()) into v_order
    from public.weekly_quiz_questions w where w.quiz_id = p_quiz_id;

  if coalesce(array_length(v_order, 1), 0) <> 5 then
    raise exception 'This quiz is not ready yet' using errcode = 'PT409';
  end if;

  select jsonb_object_agg(w.id::text, (
           select jsonb_agg(o.id order by random())
             from public.question_options o
            where o.question_version_id = w.question_version_id))
    into v_options
    from public.weekly_quiz_questions w where w.quiz_id = p_quiz_id;

  insert into public.quiz_attempts (quiz_id, user_id, question_order, option_order)
  values (p_quiz_id, v_uid, v_order, v_options)
  on conflict on constraint quiz_attempts_one_per_participant do nothing;

  return public.get_attempt(p_quiz_id);
end;
$$;

-- Shared answer validation and upsert. Caller must hold a lock on the attempt.
create or replace function private.upsert_answer(
  p_attempt public.quiz_attempts, p_quiz_question_id uuid, p_option_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
      from public.weekly_quiz_questions w
      join public.question_options o on o.question_version_id = w.question_version_id
     where w.id = p_quiz_question_id
       and w.quiz_id = p_attempt.quiz_id
       and o.id = p_option_id
  ) then
    raise exception 'Invalid answer selection' using errcode = 'PT422';
  end if;

  insert into public.participant_answers (attempt_id, quiz_question_id, selected_option_id)
  values (p_attempt.id, p_quiz_question_id, p_option_id)
  on conflict (attempt_id, quiz_question_id)
  do update set selected_option_id = excluded.selected_option_id, answered_at = now();
end;
$$;

create or replace function private.lock_open_attempt(p_attempt_id uuid, p_uid uuid)
returns public.quiz_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.quiz_attempts;
  v_quiz    public.weekly_quizzes;
begin
  select * into v_attempt from public.quiz_attempts
   where id = p_attempt_id and user_id = p_uid
   for update;
  if not found then
    raise exception 'Attempt not found' using errcode = 'PT404';
  end if;
  if v_attempt.status <> 'in_progress' then
    raise exception 'This quiz has already been submitted' using errcode = 'PT409';
  end if;
  select * into v_quiz from public.weekly_quizzes where id = v_attempt.quiz_id;
  if public.quiz_phase(v_quiz.status, v_quiz.opens_at, v_quiz.closes_at) <> 'open' then
    raise exception 'This quiz has closed' using errcode = 'PT403';
  end if;
  return v_attempt;
end;
$$;

create or replace function public.save_answer(
  p_attempt_id uuid, p_quiz_question_id uuid, p_option_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := private.require_verified_user();
  v_attempt public.quiz_attempts;
begin
  perform private.check_rate_limit('save_answer', 120, interval '1 minute');
  v_attempt := private.lock_open_attempt(p_attempt_id, v_uid);
  perform private.upsert_answer(v_attempt, p_quiz_question_id, p_option_id);
  update public.quiz_attempts set last_saved_at = now() where id = v_attempt.id;
  return jsonb_build_object('saved_at', now());
end;
$$;

-- ---------------------------------------------------------------------
-- Statistics and achievements
-- ---------------------------------------------------------------------
create or replace function private.participant_stats(p_uid uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r             record;
  v_completed   integer;
  v_points      integer;
  v_perfect     integer;
  v_current     integer := 0;
  v_best        integer := 0;
  v_run         integer := 0;
  v_counting    boolean := true;
  v_first       boolean := true;
begin
  select count(*), coalesce(sum(score), 0), count(*) filter (where score = max_score)
    into v_completed, v_points, v_perfect
    from public.quiz_attempts
   where user_id = p_uid and status = 'submitted';

  -- Best streak: longest run of consecutive weeks (by week number) submitted.
  for r in
    select q.week_number,
           exists (select 1 from public.quiz_attempts a
                    where a.quiz_id = q.id and a.user_id = p_uid and a.status = 'submitted') as done
      from public.weekly_quizzes q
     where q.status <> 'draft' and q.opens_at <= now()
     order by q.week_number
  loop
    if r.done then v_run := v_run + 1; v_best := greatest(v_best, v_run);
    else v_run := 0; end if;
  end loop;

  -- Current streak: walk back from the latest opened week. A week that is
  -- still open and not yet attempted does not break the streak.
  for r in
    select q.week_number,
           public.quiz_phase(q.status, q.opens_at, q.closes_at) as phase,
           exists (select 1 from public.quiz_attempts a
                    where a.quiz_id = q.id and a.user_id = p_uid and a.status = 'submitted') as done
      from public.weekly_quizzes q
     where q.status <> 'draft' and q.opens_at <= now()
     order by q.week_number desc
  loop
    if v_first and not r.done and r.phase = 'open' then
      v_first := false;
      continue;
    end if;
    v_first := false;
    exit when not r.done;
    v_current := v_current + 1;
  end loop;

  return jsonb_build_object(
    'completed', v_completed,
    'total_points', v_points,
    'perfect_scores', v_perfect,
    'average_score', case when v_completed = 0 then 0 else round(v_points::numeric / v_completed, 2) end,
    'weeks_participated', v_completed,
    'current_streak', v_current,
    'best_streak', v_best
  );
end;
$$;

create or replace function private.award_achievements(p_uid uuid, p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stats  jsonb := private.participant_stats(p_uid);
  v_new    jsonb;
begin
  with eligible as (
    select a.id, a.code, a.name
      from public.achievements a
     where (a.rule = 'quizzes_completed' and (v_stats ->> 'completed')::int      >= a.threshold)
        or (a.rule = 'perfect_scores'    and (v_stats ->> 'perfect_scores')::int >= a.threshold)
        or (a.rule = 'streak'            and (v_stats ->> 'best_streak')::int    >= a.threshold)
        or (a.rule = 'total_points'      and (v_stats ->> 'total_points')::int   >= a.threshold)
  ), inserted as (
    insert into public.participant_achievements (user_id, achievement_id, quiz_id)
    select p_uid, e.id, p_quiz_id from eligible e
    on conflict (user_id, achievement_id) do nothing
    returning achievement_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('code', e.code, 'name', e.name)), '[]'::jsonb)
    into v_new
    from inserted i join eligible e on e.id = i.achievement_id;
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------
-- Submission and server-side grading
-- ---------------------------------------------------------------------
create or replace function public.submit_attempt(p_attempt_id uuid, p_answers jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := private.require_verified_user();
  v_attempt  public.quiz_attempts;
  v_score    integer;
  v_new      jsonb;
  v_title    text;
  v_title_ar text;
  v_name     text;
  r          record;
begin
  perform private.check_rate_limit('submit_attempt', 20, interval '1 minute');
  -- Row lock serialises concurrent submissions; the unique constraint on
  -- quiz_attempts (quiz_id, user_id) makes a second attempt impossible.
  v_attempt := private.lock_open_attempt(p_attempt_id, v_uid);

  if p_answers is not null then
    if jsonb_typeof(p_answers) <> 'object' then
      raise exception 'Answers must be an object' using errcode = 'PT422';
    end if;
    for r in select key, value from jsonb_each_text(p_answers) loop
      begin
        perform private.upsert_answer(v_attempt, r.key::uuid, r.value::uuid);
      exception when invalid_text_representation then
        raise exception 'Invalid answer selection' using errcode = 'PT422';
      end;
    end loop;
  end if;

  update public.participant_answers pa
     set is_correct = (pa.selected_option_id = k.correct_option_id)
    from public.weekly_quiz_questions w
    join public.question_answer_keys k on k.question_version_id = w.question_version_id
   where pa.attempt_id = v_attempt.id
     and w.id = pa.quiz_question_id;

  select count(*) filter (where is_correct) into v_score
    from public.participant_answers where attempt_id = v_attempt.id;

  update public.quiz_attempts
     set status = 'submitted', submitted_at = now(), score = v_score, last_saved_at = now()
   where id = v_attempt.id;

  v_new := private.award_achievements(v_uid, v_attempt.quiz_id);
  perform private.log_audit('attempt.submit', 'quiz_attempt', v_attempt.id::text,
                            jsonb_build_object('quiz_id', v_attempt.quiz_id, 'score', v_score));

  select title, title_ar into v_title, v_title_ar from public.weekly_quizzes where id = v_attempt.quiz_id;
  select full_name into v_name from public.profiles where id = v_uid;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'participant_name', v_name,
    'quiz_title', v_title,
    'quiz_title_ar', v_title_ar,
    'score', v_score,
    'max_score', 5,
    'percentage', round(v_score * 100.0 / 5),
    'status', 'submitted',
    'new_achievements', v_new
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Dashboard and profile
-- ---------------------------------------------------------------------
create or replace function public.get_my_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_verified_user();
begin
  return jsonb_build_object(
    'profile', (
      select jsonb_build_object(
        'full_name', p.full_name,
        'email', u.email,
        'notifications_opt_in', p.notifications_opt_in,
        'privacy_accepted_at', p.privacy_accepted_at,
        'created_at', p.created_at
      )
      from public.profiles p join auth.users u on u.id = p.id
      where p.id = v_uid
    ),
    'stats', private.participant_stats(v_uid),
    'history', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'quiz_id', q.id,
               'week_number', q.week_number,
               'title', q.title,
               'topic', q.topic,
               'title_ar', q.title_ar,
               'topic_ar', q.topic_ar,
               'status', a.status,
               'score', a.score,
               'max_score', a.max_score,
               'submitted_at', a.submitted_at,
               'phase', public.quiz_phase(q.status, q.opens_at, q.closes_at),
               'review_available', a.status = 'submitted'
                                   and public.quiz_phase(q.status, q.opens_at, q.closes_at) = 'closed'
             ) order by q.week_number desc), '[]'::jsonb)
        from public.quiz_attempts a
        join public.weekly_quizzes q on q.id = a.quiz_id
       where a.user_id = v_uid
    ),
    'achievements', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'code', a.code,
               'name', a.name,
               'description', a.description,
               'icon', a.icon,
               'earned_at', pa.awarded_at
             ) order by a.sort_order, a.id), '[]'::jsonb)
        from public.achievements a
        left join public.participant_achievements pa
               on pa.achievement_id = a.id and pa.user_id = v_uid
    )
  );
end;
$$;

create or replace function public.update_my_profile(
  p_full_name text default null,
  p_notifications_opt_in boolean default null,
  p_accept_privacy boolean default false,
  p_privacy_version text default '1.0'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_verified_user();
begin
  perform private.check_rate_limit('update_profile', 20, interval '1 hour');
  update public.profiles p set
    full_name = case when p_full_name is null then p.full_name
                     else private.clean_full_name(p_full_name) end,
    notifications_opt_in = coalesce(p_notifications_opt_in, p.notifications_opt_in),
    notifications_opt_in_at = case
      when p_notifications_opt_in is true and not p.notifications_opt_in then now()
      when p_notifications_opt_in is false then null
      else p.notifications_opt_in_at end,
    privacy_accepted_at = case when p_accept_privacy then now() else p.privacy_accepted_at end,
    privacy_policy_version = case when p_accept_privacy then left(p_privacy_version, 20)
                                  else p.privacy_policy_version end
  where p.id = v_uid;
  perform private.log_audit('profile.update', 'profile', v_uid::text,
    jsonb_build_object('name_changed', p_full_name is not null,
                       'notifications_opt_in', p_notifications_opt_in,
                       'accepted_privacy', p_accept_privacy));
  return (select to_jsonb(p) - 'id' from public.profiles p where p.id = v_uid);
end;
$$;

-- Data portability: everything held about the caller.
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_verified_user();
begin
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('email', u.email, 'created_at', u.created_at,
                                          'email_confirmed_at', u.email_confirmed_at)
                  from auth.users u where u.id = v_uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'attempts', (select coalesce(jsonb_agg(jsonb_build_object(
                    'quiz_week', q.week_number, 'quiz_title', q.title, 'status', a.status,
                    'started_at', a.started_at, 'submitted_at', a.submitted_at, 'score', a.score)
                    order by q.week_number), '[]'::jsonb)
                   from public.quiz_attempts a join public.weekly_quizzes q on q.id = a.quiz_id
                  where a.user_id = v_uid),
    'achievements', (select coalesce(jsonb_agg(jsonb_build_object('code', a.code, 'awarded_at', pa.awarded_at)), '[]'::jsonb)
                       from public.participant_achievements pa
                       join public.achievements a on a.id = pa.achievement_id
                      where pa.user_id = v_uid)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------
revoke all on function public.quiz_phase(public.quiz_status, timestamptz, timestamptz) from public;
revoke all on function public.refresh_quiz_statuses() from public, anon, authenticated;
revoke all on function public.get_quiz_overview() from public;
revoke all on function public.get_attempt(uuid) from public, anon;
revoke all on function public.start_attempt(uuid) from public, anon;
revoke all on function public.save_answer(uuid, uuid, uuid) from public, anon;
revoke all on function public.submit_attempt(uuid, jsonb) from public, anon;
revoke all on function public.get_my_dashboard() from public, anon;
revoke all on function public.update_my_profile(text, boolean, boolean, text) from public, anon;
revoke all on function public.export_my_data() from public, anon;

grant execute on function public.quiz_phase(public.quiz_status, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.get_quiz_overview() to anon, authenticated;
grant execute on function public.get_attempt(uuid) to authenticated;
grant execute on function public.start_attempt(uuid) to authenticated;
grant execute on function public.save_answer(uuid, uuid, uuid) to authenticated;
grant execute on function public.submit_attempt(uuid, jsonb) to authenticated;
grant execute on function public.get_my_dashboard() to authenticated;
grant execute on function public.update_my_profile(text, boolean, boolean, text) to authenticated;
grant execute on function public.export_my_data() to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;

-- Automatic open/close. pg_cron is available on Supabase; skipped elsewhere.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('refresh-quiz-statuses', '* * * * *', 'select public.refresh_quiz_statuses();');
exception when others then
  raise notice 'pg_cron not available (%); quiz phases are still enforced from the clock.', sqlerrm;
end;
$$;

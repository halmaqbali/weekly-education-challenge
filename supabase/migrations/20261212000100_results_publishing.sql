-- =====================================================================
-- Results publishing: scores, correct answers, explanations and
-- score-based badges stay hidden from participants until an
-- administrator publishes the results of that week's quiz.
--
-- Safe to run more than once. For an existing database, paste this file
-- into Supabase > SQL Editor and click Run. Results of every existing
-- quiz start hidden; publish each one from Admin > Quizzes.
-- =====================================================================

alter table public.weekly_quizzes
  add column if not exists results_published_at timestamptz;

-- ---------------------------------------------------------------------
-- Participants may read their own attempt rows directly only once the
-- results are published (the score is in that row). The app itself
-- reads everything through the functions below.
-- ---------------------------------------------------------------------
drop policy if exists quiz_attempts_select_own_or_admin on public.quiz_attempts;
drop policy if exists quiz_attempts_select_own_published_or_admin on public.quiz_attempts;
create policy quiz_attempts_select_own_published_or_admin on public.quiz_attempts
  for select to authenticated
  using (
    (select public.is_admin())
    or (user_id = (select auth.uid())
        and exists (select 1 from public.weekly_quizzes q
                     where q.id = quiz_id and q.results_published_at is not null))
  );

-- ---------------------------------------------------------------------
-- Shared quiz JSON now says whether results are published.
-- ---------------------------------------------------------------------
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
    'results_published', q.results_published_at is not null,
    'question_count', (select count(*) from public.weekly_quiz_questions w where w.quiz_id = q.id)
  );
$$;

-- ---------------------------------------------------------------------
-- Attempt view: score and review only after results are published.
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
  v_published boolean;
  v_review    boolean := false;
  v_questions jsonb := '[]'::jsonb;
  v_name      text;
begin
  select * into v_quiz from public.weekly_quizzes where id = p_quiz_id and status <> 'draft';
  if not found then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;
  v_phase := public.quiz_phase(v_quiz.status, v_quiz.opens_at, v_quiz.closes_at);
  v_published := v_quiz.results_published_at is not null;
  select full_name into v_name from public.profiles where id = v_uid;

  select * into v_attempt from public.quiz_attempts
   where quiz_id = p_quiz_id and user_id = v_uid;

  if found then
    v_review := v_attempt.status = 'submitted' and v_phase = 'closed' and v_published;

    -- Question content is returned while answering, and for review once
    -- the quiz has closed and its results are published. Correctness data
    -- is included only for review.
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
        'score', case when v_published then v_attempt.score end,
        'max_score', v_attempt.max_score,
        'percentage', case when v_published and v_attempt.score is not null
                           then round(v_attempt.score * 100.0 / v_attempt.max_score) end
      ) end,
    'results_published', v_published,
    'review_available', v_review,
    'questions', v_questions
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Statistics: points, perfect scores and averages count only quizzes
-- whose results are published. Participation and streaks count all.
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
  v_graded      integer;
  v_points      integer;
  v_perfect     integer;
  v_current     integer := 0;
  v_best        integer := 0;
  v_run         integer := 0;
  v_first       boolean := true;
begin
  select count(*) into v_completed
    from public.quiz_attempts
   where user_id = p_uid and status = 'submitted';

  select count(*), coalesce(sum(a.score), 0), count(*) filter (where a.score = a.max_score)
    into v_graded, v_points, v_perfect
    from public.quiz_attempts a
    join public.weekly_quizzes q on q.id = a.quiz_id
   where a.user_id = p_uid and a.status = 'submitted' and q.results_published_at is not null;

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
    'graded', v_graded,
    'total_points', v_points,
    'perfect_scores', v_perfect,
    'average_score', case when v_graded = 0 then 0 else round(v_points::numeric / v_graded, 2) end,
    'weeks_participated', v_completed,
    'current_streak', v_current,
    'best_streak', v_best
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Submission: graded and stored as before, but the score is returned
-- only if results are already published.
-- ---------------------------------------------------------------------
create or replace function public.submit_attempt(p_attempt_id uuid, p_answers jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := private.require_verified_user();
  v_attempt   public.quiz_attempts;
  v_score     integer;
  v_new       jsonb;
  v_title     text;
  v_title_ar  text;
  v_published boolean;
  v_name      text;
  r           record;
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

  select title, title_ar, results_published_at is not null
    into v_title, v_title_ar, v_published
    from public.weekly_quizzes where id = v_attempt.quiz_id;
  select full_name into v_name from public.profiles where id = v_uid;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'participant_name', v_name,
    'quiz_title', v_title,
    'quiz_title_ar', v_title_ar,
    'score', case when v_published then v_score end,
    'max_score', 5,
    'percentage', case when v_published then round(v_score * 100.0 / 5) end,
    'results_published', v_published,
    'status', 'submitted',
    'new_achievements', v_new
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Dashboard and data export hide unpublished scores.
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
               'score', case when q.results_published_at is not null then a.score end,
               'max_score', a.max_score,
               'submitted_at', a.submitted_at,
               'phase', public.quiz_phase(q.status, q.opens_at, q.closes_at),
               'results_published', q.results_published_at is not null,
               'review_available', a.status = 'submitted'
                                   and q.results_published_at is not null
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
                    'started_at', a.started_at, 'submitted_at', a.submitted_at,
                    'score', case when q.results_published_at is not null then a.score end,
                    'results_published', q.results_published_at is not null)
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
-- Admin: quiz JSON carries the publish time; publish / hide results.
-- ---------------------------------------------------------------------
create or replace function private.admin_quiz_json(p_quiz_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.quiz_json(q) || jsonb_build_object(
    'status', q.status,
    'is_sample', q.is_sample,
    'published_at', q.published_at,
    'closed_at', q.closed_at,
    'results_published_at', q.results_published_at,
    'created_at', q.created_at,
    'started_count', (select count(*) from public.quiz_attempts a where a.quiz_id = q.id),
    'submitted_count', (select count(*) from public.quiz_attempts a where a.quiz_id = q.id and a.status = 'submitted'),
    'average_score', (select round(avg(a.score), 2) from public.quiz_attempts a where a.quiz_id = q.id and a.status = 'submitted'),
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'position', w.position,
               'question_id', w.question_id,
               'code', qq.code,
               'topic', qq.topic,
               'difficulty', qq.difficulty,
               'version', v.version,
               'question_text', v.question_text,
               'question_text_ar', v.question_text_ar,
               'options', (select jsonb_agg(o.option_text order by o.position)
                             from public.question_options o where o.question_version_id = v.id),
               'options_ar', (select case when bool_and(o.option_text_ar is not null)
                                          then jsonb_agg(o.option_text_ar order by o.position) end
                                from public.question_options o where o.question_version_id = v.id),
               'correct_option', (select chr(64 + o.position) from public.question_answer_keys k
                                    join public.question_options o on o.id = k.correct_option_id
                                   where k.question_version_id = v.id),
               'explanation', v.explanation,
               'reference_url', v.reference_url
             ) order by w.position), '[]'::jsonb)
        from public.weekly_quiz_questions w
        join public.questions qq on qq.id = w.question_id
        join public.question_versions v on v.id = w.question_version_id
       where w.quiz_id = q.id
    )
  )
  from public.weekly_quizzes q where q.id = p_quiz_id;
$$;

create or replace function public.admin_publish_results(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_quiz  public.weekly_quizzes;
  r       record;
begin
  select * into v_quiz from public.weekly_quizzes where id = p_quiz_id for update;
  if not found then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;
  if public.quiz_phase(v_quiz.status, v_quiz.opens_at, v_quiz.closes_at) <> 'closed' then
    raise exception 'Results can be published only after the quiz has closed' using errcode = 'PT409';
  end if;
  if v_quiz.results_published_at is null then
    update public.weekly_quizzes set results_published_at = now() where id = p_quiz_id;
    -- Score-based badges (perfect score, points) can now be earned.
    for r in select user_id from public.quiz_attempts
              where quiz_id = p_quiz_id and status = 'submitted'
    loop
      perform private.award_achievements(r.user_id, p_quiz_id);
    end loop;
    perform private.log_audit('quiz.results_publish', 'weekly_quiz', p_quiz_id::text, '{}'::jsonb);
  end if;
  return private.admin_quiz_json(p_quiz_id);
end;
$$;

create or replace function public.admin_unpublish_results(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
begin
  update public.weekly_quizzes set results_published_at = null
   where id = p_quiz_id and results_published_at is not null;
  if found then
    perform private.log_audit('quiz.results_unpublish', 'weekly_quiz', p_quiz_id::text, '{}'::jsonb);
  elsif not exists (select 1 from public.weekly_quizzes where id = p_quiz_id) then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;
  return private.admin_quiz_json(p_quiz_id);
end;
$$;

-- ---------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------
revoke all on function public.get_attempt(uuid) from public, anon;
revoke all on function public.submit_attempt(uuid, jsonb) from public, anon;
revoke all on function public.get_my_dashboard() from public, anon;
revoke all on function public.export_my_data() from public, anon;
revoke all on function public.admin_publish_results(uuid) from public, anon;
revoke all on function public.admin_unpublish_results(uuid) from public, anon;

grant execute on function public.get_attempt(uuid) to authenticated;
grant execute on function public.submit_attempt(uuid, jsonb) to authenticated;
grant execute on function public.get_my_dashboard() to authenticated;
grant execute on function public.export_my_data() to authenticated;
grant execute on function public.admin_publish_results(uuid) to authenticated;
grant execute on function public.admin_unpublish_results(uuid) to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;

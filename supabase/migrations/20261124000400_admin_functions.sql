-- =====================================================================
-- Administrator functions. Every function starts with
-- private.require_admin(), which checks public.user_roles server-side.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Question bank
-- ---------------------------------------------------------------------
create or replace function private.question_json(p_question_id uuid, p_include_usage boolean default true)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', q.id,
    'code', q.code,
    'category_id', q.category_id,
    'category', c.slug,
    'category_name', c.name,
    'category_name_ar', c.name_ar,
    'topic', q.topic,
    'difficulty', q.difficulty,
    'status', q.status,
    'version', q.current_version,
    'version_id', v.id,
    'question_text', v.question_text,
    'question_text_ar', v.question_text_ar,
    'options', (select jsonb_agg(o.option_text order by o.position)
                  from public.question_options o where o.question_version_id = v.id),
    'options_ar', (select case when bool_and(o.option_text_ar is not null)
                               then jsonb_agg(o.option_text_ar order by o.position) end
                     from public.question_options o where o.question_version_id = v.id),
    'correct_option', (select chr(64 + o.position)
                         from public.question_answer_keys k
                         join public.question_options o on o.id = k.correct_option_id
                        where k.question_version_id = v.id),
    'explanation', v.explanation,
    'explanation_ar', v.explanation_ar,
    'reference_url', v.reference_url,
    'created_at', q.created_at,
    'updated_at', q.updated_at,
    'usage', case when p_include_usage then (
      select coalesce(jsonb_agg(jsonb_build_object(
               'quiz_id', wq.id, 'week_number', wq.week_number, 'title', wq.title,
               'status', wq.status, 'opens_at', wq.opens_at,
               'version', qv.version) order by wq.week_number), '[]'::jsonb)
        from public.weekly_quiz_questions w
        join public.weekly_quizzes wq on wq.id = w.quiz_id
        join public.question_versions qv on qv.id = w.question_version_id
       where w.question_id = q.id) end
  )
  from public.questions q
  join public.categories c on c.id = q.category_id
  join public.question_versions v on v.question_id = q.id and v.version = q.current_version
  where q.id = p_question_id;
$$;

-- Validates a question payload and returns a normalised copy.
create or replace function private.normalise_question_payload(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_category_id smallint;
  v_options     jsonb := p -> 'options';
  v_correct     text  := upper(btrim(coalesce(p ->> 'correct_option', '')));
  v_idx         integer;
  v_url         text  := btrim(coalesce(p ->> 'reference_url', ''));
  v_options_ar  jsonb := p -> 'options_ar';
  v_text_ar     text  := nullif(btrim(coalesce(p ->> 'question_text_ar', '')), '');
  v_expl_ar     text  := nullif(btrim(coalesce(p ->> 'explanation_ar', '')), '');
  i             integer;
begin
  if p ? 'category_id' and nullif(p ->> 'category_id', '') is not null then
    select id into v_category_id from public.categories where id = (p ->> 'category_id')::smallint;
  elsif p ? 'category' then
    select id into v_category_id from public.categories
     where slug = lower(btrim(p ->> 'category')) or lower(name) = lower(btrim(p ->> 'category'));
  end if;
  if v_category_id is null then
    raise exception 'Unknown category' using errcode = 'PT422';
  end if;

  if char_length(btrim(coalesce(p ->> 'topic', ''))) < 2 then
    raise exception 'Topic is required' using errcode = 'PT422';
  end if;
  if char_length(btrim(coalesce(p ->> 'question_text', ''))) < 5 then
    raise exception 'Question text is required' using errcode = 'PT422';
  end if;
  if char_length(btrim(coalesce(p ->> 'explanation', ''))) < 5 then
    raise exception 'Explanation is required' using errcode = 'PT422';
  end if;
  if v_url !~ '^https://[^\s]+$' then
    raise exception 'Reference URL must be a valid https:// address' using errcode = 'PT422';
  end if;
  if coalesce(p ->> 'difficulty', 'medium') not in ('easy', 'medium', 'hard') then
    raise exception 'Difficulty must be easy, medium or hard' using errcode = 'PT422';
  end if;
  if coalesce(p ->> 'status', 'active') not in ('active', 'inactive', 'archived') then
    raise exception 'Status must be active, inactive or archived' using errcode = 'PT422';
  end if;

  if jsonb_typeof(v_options) <> 'array' or jsonb_array_length(v_options) <> 4 then
    raise exception 'Exactly four answer options are required' using errcode = 'PT422';
  end if;
  for i in 0..3 loop
    if char_length(btrim(coalesce(v_options ->> i, ''))) = 0 then
      raise exception 'Answer options cannot be empty' using errcode = 'PT422';
    end if;
  end loop;
  if (select count(distinct lower(btrim(x))) from jsonb_array_elements_text(v_options) x) <> 4 then
    raise exception 'Answer options must be different from each other' using errcode = 'PT422';
  end if;

  -- Arabic is optional, but a translation must be complete: all four options.
  if v_options_ar is not null and jsonb_typeof(v_options_ar) = 'array'
     and (select bool_and(char_length(btrim(x)) = 0) from jsonb_array_elements_text(v_options_ar) x) then
    v_options_ar := null;
  end if;
  if v_options_ar is not null and jsonb_typeof(v_options_ar) <> 'null' then
    if jsonb_typeof(v_options_ar) <> 'array' or jsonb_array_length(v_options_ar) <> 4 then
      raise exception 'Arabic options must have exactly four answers' using errcode = 'PT422';
    end if;
    for i in 0..3 loop
      if char_length(btrim(coalesce(v_options_ar ->> i, ''))) = 0 then
        raise exception 'Arabic answer options cannot be empty' using errcode = 'PT422';
      end if;
    end loop;
    v_options_ar := (select jsonb_agg(btrim(x) order by n) from jsonb_array_elements_text(v_options_ar) with ordinality t(x, n));
  else
    v_options_ar := null;
  end if;
  if v_text_ar is not null and char_length(v_text_ar) < 5 then
    raise exception 'Arabic question text is too short' using errcode = 'PT422';
  end if;
  if v_expl_ar is not null and char_length(v_expl_ar) < 5 then
    raise exception 'Arabic explanation is too short' using errcode = 'PT422';
  end if;

  v_idx := case
    when v_correct in ('A', 'B', 'C', 'D') then ascii(v_correct) - 64
    when v_correct in ('1', '2', '3', '4') then v_correct::int
  end;
  if v_idx is null then
    raise exception 'Correct option must be A, B, C or D' using errcode = 'PT422';
  end if;

  return jsonb_build_object(
    'category_id', v_category_id,
    'topic', btrim(p ->> 'topic'),
    'difficulty', coalesce(p ->> 'difficulty', 'medium'),
    'status', coalesce(p ->> 'status', 'active'),
    'question_text', btrim(p ->> 'question_text'),
    'options', (select jsonb_agg(btrim(x) order by n) from jsonb_array_elements_text(v_options) with ordinality t(x, n)),
    'correct_index', v_idx,
    'explanation', btrim(p ->> 'explanation'),
    'reference_url', v_url,
    'question_text_ar', v_text_ar,
    'options_ar', v_options_ar,
    'explanation_ar', v_expl_ar
  );
end;
$$;

create or replace function private.insert_question_version(
  p_question_id uuid, p_version integer, p jsonb, p_actor uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version_id uuid;
  v_correct_id uuid;
  i            integer;
  v_option_id  uuid;
begin
  insert into public.question_versions (question_id, version, question_text, explanation, reference_url,
                                       question_text_ar, explanation_ar, created_by)
  values (p_question_id, p_version, p ->> 'question_text', p ->> 'explanation', p ->> 'reference_url',
          p ->> 'question_text_ar', p ->> 'explanation_ar', p_actor)
  returning id into v_version_id;

  for i in 1..4 loop
    insert into public.question_options (question_version_id, position, option_text, option_text_ar)
    values (v_version_id, i, p -> 'options' ->> (i - 1), p -> 'options_ar' ->> (i - 1))
    returning id into v_option_id;
    if i = (p ->> 'correct_index')::int then v_correct_id := v_option_id; end if;
  end loop;

  insert into public.question_answer_keys (question_version_id, correct_option_id)
  values (v_version_id, v_correct_id);
  return v_version_id;
end;
$$;

-- Creates a question, or saves an edit. Content edits create a new version
-- so quizzes that already used the old version keep it unchanged.
create or replace function private.save_question(p_question_id uuid, p_payload jsonb, p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p           jsonb := private.normalise_question_payload(p_payload);
  v_q         public.questions;
  v_current   jsonb;
  v_changed   boolean;
  v_version_id uuid;
  v_created   boolean := false;
begin
  if p_question_id is null then
    insert into public.questions (category_id, topic, difficulty, status, created_by)
    values ((p ->> 'category_id')::smallint, p ->> 'topic',
            (p ->> 'difficulty')::public.question_difficulty,
            (p ->> 'status')::public.question_status, p_actor)
    returning * into v_q;
    v_version_id := private.insert_question_version(v_q.id, 1, p, p_actor);
    v_created := true;
  else
    select * into v_q from public.questions where id = p_question_id for update;
    if not found then
      raise exception 'Question not found' using errcode = 'PT404';
    end if;

    v_current := private.question_json(v_q.id, false);
    v_changed := (v_current ->> 'question_text') is distinct from (p ->> 'question_text')
              or (v_current ->> 'explanation')   is distinct from (p ->> 'explanation')
              or (v_current ->> 'reference_url') is distinct from (p ->> 'reference_url')
              or (v_current -> 'options')        is distinct from (p -> 'options')
              or (v_current ->> 'question_text_ar') is distinct from (p ->> 'question_text_ar')
              or (v_current ->> 'explanation_ar')   is distinct from (p ->> 'explanation_ar')
              or coalesce(v_current -> 'options_ar', 'null') is distinct from coalesce(p -> 'options_ar', 'null')
              or (ascii(v_current ->> 'correct_option') - 64) is distinct from (p ->> 'correct_index')::int;

    if v_changed then
      v_version_id := private.insert_question_version(v_q.id, v_q.current_version + 1, p, p_actor);
      -- Draft quizzes follow the latest wording; scheduled/published/closed keep theirs.
      update public.weekly_quiz_questions w
         set question_version_id = v_version_id
        from public.weekly_quizzes wq
       where wq.id = w.quiz_id and wq.status = 'draft' and w.question_id = v_q.id;
    end if;

    update public.questions set
      category_id = (p ->> 'category_id')::smallint,
      topic = p ->> 'topic',
      difficulty = (p ->> 'difficulty')::public.question_difficulty,
      status = (p ->> 'status')::public.question_status,
      current_version = current_version + case when v_changed then 1 else 0 end
    where id = v_q.id;
  end if;

  return jsonb_build_object('id', v_q.id, 'created', v_created, 'new_version', v_created or coalesce(v_changed, false));
end;
$$;

create or replace function public.admin_save_question(p_question_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor  uuid := private.require_admin();
  v_result jsonb;
begin
  v_result := private.save_question(p_question_id, p_payload, v_actor);
  perform private.log_audit(case when (v_result ->> 'created')::boolean then 'question.create' else 'question.update' end,
                            'question', v_result ->> 'id', v_result);
  return private.question_json((v_result ->> 'id')::uuid);
end;
$$;

create or replace function public.admin_set_question_status(p_question_id uuid, p_status public.question_status)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
begin
  update public.questions set status = p_status where id = p_question_id;
  if not found then
    raise exception 'Question not found' using errcode = 'PT404';
  end if;
  perform private.log_audit('question.status', 'question', p_question_id::text,
                            jsonb_build_object('status', p_status));
  return private.question_json(p_question_id);
end;
$$;

create or replace function public.admin_list_questions(
  p_search text default null,
  p_category_id smallint default null,
  p_topic text default null,
  p_difficulty public.question_difficulty default null,
  p_status public.question_status default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    select coalesce(jsonb_agg(private.question_json(q.id) order by q.code), '[]'::jsonb)
      from public.questions q
      join public.question_versions v on v.question_id = q.id and v.version = q.current_version
     where (p_category_id is null or q.category_id = p_category_id)
       and (p_topic is null or lower(q.topic) = lower(p_topic))
       and (p_difficulty is null or q.difficulty = p_difficulty)
       and (p_status is null or q.status = p_status)
       and (p_search is null or btrim(p_search) = ''
            or q.code ilike '%' || p_search || '%'
            or q.topic ilike '%' || p_search || '%'
            or v.question_text ilike '%' || p_search || '%'
            or v.question_text_ar ilike '%' || p_search || '%')
  );
end;
$$;

create or replace function public.admin_get_question(p_question_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return private.question_json(p_question_id) || jsonb_build_object(
    'versions', (select coalesce(jsonb_agg(jsonb_build_object(
                   'version', v.version, 'question_text', v.question_text, 'created_at', v.created_at)
                   order by v.version desc), '[]'::jsonb)
                   from public.question_versions v where v.question_id = p_question_id)
  );
end;
$$;

-- All-or-nothing import. Items with an existing `code` update that question.
create or replace function public.admin_import_questions(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor   uuid := private.require_admin();
  v_item    jsonb;
  v_id      uuid;
  v_created integer := 0;
  v_updated integer := 0;
  v_row     integer := 0;
begin
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'Import must be a JSON array of questions' using errcode = 'PT422';
  end if;
  if jsonb_array_length(p_items) > 1000 then
    raise exception 'Import at most 1000 questions at a time' using errcode = 'PT422';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_row := v_row + 1;
    v_id := null;
    if nullif(v_item ->> 'code', '') is not null then
      select id into v_id from public.questions where code = v_item ->> 'code';
    end if;
    begin
      perform private.save_question(v_id, v_item, v_actor);
    exception when others then
      raise exception 'Row %: %', v_row, sqlerrm using errcode = 'PT422';
    end;
    if v_id is null then v_created := v_created + 1; else v_updated := v_updated + 1; end if;
  end loop;

  perform private.log_audit('question.import', 'question', null,
                            jsonb_build_object('created', v_created, 'updated', v_updated));
  return jsonb_build_object('created', v_created, 'updated', v_updated);
end;
$$;

create or replace function public.admin_export_questions()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    select coalesce(jsonb_agg(
             (j - 'id' - 'category_id' - 'category_name' - 'category_name_ar' - 'version_id' - 'updated_at' - 'usage')
             || jsonb_build_object('usage_count', jsonb_array_length(j -> 'usage'))
             order by j ->> 'code'), '[]'::jsonb)
      from (select private.question_json(q.id) as j from public.questions q) s
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Weekly quizzes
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

create or replace function public.admin_list_quizzes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(private.admin_quiz_json(q.id) order by q.week_number desc), '[]'::jsonb)
            from public.weekly_quizzes q);
end;
$$;

create or replace function public.admin_get_quiz(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  perform private.require_admin();
  v := private.admin_quiz_json(p_quiz_id);
  if v is null then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;
  return v;
end;
$$;

create or replace function public.admin_save_quiz(p_quiz_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor     uuid := private.require_admin();
  v_quiz      public.weekly_quizzes;
  v_attempts  integer;
  v_week      integer := nullif(p_payload ->> 'week_number', '')::int;
  v_title     text := btrim(coalesce(p_payload ->> 'title', ''));
  v_topic     text := btrim(coalesce(p_payload ->> 'topic', ''));
  v_desc      text := nullif(btrim(coalesce(p_payload ->> 'description', '')), '');
  v_title_ar  text := nullif(btrim(coalesce(p_payload ->> 'title_ar', '')), '');
  v_topic_ar  text := nullif(btrim(coalesce(p_payload ->> 'topic_ar', '')), '');
  v_desc_ar   text := nullif(btrim(coalesce(p_payload ->> 'description_ar', '')), '');
  v_opens     timestamptz := (p_payload ->> 'opens_at')::timestamptz;
  v_closes    timestamptz := (p_payload ->> 'closes_at')::timestamptz;
begin
  if v_week is null or v_week < 1 then
    raise exception 'Week number must be a positive whole number' using errcode = 'PT422';
  end if;
  if char_length(v_title) < 3 then
    raise exception 'Title must be at least 3 characters' using errcode = 'PT422';
  end if;
  if char_length(v_topic) < 2 then
    raise exception 'Topic is required' using errcode = 'PT422';
  end if;
  if v_opens is null or v_closes is null or v_closes <= v_opens then
    raise exception 'Closing time must be after opening time' using errcode = 'PT422';
  end if;
  if v_title_ar is not null and char_length(v_title_ar) < 3 then
    raise exception 'Arabic title must be at least 3 characters' using errcode = 'PT422';
  end if;
  if v_topic_ar is not null and char_length(v_topic_ar) < 2 then
    raise exception 'Arabic topic must be at least 2 characters' using errcode = 'PT422';
  end if;

  if p_quiz_id is null then
    insert into public.weekly_quizzes (week_number, title, topic, description, title_ar, topic_ar, description_ar,
                                       opens_at, closes_at, created_by)
    values (v_week, v_title, v_topic, v_desc, v_title_ar, v_topic_ar, v_desc_ar, v_opens, v_closes, v_actor)
    returning * into v_quiz;
    perform private.log_audit('quiz.create', 'weekly_quiz', v_quiz.id::text, p_payload);
  else
    select * into v_quiz from public.weekly_quizzes where id = p_quiz_id for update;
    if not found then
      raise exception 'Quiz not found' using errcode = 'PT404';
    end if;
    select count(*) into v_attempts from public.quiz_attempts where quiz_id = p_quiz_id;

    if v_quiz.status = 'closed' then
      raise exception 'Closed quizzes cannot be edited' using errcode = 'PT409';
    end if;
    if v_attempts > 0 and (v_week <> v_quiz.week_number or v_opens <> v_quiz.opens_at or v_topic <> v_quiz.topic) then
      raise exception 'Participants have started this quiz; only the title, description and closing time can change'
        using errcode = 'PT409';
    end if;
    if v_attempts > 0 and v_closes <= now() then
      raise exception 'Use "Close quiz" to end a quiz early' using errcode = 'PT409';
    end if;

    update public.weekly_quizzes set
      week_number = v_week, title = v_title, topic = v_topic, description = v_desc,
      title_ar = v_title_ar, topic_ar = v_topic_ar, description_ar = v_desc_ar,
      opens_at = v_opens, closes_at = v_closes
    where id = p_quiz_id
    returning * into v_quiz;
    perform private.log_audit('quiz.update', 'weekly_quiz', v_quiz.id::text, p_payload);
  end if;

  if v_quiz.status in ('scheduled', 'published') then
    perform private.assert_no_overlap(v_quiz);
  end if;
  return private.admin_quiz_json(v_quiz.id);
exception when unique_violation then
  raise exception 'Week % already has a quiz', v_week using errcode = 'PT409';
end;
$$;

create or replace function private.assert_no_overlap(p_quiz public.weekly_quizzes)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_other integer;
begin
  select week_number into v_other
    from public.weekly_quizzes o
   where o.id <> p_quiz.id
     and o.status in ('scheduled', 'published')
     and tstzrange(o.opens_at, o.closes_at) && tstzrange(p_quiz.opens_at, p_quiz.closes_at)
   limit 1;
  if v_other is not null then
    raise exception 'The schedule overlaps with the quiz for week %', v_other using errcode = 'PT409';
  end if;
end;
$$;

create or replace function private.assert_questions_editable(p_quiz public.weekly_quizzes)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_quiz.status <> 'draft' then
    raise exception 'Move the quiz back to draft before changing its questions' using errcode = 'PT409';
  end if;
  if exists (select 1 from public.quiz_attempts where quiz_id = p_quiz.id) then
    raise exception 'Participants have already started this quiz' using errcode = 'PT409';
  end if;
end;
$$;

create or replace function private.set_quiz_questions(p_quiz_id uuid, p_question_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(array_length(p_question_ids, 1), 0) <> 5 then
    raise exception 'A weekly quiz needs exactly five questions' using errcode = 'PT422';
  end if;
  if (select count(distinct x) from unnest(p_question_ids) x) <> 5 then
    raise exception 'The five questions must all be different' using errcode = 'PT422';
  end if;
  if (select count(*) from public.questions where id = any (p_question_ids) and status = 'active') <> 5 then
    raise exception 'All selected questions must exist and be active' using errcode = 'PT422';
  end if;

  delete from public.weekly_quiz_questions where quiz_id = p_quiz_id;
  insert into public.weekly_quiz_questions (quiz_id, question_id, question_version_id, position)
  select p_quiz_id, q.id, v.id, t.n
    from unnest(p_question_ids) with ordinality as t(question_id, n)
    join public.questions q on q.id = t.question_id
    join public.question_versions v on v.question_id = q.id and v.version = q.current_version;
end;
$$;

create or replace function public.admin_set_quiz_questions(p_quiz_id uuid, p_question_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_quiz  public.weekly_quizzes;
begin
  select * into v_quiz from public.weekly_quizzes where id = p_quiz_id for update;
  if not found then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;
  perform private.assert_questions_editable(v_quiz);
  perform private.set_quiz_questions(p_quiz_id, p_question_ids);
  perform private.log_audit('quiz.questions.manual', 'weekly_quiz', p_quiz_id::text,
                            jsonb_build_object('question_ids', p_question_ids));
  return private.admin_quiz_json(p_quiz_id);
end;
$$;

-- Picks five questions. Preference order:
--   1. matches topic/category/difficulty and not used within p_gap weeks
--   2. matches topic/category, any difficulty, not recently used
--   3. any active question not recently used
--   4. any active question
-- Within a tier, least-used and longest-unused questions come first.
create or replace function private.pick_questions(
  p_quiz public.weekly_quizzes,
  p_topic text, p_category_id smallint, p_difficulty public.question_difficulty, p_gap integer
)
returns table (question_id uuid, tier integer)
language sql
stable
security definer
set search_path = ''
as $$
  with usage as (
    select w.question_id,
           count(*) as uses,
           max(q.week_number) as last_week,
           bool_or(q.id <> p_quiz.id and abs(q.week_number - p_quiz.week_number) <= p_gap) as recent
      from public.weekly_quiz_questions w
      join public.weekly_quizzes q on q.id = w.quiz_id
     where q.id <> p_quiz.id
     group by w.question_id
  ), cand as (
    select qs.id,
           coalesce(u.uses, 0) as uses,
           u.last_week,
           coalesce(u.recent, false) as recent,
           (p_topic is null or lower(qs.topic) = lower(p_topic))
             and (p_category_id is null or qs.category_id = p_category_id) as subject_ok,
           (p_difficulty is null or qs.difficulty = p_difficulty) as difficulty_ok
      from public.questions qs
      left join usage u on u.question_id = qs.id
     where qs.status = 'active'
  )
  select id,
         case when subject_ok and difficulty_ok and not recent then 1
              when subject_ok and not recent then 2
              when not recent then 3
              else 4 end as tier
    from cand
   order by tier, uses, last_week nulls first, random()
   limit 5;
$$;

create or replace function public.admin_auto_select_questions(
  p_quiz_id uuid,
  p_topic text default null,
  p_category_id smallint default null,
  p_difficulty public.question_difficulty default null,
  p_avoid_recent_weeks integer default 4
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_quiz  public.weekly_quizzes;
  v_ids   uuid[];
  v_tier  integer;
begin
  select * into v_quiz from public.weekly_quizzes where id = p_quiz_id for update;
  if not found then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;
  perform private.assert_questions_editable(v_quiz);

  select array_agg(question_id), max(tier) into v_ids, v_tier
    from private.pick_questions(v_quiz, nullif(btrim(p_topic), ''), p_category_id, p_difficulty,
                                greatest(coalesce(p_avoid_recent_weeks, 4), 0));

  if coalesce(array_length(v_ids, 1), 0) < 5 then
    raise exception 'Not enough active questions in the bank (need 5)' using errcode = 'PT422';
  end if;

  perform private.set_quiz_questions(p_quiz_id, v_ids);
  perform private.log_audit('quiz.questions.auto', 'weekly_quiz', p_quiz_id::text,
    jsonb_build_object('topic', p_topic, 'category_id', p_category_id, 'difficulty', p_difficulty,
                       'avoid_recent_weeks', p_avoid_recent_weeks, 'worst_tier', v_tier));
  return private.admin_quiz_json(p_quiz_id) || jsonb_build_object(
    'selection_note', case v_tier
      when 1 then 'All five questions match the filters and were not used recently.'
      when 2 then 'Not enough questions matched the difficulty; other difficulties on the same subject were used.'
      when 3 then 'Not enough questions matched the subject; other recently unused questions were added.'
      else 'The bank is small, so some recently used questions were included.' end
  );
end;
$$;

create or replace function public.admin_publish_quiz(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_quiz  public.weekly_quizzes;
begin
  select * into v_quiz from public.weekly_quizzes where id = p_quiz_id for update;
  if not found then
    raise exception 'Quiz not found' using errcode = 'PT404';
  end if;
  if v_quiz.status <> 'draft' then
    raise exception 'Only draft quizzes can be published' using errcode = 'PT409';
  end if;
  if v_quiz.closes_at <= now() then
    raise exception 'The closing time is in the past' using errcode = 'PT422';
  end if;
  if (select count(*)
        from public.weekly_quiz_questions w
        join public.question_answer_keys k on k.question_version_id = w.question_version_id
       where w.quiz_id = p_quiz_id) <> 5 then
    raise exception 'A quiz needs exactly five questions, each with a correct answer' using errcode = 'PT422';
  end if;
  perform private.assert_no_overlap(v_quiz);

  update public.weekly_quizzes
     set status = case when opens_at > now() then 'scheduled'::public.quiz_status
                       else 'published'::public.quiz_status end,
         published_at = now()
   where id = p_quiz_id;
  perform private.log_audit('quiz.publish', 'weekly_quiz', p_quiz_id::text, '{}'::jsonb);
  return private.admin_quiz_json(p_quiz_id);
end;
$$;

create or replace function public.admin_close_quiz(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
begin
  update public.weekly_quizzes
     set status = 'closed', closed_at = now()
   where id = p_quiz_id and status in ('scheduled', 'published');
  if not found then
    raise exception 'Only scheduled or published quizzes can be closed' using errcode = 'PT409';
  end if;
  perform private.log_audit('quiz.close', 'weekly_quiz', p_quiz_id::text, '{}'::jsonb);
  return private.admin_quiz_json(p_quiz_id);
end;
$$;

create or replace function public.admin_unpublish_quiz(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
begin
  if exists (select 1 from public.quiz_attempts where quiz_id = p_quiz_id) then
    raise exception 'Participants have already started this quiz' using errcode = 'PT409';
  end if;
  update public.weekly_quizzes set status = 'draft', published_at = null
   where id = p_quiz_id and status in ('scheduled', 'published');
  if not found then
    raise exception 'Only scheduled or published quizzes can return to draft' using errcode = 'PT409';
  end if;
  perform private.log_audit('quiz.unpublish', 'weekly_quiz', p_quiz_id::text, '{}'::jsonb);
  return private.admin_quiz_json(p_quiz_id);
end;
$$;

create or replace function public.admin_delete_quiz(p_quiz_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
begin
  delete from public.weekly_quizzes where id = p_quiz_id and status = 'draft'
     and not exists (select 1 from public.quiz_attempts a where a.quiz_id = p_quiz_id);
  if not found then
    raise exception 'Only draft quizzes without attempts can be deleted' using errcode = 'PT409';
  end if;
  perform private.log_audit('quiz.delete', 'weekly_quiz', p_quiz_id::text, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------
-- Overview, participants and reports
-- ---------------------------------------------------------------------
create or replace function public.admin_get_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_current uuid;
begin
  perform private.require_admin();
  select id into v_current from public.weekly_quizzes
   where status <> 'draft' and opens_at <= now()
   order by opens_at desc limit 1;

  return jsonb_build_object(
    'registered_participants', (select count(*) from public.profiles),
    'verified_participants', (select count(*) from public.profiles p join auth.users u on u.id = p.id
                                where u.email_confirmed_at is not null),
    'current_quiz_id', v_current,
    'weekly_participants', (select count(*) from public.quiz_attempts where quiz_id = v_current),
    'weekly_submissions', (select count(*) from public.quiz_attempts where quiz_id = v_current and status = 'submitted'),
    'total_submissions', (select count(*) from public.quiz_attempts where status = 'submitted'),
    'average_score', (select coalesce(round(avg(score), 2), 0) from public.quiz_attempts where status = 'submitted'),
    'completion_rate', (select case when count(*) = 0 then 0
                               else round(100.0 * count(*) filter (where status = 'submitted') / count(*), 1) end
                          from public.quiz_attempts),
    'participation_trend', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'week_number', q.week_number, 'title', q.title,
               'started', s.started, 'submitted', s.submitted,
               'average_score', s.avg_score) order by q.week_number), '[]'::jsonb)
        from public.weekly_quizzes q
        cross join lateral (
          select count(*) as started,
                 count(*) filter (where a.status = 'submitted') as submitted,
                 coalesce(round(avg(a.score), 2), 0) as avg_score
            from public.quiz_attempts a where a.quiz_id = q.id) s
       where q.status <> 'draft' and q.opens_at <= now()
    ),
    'registration_trend', (
      select coalesce(jsonb_agg(jsonb_build_object('week_start', wk, 'registrations', n) order by wk), '[]'::jsonb)
        from (select date_trunc('week', created_at at time zone 'Asia/Muscat')::date as wk, count(*) as n
                from public.profiles
               where created_at > now() - interval '12 weeks'
               group by 1) t
    )
  );
end;
$$;

create or replace function public.admin_list_participants(
  p_search text default null, p_limit integer default 50, p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    with base as (
      select p.id, p.full_name, u.email, u.email_confirmed_at is not null as verified,
             p.created_at as registered_at, u.last_sign_in_at, p.notifications_opt_in,
             exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin') as is_admin,
             (select count(*) from public.quiz_attempts a where a.user_id = p.id and a.status = 'submitted') as quizzes_completed,
             (select coalesce(sum(a.score), 0) from public.quiz_attempts a where a.user_id = p.id and a.status = 'submitted') as total_points
        from public.profiles p
        join auth.users u on u.id = p.id
       where p_search is null or btrim(p_search) = ''
          or p.full_name ilike '%' || p_search || '%'
          or u.email ilike '%' || p_search || '%'
    )
    select jsonb_build_object(
      'total', (select count(*) from base),
      'rows', coalesce((select jsonb_agg(to_jsonb(b) order by b.registered_at desc)
                          from (select * from base order by registered_at desc
                                limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0)) b), '[]'::jsonb)
    )
  );
end;
$$;

create or replace function public.admin_participant_history(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'stats', private.participant_stats(p_user_id),
    'attempts', (select coalesce(jsonb_agg(jsonb_build_object(
                   'week_number', q.week_number, 'title', q.title, 'status', a.status,
                   'started_at', a.started_at, 'submitted_at', a.submitted_at, 'score', a.score)
                   order by q.week_number desc), '[]'::jsonb)
                   from public.quiz_attempts a join public.weekly_quizzes q on q.id = a.quiz_id
                  where a.user_id = p_user_id)
  );
end;
$$;

create or replace function public.admin_report(p_report text, p_quiz_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_rows  jsonb;
begin
  case p_report
  when 'participants' then
    select coalesce(jsonb_agg(r order by r.registered_at), '[]'::jsonb) into v_rows from (
      select p.full_name, u.email, (u.email_confirmed_at is not null) as verified,
             p.created_at as registered_at, p.notifications_opt_in,
             count(a.id) filter (where a.status = 'submitted') as quizzes_completed,
             coalesce(sum(a.score), 0) as total_points,
             round(avg(a.score), 2) as average_score
        from public.profiles p
        join auth.users u on u.id = p.id
        left join public.quiz_attempts a on a.user_id = p.id
       group by p.id, u.id) r;

  when 'results' then
    select coalesce(jsonb_agg(r order by r.week_number, r.full_name), '[]'::jsonb) into v_rows from (
      select q.week_number, q.title as quiz_title, p.full_name, u.email, a.status,
             a.started_at, a.submitted_at, a.score, a.max_score,
             case when a.score is null then null else round(a.score * 100.0 / a.max_score) end as percentage
        from public.quiz_attempts a
        join public.weekly_quizzes q on q.id = a.quiz_id
        join public.profiles p on p.id = a.user_id
        join auth.users u on u.id = p.id
       where p_quiz_id is null or a.quiz_id = p_quiz_id) r;

  when 'answers' then
    select coalesce(jsonb_agg(r order by r.week_number, r.full_name, r.question_position), '[]'::jsonb) into v_rows from (
      select q.week_number, q.title as quiz_title, p.full_name, u.email,
             w.position as question_position, qq.code as question_code, v.question_text,
             so.option_text as selected_answer, co.option_text as correct_answer,
             pa.is_correct, pa.answered_at
        from public.participant_answers pa
        join public.quiz_attempts a on a.id = pa.attempt_id
        join public.weekly_quizzes q on q.id = a.quiz_id
        join public.profiles p on p.id = a.user_id
        join auth.users u on u.id = p.id
        join public.weekly_quiz_questions w on w.id = pa.quiz_question_id
        join public.questions qq on qq.id = w.question_id
        join public.question_versions v on v.id = w.question_version_id
        join public.question_options so on so.id = pa.selected_option_id
        join public.question_answer_keys k on k.question_version_id = v.id
        join public.question_options co on co.id = k.correct_option_id
       where p_quiz_id is null or a.quiz_id = p_quiz_id) r;

  when 'participation' then
    select coalesce(jsonb_agg(r order by r.week_number), '[]'::jsonb) into v_rows from (
      select q.week_number, q.title, q.topic, q.status, q.opens_at, q.closes_at,
             count(a.id) as started,
             count(a.id) filter (where a.status = 'submitted') as submitted,
             case when count(a.id) = 0 then 0
                  else round(100.0 * count(a.id) filter (where a.status = 'submitted') / count(a.id), 1) end as completion_rate,
             round(avg(a.score), 2) as average_score,
             count(a.id) filter (where a.score = 5) as perfect_scores
        from public.weekly_quizzes q
        left join public.quiz_attempts a on a.quiz_id = q.id
       where q.status <> 'draft' and (p_quiz_id is null or q.id = p_quiz_id)
       group by q.id) r;

  when 'question_performance' then
    select coalesce(jsonb_agg(r order by r.week_number, r.question_position), '[]'::jsonb) into v_rows from (
      select q.week_number, q.title as quiz_title, w.position as question_position,
             qq.code as question_code, qq.topic, qq.difficulty, v.version, v.question_text,
             count(pa.id) filter (where pa.is_correct is not null) as responses,
             count(pa.id) filter (where pa.is_correct) as correct_responses,
             case when count(pa.id) filter (where pa.is_correct is not null) = 0 then null
                  else round(100.0 * count(pa.id) filter (where pa.is_correct)
                             / count(pa.id) filter (where pa.is_correct is not null), 1) end as correct_rate
        from public.weekly_quiz_questions w
        join public.weekly_quizzes q on q.id = w.quiz_id
        join public.questions qq on qq.id = w.question_id
        join public.question_versions v on v.id = w.question_version_id
        left join public.participant_answers pa on pa.quiz_question_id = w.id
       where q.status <> 'draft' and (p_quiz_id is null or q.id = p_quiz_id)
       group by q.id, w.id, qq.id, v.id) r;

  else
    raise exception 'Unknown report type' using errcode = 'PT422';
  end case;

  perform private.log_audit('report.export', 'report', p_report,
                            jsonb_build_object('quiz_id', p_quiz_id, 'rows', jsonb_array_length(v_rows)));
  return v_rows;
end;
$$;

-- ---------------------------------------------------------------------
-- Administrators, audit log, settings
-- ---------------------------------------------------------------------
create or replace function public.admin_grant_admin(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
  v_uid   uuid;
begin
  select id into v_uid from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if v_uid is null then
    raise exception 'No verified participant has that email address' using errcode = 'PT404';
  end if;
  insert into public.user_roles (user_id, role, granted_by) values (v_uid, 'admin', v_actor)
  on conflict do nothing;
  perform private.log_audit('role.grant', 'user', v_uid::text, jsonb_build_object('role', 'admin'));
  return jsonb_build_object('user_id', v_uid);
end;
$$;

create or replace function public.admin_revoke_admin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
begin
  if (select count(*) from public.user_roles where role = 'admin') <= 1 then
    raise exception 'At least one administrator must remain' using errcode = 'PT409';
  end if;
  delete from public.user_roles where user_id = p_user_id and role = 'admin';
  perform private.log_audit('role.revoke', 'user', p_user_id::text, jsonb_build_object('role', 'admin'));
end;
$$;

create or replace function public.admin_list_admins()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'user_id', r.user_id, 'full_name', p.full_name, 'email', u.email, 'granted_at', r.granted_at)
            order by r.granted_at), '[]'::jsonb)
            from public.user_roles r
            join auth.users u on u.id = r.user_id
            left join public.profiles p on p.id = r.user_id
           where r.role = 'admin');
end;
$$;

create or replace function public.admin_list_audit_logs(p_limit integer default 200, p_action text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', l.id, 'created_at', l.created_at, 'action', l.action,
            'entity_type', l.entity_type, 'entity_id', l.entity_id, 'details', l.details,
            'actor_name', p.full_name, 'actor_email', u.email) order by l.id desc), '[]'::jsonb)
            from (select * from public.audit_logs
                   where p_action is null or action like p_action || '%'
                   order by id desc limit least(greatest(p_limit, 1), 1000)) l
            left join public.profiles p on p.id = l.actor_id
            left join auth.users u on u.id = l.actor_id);
end;
$$;

-- Sample weeks are scheduled relative to an administrator-chosen start
-- date (midnight Asia/Muscat), one week apart.
create or replace function private.schedule_sample_quizzes(p_start date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text := coalesce((select value #>> '{}' from public.app_settings where key = 'admin_timezone'), 'Asia/Muscat');
begin
  update public.weekly_quizzes q
     set opens_at  = ((p_start + (q.week_number - 1) * 7)::timestamp) at time zone v_tz,
         closes_at = ((p_start + q.week_number * 7)::timestamp - interval '1 second') at time zone v_tz,
         status = case
           when ((p_start + q.week_number * 7)::timestamp - interval '1 second') at time zone v_tz <= now() then 'closed'
           when ((p_start + (q.week_number - 1) * 7)::timestamp) at time zone v_tz > now() then 'scheduled'
           else 'published' end::public.quiz_status,
         published_at = coalesce(q.published_at, now()),
         closed_at = null
   where q.is_sample;

  insert into public.app_settings (key, value, updated_by)
  values ('sample_start_date', to_jsonb(p_start::text), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
end;
$$;

create or replace function public.admin_get_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.app_settings);
end;
$$;

create or replace function public.admin_reschedule_sample_quizzes(p_start date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_admin();
begin
  if exists (select 1 from public.quiz_attempts a join public.weekly_quizzes q on q.id = a.quiz_id where q.is_sample) then
    raise exception 'Sample quizzes already have attempts and cannot be rescheduled' using errcode = 'PT409';
  end if;
  perform private.schedule_sample_quizzes(p_start);
  perform private.log_audit('settings.sample_start', 'app_settings', 'sample_start_date',
                            jsonb_build_object('start_date', p_start));
  return public.admin_list_quizzes();
end;
$$;

-- ---------------------------------------------------------------------
-- Opt-in notification recipients (service role only, used by the
-- notify-participants Edge Function).
-- ---------------------------------------------------------------------
create or replace function public.notification_recipients()
returns table (user_id uuid, full_name text, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, u.email
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.notifications_opt_in
     and p.privacy_accepted_at is not null
     and u.email_confirmed_at is not null;
$$;
revoke all on function public.notification_recipients() from public, anon, authenticated;
grant execute on function public.notification_recipients() to service_role;

-- ---------------------------------------------------------------------
-- Privileges: admin functions are callable by signed-in users, and each
-- one rejects non-administrators itself.
-- ---------------------------------------------------------------------
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'admin\_%'
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;

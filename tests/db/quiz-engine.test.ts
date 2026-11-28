import { describe, expect, it } from 'vitest';
import { withDb, type AttemptPayload } from './helpers';

describe('weekly quiz scheduling', () => {
  it('seeds four sample weeks of five questions, scheduled one week apart from the start date', () =>
    withDb(async (db) => {
      await db.as({ kind: 'superuser' });
      const rows = await db.query<{ week_number: number; n: string; days: string }>(
        `select week_number,
                (select count(*) from public.weekly_quiz_questions w where w.quiz_id = q.id) as n,
                extract(epoch from (closes_at - opens_at)) / 86400 as days
           from public.weekly_quizzes q where is_sample order by week_number`,
      );
      expect(rows.map((r) => r.week_number)).toEqual([1, 2, 3, 4]);
      expect(rows.every((r) => Number(r.n) === 5)).toBe(true);
      expect(rows.every((r) => Math.round(Number(r.days)) === 7)).toBe(true);
    }));

  it('reschedules sample weeks relative to an administrator start date at midnight Asia/Muscat', () =>
    withDb(async (db) => {
      const admin = await db.createUser({ admin: true });
      await db.as({ kind: 'user', id: admin });
      await db.query(`select public.admin_reschedule_sample_quizzes('2030-01-06')`);
      await db.as({ kind: 'superuser' });
      const rows = await db.query<{ week_number: number; opens: string; status: string }>(
        `select week_number, to_char(opens_at at time zone 'Asia/Muscat', 'YYYY-MM-DD HH24:MI') as opens, status
           from public.weekly_quizzes where is_sample order by week_number`,
      );
      expect(rows.map((r) => r.opens)).toEqual([
        '2030-01-06 00:00',
        '2030-01-13 00:00',
        '2030-01-20 00:00',
        '2030-01-27 00:00',
      ]);
      expect(rows.every((r) => r.status === 'scheduled')).toBe(true);
    }));

  it('computes phases from the clock and refreshes stored statuses', () =>
    withDb(async (db) => {
      await db.as({ kind: 'superuser' });
      await db.query(`update public.weekly_quizzes set opens_at = now() - interval '8 days',
                       closes_at = now() - interval '1 day', status = 'published' where week_number = 1`);
      await db.query(`update public.weekly_quizzes set opens_at = now() - interval '1 hour',
                       closes_at = now() + interval '6 days', status = 'scheduled' where week_number = 2`);
      const phases = await db.query<{ week_number: number; phase: string }>(
        `select week_number, public.quiz_phase(status, opens_at, closes_at) as phase
           from public.weekly_quizzes where week_number in (1, 2, 3) order by 1`,
      );
      expect(phases.map((p) => p.phase)).toEqual(['closed', 'open', 'upcoming']);
      await db.query('select public.refresh_quiz_statuses()');
      const statuses = await db.query<{ status: string }>(
        'select status from public.weekly_quizzes where week_number in (1, 2, 3) order by week_number',
      );
      expect(statuses.map((s) => s.status)).toEqual(['closed', 'published', 'scheduled']);
    }));

  it('refuses to start upcoming or closed quizzes (backend enforcement)', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const upcoming = await db.quizId(2);
      const closed = await db.quizId(1);
      await db.query(`update public.weekly_quizzes set status = 'closed', closed_at = now() where id = $1`, [closed]);
      await db.as({ kind: 'user', id: uid });
      expect(await db.error('select public.start_attempt($1)', [upcoming])).toMatch(/not open/);
      expect(await db.error('select public.start_attempt($1)', [closed])).toMatch(/not open/);
    }));

  it('rejects saving answers once the closing time has passed', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const quiz = await db.quizId(1);
      await db.as({ kind: 'user', id: uid });
      const payload = await db.one<AttemptPayload>('select public.start_attempt($1)', [quiz]);
      await db.as({ kind: 'superuser' });
      await db.query(`update public.weekly_quizzes set closes_at = now() - interval '1 second',
                       opens_at = now() - interval '7 days' where id = $1`, [quiz]);
      await db.as({ kind: 'user', id: uid });
      const q = payload.questions[0];
      expect(
        await db.error('select public.save_answer($1, $2, $3)', [payload.attempt!.id, q.quiz_question_id, q.options[0].id]),
      ).toMatch(/closed/);
      expect(await db.error('select public.submit_attempt($1)', [payload.attempt!.id])).toMatch(/closed/);
    }));

  it('hides draft quizzes from the public', () =>
    withDb(async (db) => {
      await db.as({ kind: 'superuser' });
      await db.query(`update public.weekly_quizzes set status = 'draft' where week_number = 4`);
      await db.as({ kind: 'anon' });
      const weeks = await db.query<{ week_number: number }>('select week_number from public.weekly_quizzes order by 1');
      expect(weeks.map((w) => w.week_number)).toEqual([1, 2, 3]);
      const overview = await db.one<{ quizzes: Array<{ week_number: number }> }>('select public.get_quiz_overview()');
      expect(overview.quizzes.map((q) => q.week_number)).toEqual([3, 2, 1]);
    }));

  it('requires exactly five questions to publish and prevents overlapping schedules', () =>
    withDb(async (db) => {
      const admin = await db.createUser({ admin: true });
      await db.as({ kind: 'user', id: admin });
      const quiz = await db.one<{ id: string }>(
        `select public.admin_save_quiz(null, $1::jsonb)`,
        [JSON.stringify({ week_number: 9, title: 'Week 9', topic: 'Testing',
          opens_at: '2031-01-05T00:00:00+04:00', closes_at: '2031-01-11T23:59:59+04:00' })],
      );
      expect(await db.error('select public.admin_publish_quiz($1)', [quiz.id])).toMatch(/exactly five/);
      await db.query('select public.admin_auto_select_questions($1)', [quiz.id]);
      expect(await db.error('select public.admin_publish_quiz($1)', [quiz.id])).toBeNull();

      const clash = await db.one<{ id: string }>(
        `select public.admin_save_quiz(null, $1::jsonb)`,
        [JSON.stringify({ week_number: 10, title: 'Week 10', topic: 'Testing',
          opens_at: '2031-01-08T00:00:00+04:00', closes_at: '2031-01-14T23:59:59+04:00' })],
      );
      await db.query('select public.admin_auto_select_questions($1)', [clash.id]);
      expect(await db.error('select public.admin_publish_quiz($1)', [clash.id])).toMatch(/overlaps/);
    }));
});

describe('question selection', () => {
  const newQuestion = (n: number, topic: string, difficulty = 'medium') => ({
    category: 'digital-education',
    topic,
    difficulty,
    question_text: `Sample question number ${n} about ${topic}?`,
    options: ['Option one', 'Option two', 'Option three', 'Option four'],
    correct_option: 'B',
    explanation: 'Because option two is correct.',
    reference_url: 'https://www.unesco.org/en/digital-education',
  });

  it('automatically selects five matching questions that were not used in recent weeks', () =>
    withDb(async (db) => {
      const admin = await db.createUser({ admin: true });
      await db.as({ kind: 'user', id: admin });
      const items = [1, 2, 3, 4, 5, 6].map((n) => newQuestion(n, 'Media literacy'));
      await db.query('select public.admin_import_questions($1::jsonb)', [JSON.stringify(items)]);
      const quiz = await db.one<{ id: string }>(
        `select public.admin_save_quiz(null, $1::jsonb)`,
        [JSON.stringify({ week_number: 5, title: 'Week 5', topic: 'Media literacy',
          opens_at: '2031-02-01T00:00:00+04:00', closes_at: '2031-02-07T23:59:59+04:00' })],
      );
      const result = await db.one<{ questions: Array<{ topic: string; code: string }>; selection_note: string }>(
        `select public.admin_auto_select_questions($1, p_topic => 'Media literacy')`,
        [quiz.id],
      );
      expect(result.questions).toHaveLength(5);
      expect(result.questions.every((q) => q.topic === 'Media literacy')).toBe(true);
      expect(result.selection_note).toMatch(/All five/);
    }));

  it('avoids questions used in consecutive weeks when alternatives exist', () =>
    withDb(async (db) => {
      const admin = await db.createUser({ admin: true });
      await db.as({ kind: 'user', id: admin });
      const items = Array.from({ length: 5 }, (_, i) => newQuestion(i + 10, 'Fresh topic'));
      await db.query('select public.admin_import_questions($1::jsonb)', [JSON.stringify(items)]);
      const quiz = await db.one<{ id: string }>(
        `select public.admin_save_quiz(null, $1::jsonb)`,
        [JSON.stringify({ week_number: 5, title: 'Week 5', topic: 'Anything',
          opens_at: '2031-02-01T00:00:00+04:00', closes_at: '2031-02-07T23:59:59+04:00' })],
      );
      // No topic filter: the only questions not used in weeks 1-4 are the five new ones.
      const result = await db.one<{ questions: Array<{ code: string; topic: string }> }>(
        'select public.admin_auto_select_questions($1)',
        [quiz.id],
      );
      expect(result.questions.every((q) => q.topic === 'Fresh topic')).toBe(true);
    }));

  it('validates manual selection: five distinct, active questions', () =>
    withDb(async (db) => {
      const admin = await db.createUser({ admin: true });
      await db.as({ kind: 'superuser' });
      const ids = (await db.query<{ id: string }>('select id from public.questions order by code limit 5')).map((r) => r.id);
      await db.as({ kind: 'user', id: admin });
      const quiz = await db.one<{ id: string }>(
        `select public.admin_save_quiz(null, $1::jsonb)`,
        [JSON.stringify({ week_number: 6, title: 'Week 6', topic: 'Mixed',
          opens_at: '2031-03-01T00:00:00+04:00', closes_at: '2031-03-07T23:59:59+04:00' })],
      );
      expect(await db.error('select public.admin_set_quiz_questions($1, $2)', [quiz.id, ids.slice(0, 4)])).toMatch(/exactly five/);
      expect(await db.error('select public.admin_set_quiz_questions($1, $2)', [quiz.id, [...ids.slice(0, 4), ids[0]]])).toMatch(/different/);
      await db.query(`select public.admin_set_question_status($1, 'archived')`, [ids[4]]);
      expect(await db.error('select public.admin_set_quiz_questions($1, $2)', [quiz.id, ids])).toMatch(/active/);
      await db.query(`select public.admin_set_question_status($1, 'active')`, [ids[4]]);
      const saved = await db.one<{ questions: unknown[] }>('select public.admin_set_quiz_questions($1, $2)', [quiz.id, ids]);
      expect(saved.questions).toHaveLength(5);
    }));

  it('preserves published question versions when a question is edited', () =>
    withDb(async (db) => {
      const admin = await db.createUser({ admin: true });
      await db.as({ kind: 'superuser' });
      const qid = await db.one<string>(`select id from public.questions where code = 'Q-0001'`);
      const week1Id = await db.quizId(1);
      await db.as({ kind: 'user', id: admin });
      const current = await db.one<Record<string, unknown>>('select public.admin_get_question($1)', [qid]);
      const edited = await db.one<{ version: number; question_text: string }>(
        'select public.admin_save_question($1, $2::jsonb)',
        [qid, JSON.stringify({ ...current, question_text: 'What is the full name behind the acronym UNESCO?' })],
      );
      expect(edited.version).toBe(2);
      const week1 = await db.one<{ questions: Array<{ code: string; version: number; question_text: string }> }>(
        'select public.admin_get_quiz($1)',
        [week1Id],
      );
      await db.as({ kind: 'superuser' });
      const q = week1.questions.find((x) => x.code === 'Q-0001')!;
      expect(q.version).toBe(1);
      expect(q.question_text).toBe('What does UNESCO stand for?');
      expect(await db.error(`update public.question_versions set question_text = 'tampered'`)).toMatch(/immutable/);
    }));

  it('stores Arabic translations and treats a translation change as a new version', () =>
    withDb(async (db) => {
      const admin = await db.createUser({ admin: true });
      await db.as({ kind: 'superuser' });
      const qid = await db.one<string>(`select id from public.questions where code = 'Q-0003'`);
      await db.as({ kind: 'user', id: admin });
      const current = await db.one<{ question_text_ar: string; options_ar: string[]; explanation_ar: string; category_name_ar: string }>(
        'select public.admin_get_question($1)', [qid],
      );
      expect(current.question_text_ar).toBe('أين يقع المقر الرئيسي لليونسكو؟');
      expect(current.options_ar).toEqual(['جنيف', 'نيويورك', 'باريس', 'روما']);
      expect(current.explanation_ar.length).toBeGreaterThan(5);
      expect(current.category_name_ar).toBe('أساسيات اليونسكو');

      const same = await db.one<{ version: number }>('select public.admin_save_question($1, $2::jsonb)', [qid, JSON.stringify(current)]);
      expect(same.version).toBe(1);
      const changed = await db.one<{ version: number; question_text_ar: string }>(
        'select public.admin_save_question($1, $2::jsonb)',
        [qid, JSON.stringify({ ...current, question_text_ar: 'في أي مدينة يقع مقر اليونسكو؟' })],
      );
      expect(changed.version).toBe(2);
      expect(changed.question_text_ar).toBe('في أي مدينة يقع مقر اليونسكو؟');

      expect(await db.error('select public.admin_save_question($1, $2::jsonb)',
        [qid, JSON.stringify({ ...current, options_ar: ['أ', 'ب', '', 'د'] })])).toMatch(/Arabic answer options/);
      const cleared = await db.one<{ options_ar: string[] | null; question_text_ar: string | null }>(
        'select public.admin_save_question($1, $2::jsonb)',
        [qid, JSON.stringify({ ...current, question_text_ar: '', options_ar: ['', '', '', ''], explanation_ar: '' })],
      );
      expect(cleared.options_ar).toBeNull();
      expect(cleared.question_text_ar).toBeNull();
    }));
});

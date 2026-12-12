import { describe, expect, it } from 'vitest';
import { withDb, type AttemptPayload, type Db } from './helpers';

async function startWeek1(db: Db, uid: string) {
  const quiz = await db.quizId(1);
  const key = await db.answerKey(quiz);
  await db.as({ kind: 'user', id: uid });
  const payload = await db.one<AttemptPayload>('select public.start_attempt($1)', [quiz]);
  return { quiz, key, payload, attemptId: payload.attempt!.id };
}

/** The score stored in the database, read as superuser. */
async function storedScore(db: Db, attemptId: string) {
  await db.as({ kind: 'superuser' });
  return db.one<number>('select score from public.quiz_attempts where id = $1', [attemptId]);
}

/** Closes the quiz and publishes its results as a new administrator. */
async function closeAndPublish(db: Db, quiz: string) {
  const admin = await db.createUser({ admin: true });
  await db.query(`update public.weekly_quizzes set status = 'closed', closed_at = now() where id = $1`, [quiz]);
  await db.as({ kind: 'user', id: admin });
  await db.query('select public.admin_publish_results($1)', [quiz]);
}

describe('quiz submission and scoring', () => {
  it('serves five questions with four options each and no answer data while open', () =>
    withDb(async (db) => {
      const uid = await db.createUser({ name: 'Salim' });
      const { payload } = await startWeek1(db, uid);
      expect(payload.participant_name).toBe('Salim');
      expect(payload.questions).toHaveLength(5);
      for (const q of payload.questions) {
        expect(q.options).toHaveLength(4);
        expect(q.correct_option_id ?? null).toBeNull();
        expect(q.explanation ?? null).toBeNull();
        expect(q.reference_url ?? null).toBeNull();
      }
      expect(JSON.stringify(payload)).not.toMatch(/correct_option_id":"/);
    }));

  it('saves progress so a participant can resume, keeping the same order', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { quiz, payload, attemptId } = await startWeek1(db, uid);
      const q = payload.questions[2];
      await db.query('select public.save_answer($1, $2, $3)', [attemptId, q.quiz_question_id, q.options[1].id]);
      const resumed = await db.one<AttemptPayload>('select public.start_attempt($1)', [quiz]);
      expect(resumed.attempt!.id).toBe(attemptId);
      expect(resumed.questions.map((x) => x.quiz_question_id)).toEqual(payload.questions.map((x) => x.quiz_question_id));
      expect(resumed.questions[2].selected_option_id).toBe(q.options[1].id);
    }));

  it('grades on the server: one point per correct answer, out of five', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { key, payload, attemptId } = await startWeek1(db, uid);
      // Three correct, two wrong.
      const answers: Record<string, string> = {};
      payload.questions.forEach((q, i) => {
        const correct = key[q.quiz_question_id];
        answers[q.quiz_question_id] = i < 3 ? correct : q.options.find((o) => o.id !== correct)!.id;
      });
      const result = await db.one<{ score: number | null; max_score: number; percentage: number | null; status: string }>(
        'select public.submit_attempt($1, $2::jsonb)',
        [attemptId, JSON.stringify(answers)],
      );
      // Graded and stored now, but not shown until results are published.
      expect(result).toMatchObject({ score: null, max_score: 5, percentage: null, status: 'submitted', results_published: false });
      expect(await storedScore(db, attemptId)).toBe(3);
    }));

  it('awards score badges for a perfect submission only once results are published', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { quiz, key, attemptId } = await startWeek1(db, uid);
      const result = await db.one<{ score: number | null; new_achievements: Array<{ code: string }> }>(
        'select public.submit_attempt($1, $2::jsonb)',
        [attemptId, JSON.stringify(key)],
      );
      expect(result.score).toBeNull();
      expect(result.new_achievements.map((a) => a.code)).toEqual(['first_steps']);
      type Dash = { stats: { total_points: number; completed: number; current_streak: number; average_score: number };
        history: Array<{ score: number | null; results_published: boolean }>;
        achievements: Array<{ code: string; earned_at: string | null }> };
      const before = await db.one<Dash>('select public.get_my_dashboard()');
      expect(before.stats).toMatchObject({ total_points: 0, completed: 1, current_streak: 1, average_score: 0 });
      expect(before.history[0]).toMatchObject({ score: null, results_published: false });
      expect(before.achievements.find((a) => a.code === 'perfect_score')!.earned_at).toBeNull();

      await closeAndPublish(db, quiz);
      await db.as({ kind: 'user', id: uid });
      const after = await db.one<Dash>('select public.get_my_dashboard()');
      expect(after.stats).toMatchObject({ total_points: 5, completed: 1, average_score: 5 });
      expect(after.history[0]).toMatchObject({ score: 5, results_published: true });
      expect(after.achievements.find((a) => a.code === 'perfect_score')!.earned_at).toBeTruthy();
    }));

  it('scores unanswered questions as incorrect', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { key, payload, attemptId } = await startWeek1(db, uid);
      const first = payload.questions[0].quiz_question_id;
      await db.query('select public.submit_attempt($1, $2::jsonb)', [attemptId, JSON.stringify({ [first]: key[first] })]);
      expect(await storedScore(db, attemptId)).toBe(1);
    }));

  it('rejects an option that belongs to a different question', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { payload, attemptId } = await startWeek1(db, uid);
      const [a, b] = payload.questions;
      expect(
        await db.error('select public.save_answer($1, $2, $3)', [attemptId, a.quiz_question_id, b.options[0].id]),
      ).toMatch(/Invalid answer/);
    }));
});

describe('duplicate submission prevention', () => {
  it('allows only one final submission per participant per quiz', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { quiz, key, attemptId } = await startWeek1(db, uid);
      await db.query('select public.submit_attempt($1, $2::jsonb)', [attemptId, JSON.stringify(key)]);
      expect(await db.error('select public.submit_attempt($1)', [attemptId])).toMatch(/already been submitted/);
      const again = await db.one<AttemptPayload>('select public.start_attempt($1)', [quiz]);
      expect(again.attempt!.id).toBe(attemptId);
      expect(again.attempt!.status).toBe('submitted');
      // Answers cannot be changed after submission.
      expect(await db.error('select public.save_answer($1, $2, $3)', [attemptId, Object.keys(key)[0], key[Object.keys(key)[0]]])).toMatch(
        /already been submitted/,
      );
    }));

  it('enforces uniqueness at the database level', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { quiz } = await startWeek1(db, uid);
      await db.as({ kind: 'superuser' });
      const err = await db.error(
        `insert into public.quiz_attempts (quiz_id, user_id, question_order, option_order) values ($1, $2, '{}', '{}')`,
        [quiz, uid],
      );
      expect(err).toMatch(/quiz_attempts_one_per_participant/);
    }));
});

describe('protection of correct answers', () => {
  it('participants and anonymous visitors cannot read answer keys or the question bank', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      await db.as({ kind: 'user', id: uid });
      expect(await db.query('select * from public.question_answer_keys')).toHaveLength(0);
      expect(await db.query('select * from public.question_options')).toHaveLength(0);
      expect(await db.query('select * from public.weekly_quiz_questions')).toHaveLength(0);
      await db.as({ kind: 'anon' });
      expect(await db.error('select * from public.question_answer_keys')).toMatch(/permission denied/);
      expect(await db.error('select public.start_attempt(gen_random_uuid())')).toMatch(/permission denied/);
    }));

  it('withholds score and correctness until the quiz closes and results are published', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { quiz, key, attemptId } = await startWeek1(db, uid);
      await db.query('select public.submit_attempt($1, $2::jsonb)', [attemptId, JSON.stringify(key)]);

      const whileOpen = await db.one<AttemptPayload>('select public.get_attempt($1)', [quiz]);
      expect(whileOpen.review_available).toBe(false);
      expect(whileOpen.questions).toHaveLength(0);
      expect(await db.query('select * from public.participant_answers')).toHaveLength(0);

      expect(whileOpen.attempt!.score).toBeNull();
      expect(whileOpen.attempt!.percentage).toBeNull();
      // Reading the attempt row directly does not reveal the score either.
      expect(await db.query('select score from public.quiz_attempts')).toHaveLength(0);

      await db.as({ kind: 'superuser' });
      await db.query(`update public.weekly_quizzes set status = 'closed', closed_at = now() where id = $1`, [quiz]);
      await db.as({ kind: 'user', id: uid });
      const closedHidden = await db.one<AttemptPayload & { results_published: boolean }>('select public.get_attempt($1)', [quiz]);
      expect(closedHidden.results_published).toBe(false);
      expect(closedHidden.review_available).toBe(false);
      expect(closedHidden.attempt!.score).toBeNull();
      expect(closedHidden.questions).toHaveLength(0);
      const exported = await db.one<{ attempts: Array<{ score: number | null }> }>('select public.export_my_data()');
      expect(exported.attempts[0].score).toBeNull();

      await closeAndPublish(db, quiz);
      await db.as({ kind: 'user', id: uid });
      const review = await db.one<AttemptPayload>('select public.get_attempt($1)', [quiz]);
      expect(review.review_available).toBe(true);
      expect(review.attempt!.score).toBe(5);
      expect(review.attempt!.percentage).toBe(100);
      expect(await db.query('select score from public.quiz_attempts')).toEqual([{ score: 5 }]);
      expect(review.quiz.title_ar).toBe('الأسبوع 1: مدخل إلى اليونسكو');
      expect(review.questions).toHaveLength(5);
      for (const q of review.questions) {
        expect(q.correct_option_id).toBe(key[q.quiz_question_id]);
        expect(q.is_correct).toBe(true);
        expect(q.explanation).toBeTruthy();
        expect(q.question_text_ar).toMatch(/[\u0600-\u06FF]/);
        expect(q.explanation_ar).toMatch(/[\u0600-\u06FF]/);
        expect(q.options.every((o) => /[\u0600-\u06FF\d]/.test(o.text_ar ?? ''))).toBe(true);
        expect(q.reference_url).toMatch(/^https:\/\/(www\.unesco\.org|sdgs\.un\.org|www\.un\.org|lifelonglearning-toolkit\.uil\.unesco\.org)\//);
      }
    }));
});

describe('publishing results', () => {
  it('only administrators can publish, only after closing, and can hide results again', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const admin = await db.createUser({ admin: true });
      const { quiz, key, attemptId } = await startWeek1(db, uid);
      await db.query('select public.submit_attempt($1, $2::jsonb)', [attemptId, JSON.stringify(key)]);

      expect(await db.error('select public.admin_publish_results($1)', [quiz])).toMatch(/Administrator privileges required/);
      await db.as({ kind: 'anon' });
      expect(await db.error('select public.admin_publish_results($1)', [quiz])).toMatch(/permission denied/);

      await db.as({ kind: 'user', id: admin });
      expect(await db.error('select public.admin_publish_results($1)', [quiz])).toMatch(/only after the quiz has closed/);

      await db.as({ kind: 'superuser' });
      await db.query(`update public.weekly_quizzes set status = 'closed', closed_at = now() where id = $1`, [quiz]);
      await db.as({ kind: 'user', id: admin });
      const published = await db.one<{ results_published_at: string | null; results_published: boolean }>(
        'select public.admin_publish_results($1)', [quiz]);
      expect(published.results_published_at).toBeTruthy();
      expect(published.results_published).toBe(true);

      await db.as({ kind: 'anon' });
      const overview = await db.one<{ quizzes: Array<{ id: string; results_published: boolean }> }>('select public.get_quiz_overview()');
      expect(overview.quizzes.find((q) => q.id === quiz)!.results_published).toBe(true);

      await db.as({ kind: 'user', id: admin });
      const hidden = await db.one<{ results_published_at: string | null }>('select public.admin_unpublish_results($1)', [quiz]);
      expect(hidden.results_published_at).toBeNull();
      await db.as({ kind: 'user', id: uid });
      const again = await db.one<AttemptPayload>('select public.get_attempt($1)', [quiz]);
      expect(again.attempt!.score).toBeNull();
      expect(again.review_available).toBe(false);
    }));
});

describe('access control', () => {
  it('rejects administrator functions for regular participants and anonymous users', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      await db.as({ kind: 'user', id: uid });
      expect(await db.one('select public.is_admin()')).toBe(false);
      for (const sql of [
        'select public.admin_get_overview()',
        'select public.admin_list_questions()',
        `select public.admin_report('participants')`,
        'select public.admin_list_participants()',
        `select public.admin_grant_admin('someone@example.org')`,
        `select public.admin_save_question(null, '{}'::jsonb)`,
      ]) {
        expect(await db.error(sql)).toMatch(/Administrator privileges required/);
      }
      expect(await db.error(`insert into public.user_roles (user_id, role) values ($1, 'admin')`, [uid])).toMatch(
        /permission denied/,
      );
      expect(await db.error(`update public.profiles set full_name = 'Hacker' where id = $1`, [uid])).toMatch(
        /permission denied/,
      );
      await db.as({ kind: 'anon' });
      expect(await db.error('select public.admin_get_overview()')).toMatch(/permission denied/);
    }));

  it("prevents access to another participant's records", () =>
    withDb(async (db) => {
      const alice = await db.createUser({ name: 'Alice' });
      const bob = await db.createUser({ name: 'Bob' });
      const { attemptId, payload } = await startWeek1(db, alice);

      await db.as({ kind: 'user', id: bob });
      expect(await db.query('select * from public.quiz_attempts')).toHaveLength(0);
      expect(await db.query('select * from public.profiles where id = $1', [alice])).toHaveLength(0);
      const q = payload.questions[0];
      expect(await db.error('select public.save_answer($1, $2, $3)', [attemptId, q.quiz_question_id, q.options[0].id])).toMatch(
        /Attempt not found/,
      );
      expect(await db.error('select public.submit_attempt($1)', [attemptId])).toMatch(/Attempt not found/);
      const bobDash = await db.one<{ history: unknown[]; profile: { full_name: string } }>('select public.get_my_dashboard()');
      expect(bobDash.profile.full_name).toBe('Bob');
      expect(bobDash.history).toHaveLength(0);
    }));

  it('lets administrators manage the bank, import atomically, export and report', () =>
    withDb(async (db) => {
      const admin = await db.createUser({ admin: true });
      await db.as({ kind: 'user', id: admin });
      expect(await db.one('select public.is_admin()')).toBe(true);

      const bad = [
        { category: 'sdg4', topic: 'Valid', question_text: 'A valid question?', options: ['a', 'b', 'c', 'd'],
          correct_option: 'A', explanation: 'Explained here.', reference_url: 'https://sdgs.un.org/goals/goal4' },
        { category: 'sdg4', topic: 'Invalid', question_text: 'Missing an option?', options: ['a', 'b', 'c'],
          correct_option: 'A', explanation: 'Explained here.', reference_url: 'https://sdgs.un.org/goals/goal4' },
      ];
      expect(await db.error('select public.admin_import_questions($1::jsonb)', [JSON.stringify(bad)])).toMatch(/Row 2/);
      expect(await db.one('select count(*)::int from public.questions')).toBe(20);

      const exported = await db.one<Array<{ code: string; correct_option: string; options: string[] }>>(
        'select public.admin_export_questions()',
      );
      expect(exported).toHaveLength(20);
      expect(exported[0]).toMatchObject({ code: 'Q-0001', correct_option: 'A' });

      const overview = await db.one<{ registered_participants: number }>('select public.admin_get_overview()');
      expect(overview.registered_participants).toBeGreaterThanOrEqual(1);
      for (const r of ['participants', 'results', 'answers', 'participation', 'question_performance']) {
        expect(await db.error(`select public.admin_report($1)`, [r])).toBeNull();
      }
      const logs = await db.one<Array<{ action: string }>>('select public.admin_list_audit_logs()');
      expect(logs.some((l) => l.action === 'report.export')).toBe(true);
    }));

  it('rate limits rapid answer saving', () =>
    withDb(async (db) => {
      const uid = await db.createUser();
      const { attemptId, payload } = await startWeek1(db, uid);
      const q = payload.questions[0];
      let error: string | null = null;
      for (let i = 0; i < 125 && !error; i++) {
        error = await db.error('select public.save_answer($1, $2, $3)', [attemptId, q.quiz_question_id, q.options[i % 4].id]);
      }
      expect(error).toMatch(/Too many requests/);
    }));
});

import pg from 'pg';

/**
 * Integration-test helpers. Each test runs inside a transaction that is
 * rolled back, and can switch between the Postgres roles PostgREST uses
 * (anon / authenticated) with JWT claims, exactly as Supabase does.
 */
export const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 4 });

export type Actor = { kind: 'anon' } | { kind: 'user'; id: string } | { kind: 'superuser' };

export class Db {
  constructor(private readonly client: pg.PoolClient) {}

  async as(actor: Actor): Promise<this> {
    await this.client.query('reset role');
    if (actor.kind === 'superuser') {
      await this.client.query(`select set_config('request.jwt.claims', '', true)`);
      return this;
    }
    const claims = actor.kind === 'user' ? { sub: actor.id, role: 'authenticated' } : { role: 'anon' };
    await this.client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await this.client.query(`set local role ${actor.kind === 'user' ? 'authenticated' : 'anon'}`);
    return this;
  }

  async query<T extends pg.QueryResultRow = Record<string, unknown>>(sql: string, params: unknown[] = []) {
    return (await this.client.query<T>(sql, params)).rows;
  }

  async one<T = unknown>(sql: string, params: unknown[] = []): Promise<T> {
    const rows = await this.query(sql, params);
    return Object.values(rows[0] ?? {})[0] as T;
  }

  /** Runs `sql` and returns the error message, or null if it succeeded. Uses a savepoint. */
  async error(sql: string, params: unknown[] = []): Promise<string | null> {
    await this.client.query('savepoint try_block');
    try {
      await this.client.query(sql, params);
      await this.client.query('release savepoint try_block');
      return null;
    } catch (err) {
      await this.client.query('rollback to savepoint try_block');
      return (err as Error).message;
    }
  }

  /** Creates an auth user (which fires the signup trigger). */
  async createUser(opts: { email?: string; name?: string; verified?: boolean; admin?: boolean } = {}) {
    await this.as({ kind: 'superuser' });
    const email = opts.email ?? `user-${Math.random().toString(36).slice(2)}@example.org`;
    const id = await this.one<string>(
      `insert into auth.users (email, email_confirmed_at, raw_user_meta_data)
       values ($1, case when $2 then now() end, $3::jsonb) returning id`,
      [email, opts.verified ?? true, JSON.stringify({ full_name: opts.name ?? 'Test Participant', privacy_accepted: true })],
    );
    if (opts.admin) {
      await this.query(`insert into public.user_roles (user_id, role) values ($1, 'admin')`, [id]);
    }
    return id;
  }

  async quizId(week: number): Promise<string> {
    await this.as({ kind: 'superuser' });
    return this.one<string>('select id from public.weekly_quizzes where week_number = $1', [week]);
  }

  /** Map of quiz_question_id -> correct option id (superuser only). */
  async answerKey(quizId: string): Promise<Record<string, string>> {
    await this.as({ kind: 'superuser' });
    const rows = await this.query<{ id: string; correct: string }>(
      `select w.id, k.correct_option_id as correct
         from public.weekly_quiz_questions w
         join public.question_answer_keys k on k.question_version_id = w.question_version_id
        where w.quiz_id = $1`,
      [quizId],
    );
    return Object.fromEntries(rows.map((r) => [r.id, r.correct]));
  }
}

export async function withDb(fn: (db: Db) => Promise<void>): Promise<void> {
  const client = await pool.connect();
  await client.query('begin');
  try {
    await fn(new Db(client));
  } finally {
    await client.query('rollback');
    client.release();
  }
}

export type AttemptPayload = {
  participant_name: string;
  quiz: { id: string; phase: string; title: string; title_ar?: string | null };
  attempt: { id: string; status: string; score: number | null; percentage: number | null } | null;
  review_available: boolean;
  questions: Array<{
    quiz_question_id: string;
    number: number;
    question_text: string;
    question_text_ar?: string | null;
    options: Array<{ id: string; text: string; text_ar?: string | null }>;
    selected_option_id: string | null;
    correct_option_id?: string | null;
    is_correct?: boolean | null;
    explanation?: string | null;
    explanation_ar?: string | null;
    reference_url?: string | null;
  }>;
};

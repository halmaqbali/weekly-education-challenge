import { describe, expect, it } from 'vitest';
import { withDb } from './helpers';

describe('registration and verification (database)', () => {
  it('creates a profile from signup metadata with a cleaned name and consent timestamp', () =>
    withDb(async (db) => {
      await db.as({ kind: 'superuser' });
      const id = await db.one<string>(
        `insert into auth.users (email, raw_user_meta_data)
         values ('amal@example.org', '{"full_name":"  Amal   Al Harthy ","privacy_accepted":true,"notifications_opt_in":true}')
         returning id`,
      );
      const [profile] = await db.query<{
        full_name: string;
        privacy_accepted_at: Date | null;
        notifications_opt_in: boolean;
      }>('select full_name, privacy_accepted_at, notifications_opt_in from public.profiles where id = $1', [id]);
      expect(profile.full_name).toBe('Amal Al Harthy');
      expect(profile.privacy_accepted_at).not.toBeNull();
      expect(profile.notifications_opt_in).toBe(true);
    }));

  it('ignores the notification opt-in when the privacy policy was not accepted', () =>
    withDb(async (db) => {
      await db.as({ kind: 'superuser' });
      const id = await db.one<string>(
        `insert into auth.users (email, raw_user_meta_data)
         values ('n@example.org', '{"full_name":"Nasser","privacy_accepted":false,"notifications_opt_in":true}') returning id`,
      );
      const [p] = await db.query<{ notifications_opt_in: boolean; privacy_accepted_at: Date | null }>(
        'select notifications_opt_in, privacy_accepted_at from public.profiles where id = $1',
        [id],
      );
      expect(p.notifications_opt_in).toBe(false);
      expect(p.privacy_accepted_at).toBeNull();
    }));

  it.each([
    'Visit https://spam.example',
    'www.cheap-offers.com',
    '<script>alert(1)</script>',
    'x',
    '1234 Bot',
  ])('rejects suspicious or invalid names: %s', (name) =>
    withDb(async (db) => {
      await db.as({ kind: 'superuser' });
      const err = await db.error(
        `insert into auth.users (email, raw_user_meta_data) values ('bot@example.org', $1::jsonb)`,
        [JSON.stringify({ full_name: name, privacy_accepted: true })],
      );
      expect(err).toMatch(/Full name/);
    }));

  it('does not let an unverified account start a quiz', () =>
    withDb(async (db) => {
      const uid = await db.createUser({ verified: false });
      const quiz = await db.quizId(1);
      await db.as({ kind: 'user', id: uid });
      expect(await db.error('select public.start_attempt($1)', [quiz])).toMatch(/not verified/);
    }));

  it('requires privacy acceptance before taking part, and records it via update_my_profile', () =>
    withDb(async (db) => {
      await db.as({ kind: 'superuser' });
      const uid = await db.one<string>(
        `insert into auth.users (email, email_confirmed_at) values ('admin-made@example.org', now()) returning id`,
      );
      const quiz = await db.quizId(1);
      await db.as({ kind: 'user', id: uid });
      expect(await db.error('select public.start_attempt($1)', [quiz])).toMatch(/privacy policy/);
      await db.query('select public.update_my_profile(p_accept_privacy => true)');
      expect(await db.error('select public.start_attempt($1)', [quiz])).toBeNull();
    }));

  it('lets a returning participant read their own profile only', () =>
    withDb(async (db) => {
      const a = await db.createUser({ name: 'Participant A' });
      await db.createUser({ name: 'Participant B' });
      await db.as({ kind: 'user', id: a });
      const rows = await db.query<{ full_name: string }>('select full_name from public.profiles');
      expect(rows.map((r) => r.full_name)).toEqual(['Participant A']);
    }));
});

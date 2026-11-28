import { describe, expect, it } from 'vitest';
import { registrationSchema, signInSchema } from '../../src/lib/validation';
import { countdownParts, fromMuscatInput, toMuscatInput } from '../../src/lib/time';
import { motivationalMessage, percentage } from '../../src/lib/results';
import { parseCsv, toCsv } from '../../src/lib/csv';
import { parseQuestionCsv, parseQuestionJson } from '../../src/lib/questionImport';
import { safeNextPath } from '../../src/lib/paths';
import { pickFeaturedQuiz } from '../../src/lib/quizSelection';
import { toAppError } from '../../src/lib/errors';
import type { QuizSummary } from '../../src/types/domain';

describe('registration validation', () => {
  const valid = { fullName: '  Fatma   Al Balushi ', email: ' Fatma@Example.org ', acceptPrivacy: true, notificationsOptIn: false, website: '' };

  it('normalises a valid submission', () => {
    const r = registrationSchema.parse(valid);
    expect(r.fullName).toBe('Fatma Al Balushi');
    expect(r.email).toBe('fatma@example.org');
  });
  it('requires privacy consent', () => {
    expect(registrationSchema.safeParse({ ...valid, acceptPrivacy: false }).success).toBe(false);
  });
  it.each(['a', 'http://spam.example', 'Buy at shop.com', '<b>x</b>', '99 Bot'])('rejects bad name %s', (fullName) => {
    expect(registrationSchema.safeParse({ ...valid, fullName }).success).toBe(false);
  });
  it('rejects invalid emails and filled honeypots', () => {
    expect(registrationSchema.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...valid, website: 'http://bot' }).success).toBe(false);
    expect(signInSchema.safeParse({ email: 'x@y.org', website: 'spam' }).success).toBe(false);
  });
  it('accepts names in other scripts', () => {
    expect(registrationSchema.safeParse({ ...valid, fullName: 'حسين المقبالي' }).success).toBe(true);
  });
});

describe('time helpers (Asia/Muscat)', () => {
  it('round-trips datetime-local values at UTC+4', () => {
    expect(fromMuscatInput('2026-12-06T00:00')).toBe('2026-12-06T00:00:00+04:00');
    expect(toMuscatInput('2026-12-05T20:00:00Z')).toBe('2026-12-06T00:00');
  });
  it('computes countdowns and never goes negative', () => {
    expect(countdownParts(90_061_000, 0)).toMatchObject({ days: 1, hours: 1, minutes: 1, seconds: 1 });
    expect(countdownParts(0, 5000).totalMs).toBe(0);
  });
});

describe('score helpers', () => {
  it('calculates percentages out of five', () => {
    expect([0, 1, 2, 3, 4, 5].map((s) => percentage(s))).toEqual([0, 20, 40, 60, 80, 100]);
  });
  it('gives a motivational message for every score', () => {
    for (let s = 0; s <= 5; s++) expect(motivationalMessage(s).length).toBeGreaterThan(10);
    expect(motivationalMessage(5)).toMatch(/perfect/i);
  });
});

describe('CSV', () => {
  it('escapes quotes, commas, newlines and spreadsheet formulas', () => {
    const csv = toCsv([{ a: 'x,"y"', b: '=SUM(A1)', c: 'line\nbreak' }]);
    expect(csv).toBe('a,b,c\r\n"x,""y""",\'=SUM(A1),"line\nbreak"\r\n');
    expect(parseCsv(csv)).toEqual([['a', 'b', 'c'], ['x,"y"', "'=SUM(A1)", 'line\nbreak']]);
  });
});

describe('question import parsing', () => {
  const header = 'category,topic,difficulty,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,reference_url';
  it('parses a valid CSV row', () => {
    const r = parseQuestionCsv(`${header}\nsdg4,SDG 4,easy,Which goal?,SDG 1,SDG 4,SDG 7,SDG 13,b,SDG 4 is education.,https://sdgs.un.org/goals/goal4\n`);
    expect(r.errors).toEqual([]);
    expect(r.items[0]).toMatchObject({ correct_option: 'B', options: ['SDG 1', 'SDG 4', 'SDG 7', 'SDG 13'], status: 'active' });
  });
  it('reports invalid rows with their row number', () => {
    const r = parseQuestionCsv(`${header}\nsdg4,SDG 4,easy,Which goal?,a,b,c,,E,Expl here,http://insecure\n`);
    expect(r.errors[0]).toMatch(/^Row 1:/);
    expect(r.errors[0]).toMatch(/https/);
  });
  it('parses the bundled sample JSON shape', () => {
    const r = parseQuestionJson(JSON.stringify([{ category: 'sdg4', topic: 'Topic', question_text: 'Question?', options: ['a', 'b', 'c', 'd'], correct_option: 'A', explanation: 'Because.', reference_url: 'https://sdgs.un.org' }]));
    expect(r.errors).toEqual([]);
    expect(parseQuestionJson('not json').errors[0]).toMatch(/valid JSON/);
  });
});

describe('navigation safety and quiz selection', () => {
  it('only allows in-app redirect targets', () => {
    expect(safeNextPath('/quiz')).toBe('/quiz');
    expect(safeNextPath('//evil.example')).toBe('/dashboard');
    expect(safeNextPath('https://evil.example')).toBe('/dashboard');
    expect(safeNextPath(null, '/x')).toBe('/x');
  });
  it('features the open quiz, then the next upcoming, then the latest closed', () => {
    const q = (id: string, phase: QuizSummary['phase'], opens: string): QuizSummary => ({
      id, phase, week_number: 1, title: id, topic: id, description: null, opens_at: opens, closes_at: opens, question_count: 5,
    });
    expect(pickFeaturedQuiz([q('a', 'closed', '2026-01-01'), q('b', 'open', '2026-01-08'), q('c', 'upcoming', '2026-01-15')])?.id).toBe('b');
    expect(pickFeaturedQuiz([q('a', 'closed', '2026-01-01'), q('c', 'upcoming', '2026-01-22'), q('d', 'upcoming', '2026-01-15')])?.id).toBe('d');
    expect(pickFeaturedQuiz([q('a', 'closed', '2026-01-01'), q('e', 'closed', '2026-01-08')])?.id).toBe('e');
  });
  it('maps auth errors to friendly messages', () => {
    expect(toAppError({ code: 'otp_expired', message: 'Email link is invalid or has expired' }).message).toMatch(/expired/);
    expect(toAppError({ message: 'Signups not allowed for otp' }).code).toBe('otp_disabled');
    expect(toAppError({ code: 'over_email_send_rate_limit' }).message).toMatch(/Too many/);
  });
});

describe('publishable key guard', async () => {
  const { isPublishableKey } = await import('../../src/lib/env');
  const jwt = (role: string) => `x.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.y`;
  it('accepts publishable and anon keys and rejects secret keys', () => {
    expect(isPublishableKey('sb_publishable_abc')).toBe(true);
    expect(isPublishableKey(jwt('anon'))).toBe(true);
    expect(isPublishableKey('sb_secret_abc')).toBe(false);
    expect(isPublishableKey(jwt('service' + '_role'))).toBe(false);
  });
});

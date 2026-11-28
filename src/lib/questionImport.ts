import { z } from 'zod';
import { parseCsv } from './csv';
import type { QuestionInput } from '../types/domain';

export const QUESTION_CSV_COLUMNS = [
  'code', 'category', 'topic', 'difficulty', 'status', 'question_text',
  'option_a', 'option_b', 'option_c', 'option_d', 'correct_option', 'explanation', 'reference_url',
  'question_text_ar', 'option_a_ar', 'option_b_ar', 'option_c_ar', 'option_d_ar', 'explanation_ar',
] as const;

/** Columns that may be left out of an import file. Arabic is optional. */
const OPTIONAL_COLUMNS = new Set<string>(['code', 'status', 'question_text_ar', 'option_a_ar', 'option_b_ar', 'option_c_ar', 'option_d_ar', 'explanation_ar']);

const optionalText = z.string().trim().nullish().transform((v) => v || null);

const questionSchema = z.object({
  code: z.string().trim().optional().transform((v) => v || undefined),
  category: z.string().trim().min(1, 'category is required'),
  topic: z.string().trim().min(2, 'topic is required'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  status: z.enum(['active', 'inactive', 'archived']).default('active'),
  question_text: z.string().trim().min(5, 'question_text is required'),
  options: z.array(z.string().trim().min(1, 'options cannot be empty')).length(4, 'exactly four options are required'),
  correct_option: z.string().trim().toUpperCase().pipe(z.enum(['A', 'B', 'C', 'D'], { error: 'correct_option must be A, B, C or D' })),
  explanation: z.string().trim().min(5, 'explanation is required'),
  reference_url: z.string().trim().regex(/^https:\/\/\S+$/, 'reference_url must start with https://'),
  question_text_ar: optionalText,
  explanation_ar: optionalText,
  options_ar: z.array(z.string().nullish().transform((v) => (v ?? '').trim())).nullish()
    .transform((v) => (v && v.some(Boolean) ? v : null))
    .refine((v) => v === null || (v.length === 4 && v.every(Boolean)), 'Arabic options: give all four or leave all empty'),
});

export interface ImportResult {
  items: QuestionInput[];
  errors: string[];
}

function validate(raw: unknown[]): ImportResult {
  const items: QuestionInput[] = [];
  const errors: string[] = [];
  raw.forEach((entry, i) => {
    const parsed = questionSchema.safeParse(entry);
    if (parsed.success) items.push(parsed.data);
    else errors.push(`Row ${i + 1}: ${parsed.error.issues.map((x) => x.message).join('; ')}`);
  });
  return { items, errors };
}

export function parseQuestionJson(text: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { items: [], errors: ['The file is not valid JSON.'] };
  }
  const list = Array.isArray(data) ? data : (data as { questions?: unknown })?.questions;
  if (!Array.isArray(list)) return { items: [], errors: ['Expected a JSON array of questions.'] };
  return validate(list);
}

export function parseQuestionCsv(text: string): ImportResult {
  const rows = parseCsv(text);
  if (rows.length < 2) return { items: [], errors: ['The CSV file has no question rows.'] };
  const header = rows[0]!.map((h) => h.trim().toLowerCase());
  const missing = QUESTION_CSV_COLUMNS.filter((c) => !OPTIONAL_COLUMNS.has(c) && !header.includes(c));
  if (missing.length) return { items: [], errors: [`Missing columns: ${missing.join(', ')}`] };
  const get = (row: string[], col: string) => row[header.indexOf(col)] ?? '';
  const raw = rows.slice(1).map((row) => ({
    code: get(row, 'code'),
    category: get(row, 'category'),
    topic: get(row, 'topic'),
    difficulty: get(row, 'difficulty').trim().toLowerCase() || undefined,
    status: get(row, 'status').trim().toLowerCase() || undefined,
    question_text: get(row, 'question_text'),
    options: [get(row, 'option_a'), get(row, 'option_b'), get(row, 'option_c'), get(row, 'option_d')],
    correct_option: get(row, 'correct_option'),
    explanation: get(row, 'explanation'),
    reference_url: get(row, 'reference_url'),
    question_text_ar: get(row, 'question_text_ar'),
    options_ar: [get(row, 'option_a_ar'), get(row, 'option_b_ar'), get(row, 'option_c_ar'), get(row, 'option_d_ar')],
    explanation_ar: get(row, 'explanation_ar'),
  }));
  return validate(raw);
}

export function questionsToCsvRows(items: QuestionInput[]): Record<string, unknown>[] {
  return items.map((q) => ({
    code: q.code ?? '', category: q.category, topic: q.topic, difficulty: q.difficulty, status: q.status,
    question_text: q.question_text, option_a: q.options[0], option_b: q.options[1], option_c: q.options[2],
    option_d: q.options[3], correct_option: q.correct_option, explanation: q.explanation, reference_url: q.reference_url,
    question_text_ar: q.question_text_ar ?? '', option_a_ar: q.options_ar?.[0] ?? '', option_b_ar: q.options_ar?.[1] ?? '',
    option_c_ar: q.options_ar?.[2] ?? '', option_d_ar: q.options_ar?.[3] ?? '', explanation_ar: q.explanation_ar ?? '',
  }));
}

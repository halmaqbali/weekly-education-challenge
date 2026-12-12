import { rpc } from './rpc';
import { supabase } from '../lib/supabase';
import { toAppError } from '../lib/errors';
import type {
  AdminOverview, AdminParticipant, AdminQuestion, AdminQuiz, AuditLogEntry, Category,
  Difficulty, QuestionInput, QuestionStatus, QuizInput, ReportKind,
} from '../types/domain';

export async function listCategories(): Promise<Category[]> {
  const { data, error } = await supabase.from('categories').select('id, slug, name, name_ar, description').order('name');
  if (error) throw toAppError(error);
  return data as Category[];
}

export interface QuestionFilters {
  search?: string;
  categoryId?: number | null;
  topic?: string | null;
  difficulty?: Difficulty | null;
  status?: QuestionStatus | null;
}

export const listQuestions = (f: QuestionFilters = {}) =>
  rpc<AdminQuestion[]>('admin_list_questions', {
    p_search: f.search || null,
    p_category_id: f.categoryId ?? null,
    p_topic: f.topic || null,
    p_difficulty: f.difficulty || null,
    p_status: f.status || null,
  });

export const getQuestion = (id: string) => rpc<AdminQuestion>('admin_get_question', { p_question_id: id });
export const saveQuestion = (id: string | null, payload: QuestionInput) =>
  rpc<AdminQuestion>('admin_save_question', { p_question_id: id, p_payload: payload });
export const setQuestionStatus = (id: string, status: QuestionStatus) =>
  rpc<AdminQuestion>('admin_set_question_status', { p_question_id: id, p_status: status });
export const importQuestions = (items: QuestionInput[]) =>
  rpc<{ created: number; updated: number }>('admin_import_questions', { p_items: items });
export const exportQuestions = () => rpc<QuestionInput[]>('admin_export_questions');

export const listQuizzes = () => rpc<AdminQuiz[]>('admin_list_quizzes');
export const getQuiz = (id: string) => rpc<AdminQuiz>('admin_get_quiz', { p_quiz_id: id });
export const saveQuiz = (id: string | null, payload: QuizInput) =>
  rpc<AdminQuiz>('admin_save_quiz', { p_quiz_id: id, p_payload: payload });
export const setQuizQuestions = (id: string, questionIds: string[]) =>
  rpc<AdminQuiz>('admin_set_quiz_questions', { p_quiz_id: id, p_question_ids: questionIds });
export const autoSelectQuestions = (
  id: string,
  opts: { topic?: string | null; categoryId?: number | null; difficulty?: Difficulty | null; avoidRecentWeeks?: number },
) =>
  rpc<AdminQuiz>('admin_auto_select_questions', {
    p_quiz_id: id,
    p_topic: opts.topic || null,
    p_category_id: opts.categoryId ?? null,
    p_difficulty: opts.difficulty || null,
    p_avoid_recent_weeks: opts.avoidRecentWeeks ?? 4,
  });
export const publishQuiz = (id: string) => rpc<AdminQuiz>('admin_publish_quiz', { p_quiz_id: id });
export const closeQuiz = (id: string) => rpc<AdminQuiz>('admin_close_quiz', { p_quiz_id: id });
export const unpublishQuiz = (id: string) => rpc<AdminQuiz>('admin_unpublish_quiz', { p_quiz_id: id });
export const publishResults = (id: string) => rpc<AdminQuiz>('admin_publish_results', { p_quiz_id: id });
export const unpublishResults = (id: string) => rpc<AdminQuiz>('admin_unpublish_results', { p_quiz_id: id });
export const deleteQuiz = (id: string) => rpc<void>('admin_delete_quiz', { p_quiz_id: id });

export const getOverview = () => rpc<AdminOverview>('admin_get_overview');
export const listParticipants = (search: string, limit = 50, offset = 0) =>
  rpc<{ total: number; rows: AdminParticipant[] }>('admin_list_participants', { p_search: search || null, p_limit: limit, p_offset: offset });
export const participantHistory = (userId: string) =>
  rpc<{ stats: Record<string, number>; attempts: Array<Record<string, unknown>> }>('admin_participant_history', { p_user_id: userId });
export const runReport = (kind: ReportKind, quizId?: string | null) =>
  rpc<Record<string, unknown>[]>('admin_report', { p_report: kind, p_quiz_id: quizId ?? null });

export const listAdmins = () => rpc<Array<{ user_id: string; full_name: string; email: string; granted_at: string }>>('admin_list_admins');
export const grantAdmin = (email: string) => rpc<{ user_id: string }>('admin_grant_admin', { p_email: email });
export const revokeAdmin = (userId: string) => rpc<void>('admin_revoke_admin', { p_user_id: userId });
export const listAuditLogs = (limit = 200, action?: string) =>
  rpc<AuditLogEntry[]>('admin_list_audit_logs', { p_limit: limit, p_action: action || null });
export const getSettings = () => rpc<Record<string, unknown>>('admin_get_settings');
export const rescheduleSamples = (startDate: string) =>
  rpc<AdminQuiz[]>('admin_reschedule_sample_quizzes', { p_start: startDate });

/** Deletes a participant account and all of their data (Edge Function, admin only). */
export async function deleteParticipant(userId: string): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', { body: { user_id: userId, confirmation: 'DELETE' } });
  if (error) throw toAppError(error);
}

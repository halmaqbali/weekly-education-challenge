/** Types for the JSON returned by the database functions. */

export type QuizPhase = 'draft' | 'upcoming' | 'open' | 'closed';
export type QuizStatus = 'draft' | 'scheduled' | 'published' | 'closed';
export type AttemptStatus = 'in_progress' | 'submitted';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QuestionStatus = 'active' | 'inactive' | 'archived';
export type OptionLetter = 'A' | 'B' | 'C' | 'D';

export interface QuizSummary {
  id: string;
  week_number: number;
  title: string;
  topic: string;
  description: string | null;
  title_ar?: string | null;
  topic_ar?: string | null;
  description_ar?: string | null;
  opens_at: string;
  closes_at: string;
  phase: QuizPhase;
  results_published?: boolean;
  question_count: number;
  my_attempt_status?: AttemptStatus | null;
}

export interface QuizOverview {
  server_time: string;
  quizzes: QuizSummary[];
}

export interface AttemptOption {
  id: string;
  text: string;
  text_ar?: string | null;
}

export interface AttemptQuestion {
  quiz_question_id: string;
  number: number;
  question_text: string;
  question_text_ar?: string | null;
  options: AttemptOption[];
  selected_option_id: string | null;
  correct_option_id: string | null;
  is_correct: boolean | null;
  explanation: string | null;
  explanation_ar?: string | null;
  reference_url: string | null;
}

export interface AttemptInfo {
  id: string;
  status: AttemptStatus;
  started_at: string;
  last_saved_at: string;
  submitted_at: string | null;
  score: number | null;
  max_score: number;
  percentage: number | null;
}

export interface AttemptPayload {
  server_time: string;
  participant_name: string;
  quiz: QuizSummary;
  attempt: AttemptInfo | null;
  results_published?: boolean;
  review_available: boolean;
  questions: AttemptQuestion[];
}

export interface SubmissionResult {
  attempt_id: string;
  participant_name: string;
  quiz_title: string;
  quiz_title_ar?: string | null;
  /** null until the administrator publishes the results. */
  score: number | null;
  max_score: number;
  percentage: number | null;
  results_published?: boolean;
  status: AttemptStatus;
  new_achievements: Array<{ code: string; name: string }>;
}

export interface ParticipantStats {
  completed: number;
  total_points: number;
  perfect_scores: number;
  average_score: number;
  weeks_participated: number;
  current_streak: number;
  best_streak: number;
}

export interface HistoryEntry {
  quiz_id: string;
  week_number: number;
  title: string;
  topic: string;
  title_ar?: string | null;
  topic_ar?: string | null;
  status: AttemptStatus;
  score: number | null;
  max_score: number;
  submitted_at: string | null;
  phase: QuizPhase;
  results_published?: boolean;
  review_available: boolean;
}

export interface Achievement {
  code: string;
  name: string;
  description: string;
  icon: string;
  earned_at: string | null;
}

export interface Dashboard {
  profile: {
    full_name: string;
    email: string;
    notifications_opt_in: boolean;
    privacy_accepted_at: string | null;
    created_at: string;
  };
  stats: ParticipantStats;
  history: HistoryEntry[];
  achievements: Achievement[];
}

/** Shape used by the admin editor, import and export. */
export interface QuestionInput {
  code?: string | undefined;
  category: string;
  topic: string;
  difficulty: Difficulty;
  status: QuestionStatus;
  question_text: string;
  options: string[];
  correct_option: OptionLetter;
  explanation: string;
  reference_url: string;
  question_text_ar?: string | null | undefined;
  options_ar?: string[] | null | undefined;
  explanation_ar?: string | null | undefined;
}

export interface QuestionUsage {
  quiz_id: string;
  week_number: number;
  title: string;
  status: QuizStatus;
  opens_at: string;
  version: number;
}

export interface AdminQuestion extends QuestionInput {
  id: string;
  code: string;
  category_id: number;
  category_name: string;
  category_name_ar?: string | null;
  version: number;
  version_id: string;
  created_at: string;
  updated_at: string;
  usage: QuestionUsage[];
  versions?: Array<{ version: number; question_text: string; created_at: string }>;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  name_ar?: string | null;
  description: string | null;
}

export interface AdminQuizQuestion {
  position: number;
  question_id: string;
  code: string;
  topic: string;
  difficulty: Difficulty;
  version: number;
  question_text: string;
  question_text_ar?: string | null;
  options: string[];
  options_ar?: string[] | null;
  correct_option: OptionLetter;
  explanation: string;
  reference_url: string;
}

export interface AdminQuiz extends QuizSummary {
  status: QuizStatus;
  is_sample: boolean;
  published_at: string | null;
  closed_at: string | null;
  results_published_at: string | null;
  created_at: string;
  started_count: number;
  submitted_count: number;
  average_score: number | null;
  questions: AdminQuizQuestion[];
  selection_note?: string;
}

export interface QuizInput {
  week_number: number;
  title: string;
  topic: string;
  description: string;
  title_ar: string;
  topic_ar: string;
  description_ar: string;
  opens_at: string;
  closes_at: string;
}

export interface AdminOverview {
  registered_participants: number;
  verified_participants: number;
  current_quiz_id: string | null;
  weekly_participants: number;
  weekly_submissions: number;
  total_submissions: number;
  average_score: number;
  completion_rate: number;
  participation_trend: Array<{ week_number: number; title: string; started: number; submitted: number; average_score: number }>;
  registration_trend: Array<{ week_start: string; registrations: number }>;
}

export interface AdminParticipant {
  id: string;
  full_name: string;
  email: string;
  verified: boolean;
  registered_at: string;
  last_sign_in_at: string | null;
  notifications_opt_in: boolean;
  is_admin: boolean;
  quizzes_completed: number;
  total_points: number;
}

export interface AuditLogEntry {
  id: number;
  created_at: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  actor_name: string | null;
  actor_email: string | null;
}

export type ReportKind = 'participants' | 'results' | 'answers' | 'participation' | 'question_performance';

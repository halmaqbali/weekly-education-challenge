import { rpc } from './rpc';
import type { AttemptPayload, QuizOverview, SubmissionResult } from '../types/domain';

export const getQuizOverview = () => rpc<QuizOverview>('get_quiz_overview');

export const getAttempt = (quizId: string) => rpc<AttemptPayload>('get_attempt', { p_quiz_id: quizId });

export const startAttempt = (quizId: string) => rpc<AttemptPayload>('start_attempt', { p_quiz_id: quizId });

export const saveAnswer = (attemptId: string, quizQuestionId: string, optionId: string) =>
  rpc<{ saved_at: string }>('save_answer', {
    p_attempt_id: attemptId,
    p_quiz_question_id: quizQuestionId,
    p_option_id: optionId,
  });

export const submitAttempt = (attemptId: string, answers: Record<string, string>) =>
  rpc<SubmissionResult>('submit_attempt', { p_attempt_id: attemptId, p_answers: answers });

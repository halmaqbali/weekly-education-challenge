import type { QuizSummary } from '../types/domain';

/** The quiz to feature: the open one, else the next upcoming, else the latest closed. */
export function pickFeaturedQuiz(quizzes: QuizSummary[]): QuizSummary | undefined {
  const open = quizzes.filter((q) => q.phase === 'open').sort((a, b) => b.opens_at.localeCompare(a.opens_at));
  if (open[0]) return open[0];
  const upcoming = quizzes.filter((q) => q.phase === 'upcoming').sort((a, b) => a.opens_at.localeCompare(b.opens_at));
  if (upcoming[0]) return upcoming[0];
  return quizzes.filter((q) => q.phase === 'closed').sort((a, b) => b.closes_at.localeCompare(a.closes_at))[0];
}

export function previousQuizzes(quizzes: QuizSummary[]): QuizSummary[] {
  return quizzes.filter((q) => q.phase === 'closed').sort((a, b) => b.week_number - a.week_number);
}

export function upcomingQuizzes(quizzes: QuizSummary[], exclude?: string): QuizSummary[] {
  return quizzes.filter((q) => q.phase === 'upcoming' && q.id !== exclude).sort((a, b) => a.week_number - b.week_number);
}

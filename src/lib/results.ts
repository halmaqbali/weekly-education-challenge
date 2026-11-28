export const QUESTIONS_PER_QUIZ = 5;

export function percentage(score: number, max = QUESTIONS_PER_QUIZ): number {
  return max > 0 ? Math.round((score / max) * 100) : 0;
}

export function motivationalMessage(score: number): string {
  if (score >= 5) return 'Outstanding! A perfect score. You are a true champion of education.';
  if (score === 4) return 'Excellent work! You clearly know your stuff. Keep it up.';
  if (score === 3) return 'Good job! You are building solid knowledge. Review the explanations to go further.';
  if (score >= 1) return 'Nice effort! Every quiz is a chance to learn something new. See you next week.';
  return 'Thank you for taking part! Check the explanations after the quiz closes and try again next week.';
}

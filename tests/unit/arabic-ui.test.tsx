import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuestionCard } from '../../src/components/quiz/QuestionCard';
import { QuizReview } from '../../src/components/quiz/QuizReview';
import { setLang } from '../../src/i18n';
import type { AttemptQuestion } from '../../src/types/domain';

const question: AttemptQuestion = {
  quiz_question_id: 'q1', number: 3,
  question_text: 'Where is UNESCO headquartered?', question_text_ar: 'أين يقع المقر الرئيسي لليونسكو؟',
  options: [
    { id: 'a', text: 'Geneva', text_ar: 'جنيف' }, { id: 'b', text: 'New York', text_ar: 'نيويورك' },
    { id: 'c', text: 'Paris', text_ar: 'باريس' }, { id: 'd', text: 'Rome', text_ar: 'روما' },
  ],
  selected_option_id: 'c', correct_option_id: 'c', is_correct: true,
  explanation: 'UNESCO Headquarters is in Paris.', explanation_ar: 'يقع المقر الرئيسي لليونسكو في باريس.',
  reference_url: 'https://www.unesco.org/en/about',
};

afterEach(() => setLang('en'));

describe('quiz in Arabic', () => {
  it('shows the Arabic question, options and Arabic answer letters', () => {
    setLang('ar');
    render(<QuestionCard question={{ ...question, selected_option_id: null }} total={5} selected={undefined} onSelect={() => {}} />);
    expect(screen.getByText('السؤال 3 من 5')).toBeInTheDocument();
    expect(screen.getByText('أين يقع المقر الرئيسي لليونسكو؟')).toBeInTheDocument();
    expect(screen.getByText('باريس')).toBeInTheDocument();
    expect(screen.getByText('أ')).toBeInTheDocument();
    expect(screen.queryByText('Paris')).not.toBeInTheDocument();
  });

  it('shows the Arabic explanation in the review', () => {
    setLang('ar');
    render(<QuizReview questions={[question]} />);
    expect(screen.getByText('يقع المقر الرئيسي لليونسكو في باريس.')).toBeInTheDocument();
    expect(screen.getByText('المرجع الرسمي')).toBeInTheDocument();
  });

  it('falls back to English for questions without a translation', () => {
    setLang('ar');
    render(<QuestionCard question={{ ...question, question_text_ar: null, options: question.options.map((o) => ({ ...o, text_ar: null })) }}
      total={5} selected={undefined} onSelect={() => {}} />);
    expect(screen.getByText('Where is UNESCO headquartered?')).toBeInTheDocument();
    expect(screen.getByText('Paris')).toBeInTheDocument();
  });
});

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AttemptPayload } from '../../src/types/domain';

const quizService = vi.hoisted(() => ({
  getQuizOverview: vi.fn(),
  getAttempt: vi.fn(),
  startAttempt: vi.fn(),
  saveAnswer: vi.fn(),
  submitAttempt: vi.fn(),
}));
vi.mock('../../src/services/quiz', () => quizService);
vi.mock('../../src/services/participant', () => ({ updateProfile: vi.fn() }));

import { QuizPage } from '../../src/pages/QuizPage';

const future = new Date(Date.now() + 3 * 86_400_000).toISOString();
const quiz = { id: 'quiz-1', week_number: 1, title: 'Week 1: Introduction to UNESCO', topic: 'Introduction to UNESCO', description: 'About UNESCO', opens_at: new Date(Date.now() - 86_400_000).toISOString(), closes_at: future, phase: 'open' as const, question_count: 5 };

function question(n: number) {
  return {
    quiz_question_id: `qq${n}`, number: n, question_text: `Question ${n}?`,
    options: [0, 1, 2, 3].map((i) => ({ id: `q${n}o${i}`, text: `Answer ${n}-${i}` })),
    selected_option_id: null, correct_option_id: null, is_correct: null, explanation: null, reference_url: null,
  };
}

const inProgress: AttemptPayload = {
  server_time: new Date().toISOString(),
  participant_name: 'Hussein',
  quiz,
  attempt: { id: 'att-1', status: 'in_progress', started_at: '', last_saved_at: '', submitted_at: null, score: null, max_score: 5, percentage: null },
  review_available: false,
  questions: [1, 2, 3, 4, 5].map(question),
};

const renderQuiz = () => render(<MemoryRouter initialEntries={['/quiz']}><Routes><Route path="/quiz" element={<QuizPage />} /></Routes></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  quizService.getQuizOverview.mockResolvedValue({ server_time: new Date().toISOString(), quizzes: [quiz] });
  quizService.saveAnswer.mockResolvedValue({ saved_at: new Date().toISOString() });
});

describe('quiz interface', () => {
  it('shows participant, title, question number and progress without revealing answers', async () => {
    quizService.getAttempt.mockResolvedValue(inProgress);
    renderQuiz();
    expect(await screen.findByText('Question 1 of 5')).toBeInTheDocument();
    expect(screen.getByText('Hussein')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: quiz.title })).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(document.body.textContent).not.toMatch(/correct answer/i);
  });

  it('saves each answer, navigates with Previous/Next and reviews before submitting', async () => {
    quizService.getAttempt.mockResolvedValue(inProgress);
    quizService.submitAttempt.mockResolvedValue({ attempt_id: 'att-1', participant_name: 'Hussein', quiz_title: quiz.title, score: 4, max_score: 5, percentage: 80, status: 'submitted', new_achievements: [{ code: 'first_steps', name: 'First Steps' }] });
    renderQuiz();
    await screen.findByText('Question 1 of 5');

    for (let n = 1; n <= 5; n++) {
      await userEvent.click(screen.getByText(`Answer ${n}-1`));
      expect(quizService.saveAnswer).toHaveBeenLastCalledWith('att-1', `qq${n}`, `q${n}o1`);
      if (n < 5) await userEvent.click(screen.getByRole('button', { name: /^next/i }));
    }
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '5');
    await userEvent.click(screen.getByRole('button', { name: /previous/i }));
    expect(screen.getByText('Question 4 of 5')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /review answers/i }));
    expect(screen.getByRole('heading', { name: /review your answers/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /submit quiz/i }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: /yes, submit/i }));

    expect(quizService.submitAttempt).toHaveBeenCalledWith('att-1', { qq1: 'q1o1', qq2: 'q2o1', qq3: 'q3o1', qq4: 'q4o1', qq5: 'q5o1' });
    expect(await screen.findByTestId('score')).toHaveTextContent('4/5');
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText(/First Steps/)).toBeInTheDocument();
    expect(screen.getByText(/answers are revealed after the quiz closes/i)).toBeInTheDocument();
  });

  it('warns about unanswered questions on review', async () => {
    quizService.getAttempt.mockResolvedValue(inProgress);
    renderQuiz();
    await screen.findByText('Question 1 of 5');
    await userEvent.click(screen.getByRole('button', { name: /review answers/i }));
    expect(screen.getByText(/5 unanswered questions/i)).toBeInTheDocument();
  });

  it('resumes saved progress at the first unanswered question', async () => {
    const resumed = { ...inProgress, questions: inProgress.questions.map((q, i) => (i < 2 ? { ...q, selected_option_id: q.options[0]!.id } : q)) };
    quizService.getAttempt.mockResolvedValue(resumed);
    renderQuiz();
    expect(await screen.findByText('Question 3 of 5')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
  });

  it('shows the result but hides the review while the quiz is still open', async () => {
    quizService.getAttempt.mockResolvedValue({ ...inProgress, questions: [], attempt: { ...inProgress.attempt!, status: 'submitted', score: 3, percentage: 60, submitted_at: new Date().toISOString() } });
    renderQuiz();
    expect(await screen.findByTestId('score')).toHaveTextContent('3/5');
    expect(screen.getByText(/review opens after the quiz closes/i)).toBeInTheDocument();
  });

  it('tells the participant results are pending when the score is not published yet', async () => {
    quizService.getAttempt.mockResolvedValue({ ...inProgress, quiz: { ...quiz, phase: 'closed' }, results_published: false, questions: [], attempt: { ...inProgress.attempt!, status: 'submitted', submitted_at: new Date().toISOString() } });
    renderQuiz();
    expect(await screen.findByTestId('results-pending')).toBeInTheDocument();
    expect(screen.queryByTestId('score')).not.toBeInTheDocument();
    expect(screen.getByText(/results not published yet/i)).toBeInTheDocument();
  });

  it('hides the score straight after submitting when results are not published', async () => {
    quizService.getAttempt.mockResolvedValue(inProgress);
    quizService.submitAttempt.mockResolvedValue({ attempt_id: 'att-1', participant_name: 'Hussein', quiz_title: quiz.title, score: null, max_score: 5, percentage: null, results_published: false, status: 'submitted', new_achievements: [] });
    renderQuiz();
    await screen.findByText('Question 1 of 5');
    for (let n = 1; n <= 5; n++) {
      await userEvent.click(screen.getByText(`Answer ${n}-1`));
      if (n < 5) await userEvent.click(screen.getByRole('button', { name: /^next/i }));
    }
    await userEvent.click(screen.getByRole('button', { name: /review answers/i }));
    await userEvent.click(screen.getByRole('button', { name: /submit quiz/i }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /yes, submit/i }));
    expect(await screen.findByTestId('results-pending')).toBeInTheDocument();
    expect(screen.queryByTestId('score')).not.toBeInTheDocument();
    expect(screen.getByText(/when the results are published/i)).toBeInTheDocument();
  });

  it('shows answers, explanations and references after the quiz closes', async () => {
    const reviewed = inProgress.questions.map((q) => ({ ...q, selected_option_id: q.options[1]!.id, correct_option_id: q.options[1]!.id, is_correct: true, explanation: `Because ${q.number}.`, reference_url: 'https://www.unesco.org/en/faq' }));
    quizService.getAttempt.mockResolvedValue({ ...inProgress, quiz: { ...quiz, phase: 'closed' }, review_available: true, questions: reviewed, attempt: { ...inProgress.attempt!, status: 'submitted', score: 5, percentage: 100 } });
    renderQuiz();
    expect(await screen.findByRole('heading', { name: /review your answers/i })).toBeInTheDocument();
    expect(screen.getAllByText('Correct answer')).toHaveLength(5);
    expect(screen.getByText('Because 3.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /official reference/i })[0]).toHaveAttribute('href', 'https://www.unesco.org/en/faq');
  });
});

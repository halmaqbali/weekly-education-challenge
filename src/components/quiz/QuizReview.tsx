import type { AttemptQuestion } from '../../types/domain';
import { Card, cx } from '../ui/primitives';
import { Icon } from '../ui/Icon';

const LETTERS = ['A', 'B', 'C', 'D'];

/** Post-closing review: selected answer, correct answer, explanation and reference. */
export function QuizReview({ questions }: { questions: AttemptQuestion[] }) {
  return (
    <div className="space-y-4">
      {questions.map((q) => (
        <Card key={q.quiz_question_id} as="article">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-semibold text-navy-900"><span className="text-teal-600">Q{q.number}.</span> {q.question_text}</h3>
            {q.is_correct
              ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700"><Icon name="check" className="h-3.5 w-3.5" />Correct</span>
              : <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700"><Icon name="x" className="h-3.5 w-3.5" />Incorrect</span>}
          </div>
          <ul className="mt-4 space-y-2">
            {q.options.map((o, i) => {
              const correct = o.id === q.correct_option_id;
              const chosen = o.id === q.selected_option_id;
              return (
                <li key={o.id} className={cx('flex items-center gap-3 rounded-xl px-3 py-2 text-sm ring-1',
                  correct ? 'bg-emerald-50 ring-emerald-200' : chosen ? 'bg-red-50 ring-red-200' : 'ring-navy-100')}>
                  <span className="font-bold text-slate-500">{LETTERS[i]}</span>
                  <span className="flex-1">{o.text}</span>
                  {correct && <span className="text-xs font-semibold text-emerald-700">Correct answer</span>}
                  {chosen && !correct && <span className="text-xs font-semibold text-red-700">Your answer</span>}
                  {chosen && correct && <span className="sr-only">Your answer</span>}
                </li>
              );
            })}
          </ul>
          {!q.selected_option_id && <p className="mt-2 text-sm text-slate-500">You did not answer this question.</p>}
          {q.explanation && (
            <div className="mt-4 rounded-xl bg-brand-50 p-4 text-sm text-navy-900">
              <p className="font-semibold text-brand-700">Explanation</p>
              <p className="mt-1">{q.explanation}</p>
              {q.reference_url && (
                <a href={q.reference_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-semibold text-brand-700 underline">
                  Official reference <Icon name="external" className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

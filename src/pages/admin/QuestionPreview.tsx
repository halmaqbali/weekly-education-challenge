import type { QuestionInput } from '../../types/domain';
import { Button, Card, cx } from '../../components/ui/primitives';
import { Icon } from '../../components/ui/Icon';
import { useState } from 'react';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

export function QuestionPreview({ question, onClose }: { question: QuestionInput & { code?: string }; onClose: () => void }) {
  const hasArabic = Boolean(question.question_text_ar?.trim());
  const [ar, setAr] = useState(false);
  const text = ar ? question.question_text_ar! : question.question_text;
  const options = ar && question.options_ar?.every((o) => o.trim()) ? question.options_ar : question.options;
  const explanation = ar && question.explanation_ar?.trim() ? question.explanation_ar : question.explanation;
  const letters = ar ? ['أ', 'ب', 'ج', 'د'] : LETTERS;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Question preview" onClick={onClose}>
      <Card className="max-h-[90vh] w-full max-w-xl overflow-y-auto">
        <div onClick={(e) => e.stopPropagation()}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3"><p className="text-xs font-semibold uppercase tracking-wider text-teal-600">Preview {question.code}</p>
              {hasArabic && <button type="button" className="rounded-lg px-2 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-navy-100" onClick={() => setAr((v) => !v)}>{ar ? 'English' : 'العربية'}</button>}</div>
            <button onClick={onClose} aria-label="Close preview" className="rounded-lg p-1 text-slate-500 hover:bg-navy-50"><Icon name="x" /></button>
          </div>
          <div dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'}>
          <h2 className="mt-2 text-lg font-bold text-navy-900">{text}</h2>
          <ul className="mt-4 space-y-2">
            {options.map((o, i) => (
              <li key={i} className={cx('flex gap-3 rounded-xl px-3 py-2 text-sm ring-1', question.correct_option === LETTERS[i] ? 'bg-emerald-50 ring-emerald-200' : 'ring-navy-100')}>
                <span className="font-bold text-slate-500">{letters[i]}</span><span className="flex-1">{o}</span>
                {question.correct_option === LETTERS[i] && <span className="text-xs font-semibold text-emerald-700">Correct</span>}
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-xl bg-brand-50 p-3 text-sm">
            <p className="font-semibold text-brand-700">Explanation</p>
            <p className="mt-1">{explanation}</p>
            <a className="mt-2 inline-flex items-center gap-1 break-all text-brand-700 underline" href={question.reference_url} target="_blank" rel="noopener noreferrer" dir="ltr">{question.reference_url}</a>
          </div>
          </div>
          <div className="mt-4 flex justify-end"><Button variant="secondary" onClick={onClose}>Close</Button></div>
        </div>
      </Card>
    </div>
  );
}

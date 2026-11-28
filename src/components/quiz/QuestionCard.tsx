import type { AttemptQuestion } from '../../types/domain';
import { cx } from '../ui/primitives';
import { Icon } from '../ui/Icon';
import { optionLetter, useI18n } from '../../i18n';

/** One question with four selectable answers. Never shows correctness. */
export function QuestionCard({ question, total, selected, onSelect, disabled }: {
  question: AttemptQuestion;
  total: number;
  selected: string | undefined;
  onSelect: (optionId: string) => void;
  disabled?: boolean;
}) {
  const groupId = `q-${question.quiz_question_id}`;
  const { t, pick, lang } = useI18n();
  return (
    <fieldset className="animate-fade-up" key={question.quiz_question_id}>
      <legend className="w-full">
        <span className="text-sm font-semibold text-teal-600">{t('Question {n} of {total}', { n: question.number, total })}</span>
        <span id={`${groupId}-text`} className="mt-2 block font-display text-xl font-bold leading-snug text-navy-900 sm:text-2xl">{pick(question.question_text, question.question_text_ar)}</span>
      </legend>
      <div className="mt-6 space-y-3" role="radiogroup" aria-labelledby={`${groupId}-text`}>
        {question.options.map((opt, i) => {
          const isSelected = selected === opt.id;
          return (
            <label key={opt.id}
              className={cx(
                'flex cursor-pointer items-center gap-4 rounded-2xl border-2 bg-white p-4 transition-all duration-150',
                isSelected ? 'border-brand-500 bg-brand-50 shadow-sm' : 'border-navy-100 hover:border-brand-100 hover:bg-navy-50/50',
                disabled && 'cursor-not-allowed opacity-60',
              )}>
              <input type="radio" name={groupId} value={opt.id} checked={isSelected} disabled={disabled}
                onChange={() => onSelect(opt.id)} className="sr-only" />
              <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold',
                isSelected ? 'bg-brand-600 text-white' : 'bg-navy-50 text-navy-700')}>
                {isSelected ? <Icon name="check" className="h-5 w-5" /> : optionLetter(i, lang)}
              </span>
              <span className="text-[15px] text-navy-900 sm:text-base">{pick(opt.text, opt.text_ar)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

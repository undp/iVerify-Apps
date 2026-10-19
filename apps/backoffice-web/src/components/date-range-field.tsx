import { Calendar } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';
import { fieldBox } from './text-field';

export interface DateRange {
  /** YYYY-MM-DD, or '' when not set */
  from: string;
  to: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

const isDate = (text: string): boolean =>
  ISO.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`));

function DateInput({
  id,
  value,
  label,
  onValid,
}: {
  id?: string;
  value: string;
  label: string;
  onValid: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  // Follow the outside value when it changes (a reset), without fighting what is being typed
  if (shown !== value) {
    setShown(value);
    setText(value);
  }
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      aria-label={label}
      placeholder={t('common.datePlaceholder')}
      value={text}
      maxLength={10}
      aria-invalid={text !== '' && !isDate(text) ? true : undefined}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        if (next === '') onValid('');
        else if (isDate(next)) onValid(next);
      }}
      className="w-[5.5rem] bg-transparent text-sm text-text placeholder:text-text-subtle focus:outline-none aria-[invalid=true]:text-danger"
    />
  );
}

/** The time period filter: a calendar icon and two dates, written as 2026-06-25 as in the design. */
export function DateRangeField({
  value,
  onChange,
  className,
  id,
}: {
  /** Ties the label of a FormField to the first date */
  id?: string;
  value: DateRange;
  onChange: (value: DateRange) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cx(
        fieldBox,
        'flex h-10 items-center gap-3 px-3 focus-within:border-primary focus-within:outline-2 focus-within:outline-azure-200',
        className,
      )}
    >
      <Calendar aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
      <DateInput
        id={id}
        label={t('common.dateFrom')}
        value={value.from}
        onValid={(from) => onChange({ ...value, from })}
      />
      <DateInput
        label={t('common.dateTo')}
        value={value.to}
        onValid={(to) => onChange({ ...value, to })}
      />
    </div>
  );
}

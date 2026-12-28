import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';

/** What a control needs to be tied to its label, hint and error: spread it onto the input. */
export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  'aria-required'?: true;
}

/**
 * A label, a control, and under it a hint, an error or a character counter. The control comes as a function so the
 * field can give it the id and the aria attributes that tie the three together:
 *
 *   <FormField label="Name" required>{(control) => <TextField {...control} />}</FormField>
 */
export function FormField({
  label,
  hideLabel,
  hint,
  error,
  required,
  counter,
  action,
  className,
  children,
}: {
  label: ReactNode;
  /** Read by screen readers only, where the control says what it is by itself (a search box with its placeholder) */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Shows "12 / 80" under the control */
  counter?: { count: number; max: number };
  /** Something on the label's right, such as the "Generate password" link */
  action?: ReactNode;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={id}
          className={cx(
            'text-sm font-semibold text-text',
            hideLabel && 'sr-only',
          )}
        >
          {label}
          {required && (
            <span aria-hidden="true" className="text-danger">
              {' *'}
            </span>
          )}
          {required && (
            <span className="sr-only">{`(${t('common.required')})`}</span>
          )}
        </label>
        {action}
      </div>
      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-required': required ? true : undefined,
      })}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      {(hint || counter) && (
        <div className="flex justify-between gap-3 text-xs text-text-muted">
          <p id={hintId}>{hint}</p>
          {counter && (
            <span
              className={cx(
                'shrink-0',
                counter.count > counter.max && 'text-danger',
              )}
            >
              {t('common.characters', counter)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';

export interface Step {
  label: string;
  /** Where the step is; a step the person cannot go to yet has none */
  to?: string;
}

/**
 * The four steps of a story ("1. Research" ... "4. Final approval and publishing"): equal columns over a line, with a
 * blue line under the step the person is on. Steps are numbered from 0 in `current`.
 */
export function Stepper({
  steps,
  current,
}: {
  steps: Step[];
  current: number;
}) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('common.steps')}>
      <ol
        className="grid border-b border-line"
        style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}
      >
        {steps.map((step, index) => {
          const active = index === current;
          const classes = cx(
            '-mb-px block border-b-2 py-3 text-sm',
            // The first column starts at the left edge and the last ends at the right one, as in the design
            index === steps.length - 1
              ? 'text-right'
              : index === 0
                ? 'text-left'
                : 'text-center',
            active
              ? 'border-primary font-medium text-primary'
              : 'border-transparent text-ink-soft',
            step.to && !active && 'hover:text-text',
          );
          const text = `${index + 1}. ${step.label}`;
          return (
            <li key={step.label}>
              {step.to ? (
                <Link
                  to={step.to}
                  aria-current={active ? 'step' : undefined}
                  className={classes}
                >
                  {text}
                </Link>
              ) : (
                <span
                  aria-current={active ? 'step' : undefined}
                  className={cx(
                    classes,
                    !active && 'cursor-not-allowed opacity-60',
                  )}
                >
                  {text}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

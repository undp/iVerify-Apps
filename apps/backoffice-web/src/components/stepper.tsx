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
    // On a phone the steps keep their own width side by side and the bar scrolls, with the current one brought into sight
    <nav aria-label={t('common.steps')} className="overflow-x-auto">
      <ol className="grid min-w-full grid-flow-col auto-cols-max gap-x-6 border-b border-line sm:auto-cols-fr sm:gap-x-0">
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
            <li
              key={step.label}
              className="whitespace-nowrap sm:whitespace-normal"
              ref={
                active
                  ? (item) =>
                      item?.scrollIntoView?.({
                        inline: 'center',
                        block: 'nearest',
                      })
                  : undefined
              }
            >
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

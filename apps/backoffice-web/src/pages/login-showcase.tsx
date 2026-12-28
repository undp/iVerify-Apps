import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/badge';
import { CategoryChip } from '../components/badge';
import { VerdictGauge } from '../components/verdict-badge';

const VALUES = [
  { key: 'impartial', dot: 'bg-success' },
  { key: 'professional', dot: 'bg-warning' },
  { key: 'transparent', dot: 'bg-primary' },
];

/**
 * The right-hand panel of the sign-in screen: what the product does, with three small cards that show a request
 * moving to a verdict. The cards are decoration (sample text, not real data), so a screen reader skips them.
 */
export function LoginShowcase() {
  const { t } = useTranslation();
  return (
    <aside className="hidden flex-col justify-between bg-showcase px-16 py-16 lg:flex">
      <div />
      <div className="flex flex-col gap-10">
        <div className="flex max-w-lg flex-col gap-4">
          <p className="text-xs font-bold tracking-wider text-primary uppercase">
            {t('login.showcase.eyebrow')}
          </p>
          <h2 className="text-4xl leading-tight font-bold tracking-tight text-ink-soft">
            {t('login.showcase.heading')}
          </h2>
          <p className="text-base leading-relaxed text-text-muted">
            {t('login.showcase.body')}
          </p>
        </div>

        <div
          aria-hidden="true"
          className="relative h-[330px] w-full max-w-[540px]"
        >
          <div className="absolute top-0 left-0 w-[380px] rounded-xl bg-white p-5 shadow-float-sm">
            <div className="flex justify-between text-xs text-text-subtle">
              <span>{t('login.showcase.intake')}</span>
              <span>{t('login.showcase.ago')}</span>
            </div>
            <p className="mt-2 text-sm leading-5 font-semibold text-ink-soft">
              {t('login.showcase.claim')}
            </p>
            <div className="mt-3 flex gap-2">
              <Badge tone="progress" className="bg-primary-soft">
                {t('login.showcase.inProgress')}
              </Badge>
              <CategoryChip className="rounded-md border-0 bg-slate-100">
                {t('login.showcase.category')}
              </CategoryChip>
            </div>
          </div>

          <div className="absolute top-[88px] right-0 w-[318px] rounded-xl bg-white p-5 shadow-float-md">
            <p className="text-xs font-semibold tracking-wider text-text-muted uppercase">
              {t('login.showcase.progress')}
            </p>
            <ul className="mt-4 flex flex-col gap-4 text-sm text-ink-soft">
              {['research', 'writing'].map((step) => (
                <li key={step} className="flex items-center gap-3">
                  <span className="flex size-5 items-center justify-center rounded-full bg-status-published-bg text-success">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {t(`login.showcase.steps.${step}`)}
                </li>
              ))}
              <li className="flex items-center gap-3 text-text-subtle">
                <span className="flex size-5 items-center justify-center rounded-full border-2 border-primary">
                  <span className="size-2 rounded-full bg-primary" />
                </span>
                {t('login.showcase.steps.review')}
              </li>
            </ul>
          </div>

          <div className="absolute bottom-0 left-10 flex w-[320px] items-center gap-4 rounded-xl bg-white p-5 shadow-float-md">
            <VerdictGauge kind="misleading" className="size-12 shrink-0" />
            <div className="flex flex-col">
              <span className="text-[10px] font-semibold tracking-wider text-text-muted uppercase">
                {t('login.showcase.verdict')}
              </span>
              <span className="text-base font-bold text-ink-soft">
                {t('login.showcase.misleading')}
              </span>
              <span className="text-xs text-text-muted">
                {t('login.showcase.misleadingWhy')}
              </span>
            </div>
          </div>
        </div>
      </div>

      <ul className="flex gap-6 text-xs text-text-muted">
        {VALUES.map(({ key, dot }) => (
          <li key={key} className="flex items-center gap-2">
            <span aria-hidden="true" className={`size-3 rounded-full ${dot}`} />
            {t(`login.showcase.values.${key}`)}
          </li>
        ))}
      </ul>
    </aside>
  );
}

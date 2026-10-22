import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cx } from '../components/cx';
import {
  checkPassword,
  PASSWORD_RULES,
  passwordStrength,
} from './password-rules';

const barColour = ['', 'bg-error', 'bg-warning', 'bg-azure-400', 'bg-success'];

/** Under the new-password box: four bars, "Strength: Not set", and the four rules, each ticked when met. */
export function PasswordStrength({ password }: { password: string }) {
  const { t } = useTranslation();
  const { level, bars } = passwordStrength(password);
  const met = checkPassword(password);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2" aria-hidden="true">
        {[1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            // One background only: with two of them on a bar, the one that comes later in the stylesheet wins
            className={cx(
              'h-1 flex-1 rounded-full transition-colors',
              bar <= bars ? barColour[bars] : 'bg-slate-200',
            )}
          />
        ))}
      </div>
      <p className="text-xs text-text-muted" aria-live="polite">
        {t('password.strength')} <b>{t(`password.levels.${level}`)}</b>
      </p>
      <ul className="flex flex-col gap-2 text-xs text-text-muted">
        {PASSWORD_RULES.map((rule) => (
          <li key={rule} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={cx(
                'flex size-2.5 items-center justify-center rounded-full',
                met[rule] ? 'bg-success text-white' : 'bg-slate-200',
              )}
            >
              {met[rule] && <Check className="size-2" strokeWidth={4} />}
            </span>
            {t(`password.rules.${rule}`)}
            <span className="sr-only">
              {met[rule] ? t('password.met') : t('password.notMet')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

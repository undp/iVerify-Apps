import { useState, type InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';
import { TextField } from './text-field';

/** A password box with "Show" at its right end, which turns the dots into the text and back. */
export function PasswordField({
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <TextField
        {...rest}
        type={shown ? 'text' : 'password'}
        className={cx('pr-16', className)}
      />
      <button
        type="button"
        aria-pressed={shown}
        onClick={() => setShown((value) => !value)}
        className="absolute inset-y-0 right-3 my-auto h-6 text-xs text-text-muted hover:text-text"
      >
        {shown ? t('password.hide') : t('password.show')}
      </button>
    </span>
  );
}

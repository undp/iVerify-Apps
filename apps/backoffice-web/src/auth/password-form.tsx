import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button';
import { FormField } from '../components/form-field';
import { PasswordField } from '../components/password-field';
import { useToast } from '../components/toast-context';
import { useAuth } from './auth-context';
import { authFailure } from './errors';
import { meetsAllRules } from './password-rules';
import { PasswordStrength } from './password-strength';

/**
 * Current password, new password with its strength, confirmation, and the buttons. Used on the profile and on the
 * screen a person with a temporary password is sent to. The button waits until the new password meets the four
 * rules and matches its confirmation; the API checks the rest and its answers are shown in words.
 */
export function PasswordForm({
  submitLabel,
  currentLabel,
  onDone,
  onCancel,
  footer,
}: {
  submitLabel: string;
  /** "Current password", or "Temporary password" on the screen a temporary one is replaced on */
  currentLabel: string;
  onDone?: () => void;
  /** Shows a Cancel button that clears the form and calls this */
  onCancel?: () => void;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const { changePassword } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({});

  const mismatch = confirm !== '' && confirm !== next;
  const ready =
    current !== '' && meetsAllRules(next) && next === confirm && !busy;

  const clear = () => {
    setCurrent('');
    setNext('');
    setConfirm('');
    setErrors({});
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setErrors({});
    try {
      await changePassword(current, next);
      clear();
      toast.success(t('password.updated'));
      onDone?.();
    } catch (error) {
      const failure = authFailure(error);
      if (failure === 'wrongPassword') {
        setErrors({ current: t('password.errors.wrong') });
      } else if (failure === 'samePassword') {
        setErrors({ next: t('password.errors.same') });
      } else if (failure === 'tooMany') {
        toast.warning(t('password.errors.tooMany'));
      } else if (failure === 'network') {
        toast.error(t('login.errors.network'));
      } else {
        toast.error(t('password.errors.other'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <FormField label={currentLabel} error={errors.current}>
        {(control) => (
          <PasswordField
            {...control}
            autoComplete="current-password"
            value={current}
            onChange={(event) => {
              setCurrent(event.target.value);
              setErrors((e) => ({ ...e, current: undefined }));
            }}
          />
        )}
      </FormField>
      <div className="flex flex-col gap-3">
        <FormField label={t('password.new')} error={errors.next}>
          {(control) => (
            <PasswordField
              {...control}
              autoComplete="new-password"
              value={next}
              onChange={(event) => {
                setNext(event.target.value);
                setErrors((e) => ({ ...e, next: undefined }));
              }}
            />
          )}
        </FormField>
        <PasswordStrength password={next} />
      </div>
      <FormField
        label={t('password.confirm')}
        error={mismatch ? t('password.errors.mismatch') : undefined}
      >
        {(control) => (
          <PasswordField
            {...control}
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        )}
      </FormField>
      <div className="flex gap-3">
        {onCancel && (
          <Button
            variant="secondary"
            onClick={() => {
              clear();
              onCancel();
            }}
          >
            {t('common.cancel')}
          </Button>
        )}
        <Button type="submit" disabled={!ready} loading={busy}>
          {submitLabel}
        </Button>
      </div>
      {footer}
    </form>
  );
}

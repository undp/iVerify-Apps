import { Copy, KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';

/**
 * Shown once after a password reset: the new temporary password, for the admin to pass on. The API does not keep it
 * and cannot show it again.
 */
export function TemporaryPasswordDialog({
  result,
  onClose,
}: {
  result: { name: string; password: string } | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <Dialog
      open={!!result}
      onOpenChange={(next) => !next && onClose()}
      title={t('users.reset.title')}
      icon={<KeyRound />}
      footer={<Button onClick={onClose}>{t('users.reset.done')}</Button>}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-6 text-text">
          {t('users.reset.body', { name: result?.name })}
        </p>
        <div className="flex gap-2">
          <TextField
            readOnly
            aria-label={t('users.dialog.password')}
            className="font-mono"
            value={result?.password ?? ''}
          />
          <Button
            variant="secondary"
            className="shrink-0 gap-2"
            onClick={() => {
              void navigator.clipboard?.writeText(result?.password ?? '');
              toast.success(t('users.reset.copied'));
            }}
          >
            <Copy aria-hidden="true" className="size-4" />
            {t('users.reset.copy')}
          </Button>
        </div>
        <p className="rounded-md border border-line bg-surface px-3 py-2 text-[13px] leading-5 text-text-muted">
          {t('users.reset.hint')}
        </p>
      </div>
    </Dialog>
  );
}

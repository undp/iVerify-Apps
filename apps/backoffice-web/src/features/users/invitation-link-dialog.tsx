import { Copy, Link as LinkIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { formatDate } from '../../lib/format';

/** What came back from sending a person their link. */
export interface SentLink {
  purpose: string;
  expiresAt: string;
  emailSent: boolean;
  link?: string | null;
  user: { name: string; email: string };
}

/**
 * Shown when the email with the link could not go out (email is not set up, or the mail server refused it): the link,
 * for the admin to pass on themselves. It works once, is shown only now, and is not kept anywhere.
 */
export function InvitationLinkDialog({
  result,
  onClose,
}: {
  result: SentLink | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  return (
    <Dialog
      open={!!result}
      onOpenChange={(next) => !next && onClose()}
      title={t('users.link.title')}
      icon={<LinkIcon />}
      footer={<Button onClick={onClose}>{t('users.link.done')}</Button>}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-6 text-text">
          {t('users.link.body', {
            name: result?.user.name,
            email: result?.user.email,
            date: result
              ? formatDate(result.expiresAt, i18n.resolvedLanguage ?? 'en')
              : '',
          })}
        </p>
        <div className="flex gap-2">
          <TextField
            readOnly
            aria-label={t('users.link.label')}
            className="font-mono text-xs"
            value={result?.link ?? ''}
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button
            variant="secondary"
            className="shrink-0 gap-2"
            onClick={() => {
              void navigator.clipboard?.writeText(result?.link ?? '');
              toast.success(t('users.link.copied'));
            }}
          >
            <Copy aria-hidden="true" className="size-4" />
            {t('users.link.copy')}
          </Button>
        </div>
        <p className="rounded-md border border-line bg-surface px-3 py-2 text-[13px] leading-5 text-text-muted">
          {t('users.link.hint')}
        </p>
      </div>
    </Dialog>
  );
}

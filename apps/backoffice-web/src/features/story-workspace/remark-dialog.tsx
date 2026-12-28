import { CornerUpLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Textarea } from '../../components/text-field';

/**
 * Asks for the remark the API requires when a story is moved back or taken off the site: the person writes what and
 * why, and it is kept with the story's history and shown to whoever picks it up.
 */
export function RemarkDialog({
  open,
  title,
  description,
  confirmLabel,
  placeholder,
  icon = <CornerUpLeft />,
  busy = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  placeholder?: string;
  icon?: ReactNode;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (remark: string) => void;
}) {
  const { t } = useTranslation();
  const [remark, setRemark] = useState('');
  const [error, setError] = useState(false);

  const close = () => {
    setRemark('');
    setError(false);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !busy && close()}
      locked={busy}
      title={title}
      icon={icon}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button
            loading={busy}
            onClick={() => {
              if (!remark.trim()) {
                setError(true);
                return;
              }
              onConfirm(remark.trim());
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {description && (
          <p className="text-sm leading-6 text-text">{description}</p>
        )}
        <FormField
          label={t('story.remark.label')}
          required
          error={error ? t('story.remark.required') : undefined}
        >
          {(control) => (
            <Textarea
              {...control}
              rows={4}
              placeholder={placeholder}
              value={remark}
              onChange={(event) => {
                setRemark(event.target.value);
                setError(false);
              }}
            />
          )}
        </FormField>
      </div>
    </Dialog>
  );
}

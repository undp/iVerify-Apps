import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './button';
import { Dialog } from './dialog';

/**
 * A short question before something that cannot be undone: a red round icon, the title, a line of explanation, and
 * Cancel next to the outlined red button that does it ("Delete role", "Remove").
 */
export function ConfirmDialog({
  open,
  title,
  confirmLabel,
  children,
  icon = <Trash2 />,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  confirmLabel: string;
  children: ReactNode;
  icon?: ReactNode;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={title}
      icon={icon}
      iconTone="danger"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="dangerOutline" size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-6 text-text">{children}</p>
    </Dialog>
  );
}

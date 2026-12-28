import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../components/confirm-dialog';

/**
 * Closing a window that has been changed asks first. `request` is what Cancel, the close button, Escape and a click
 * outside call: it closes at once when nothing was changed, and otherwise opens the question that `dialog` draws.
 */
export function useUnsavedClose(
  dirty: boolean,
  onClose: () => void,
): { request: () => void; dialog: ReactNode } {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  return {
    request: () => (dirty ? setAsking(true) : onClose()),
    dialog: (
      <ConfirmDialog
        open={asking}
        title={t('common.unsaved.title')}
        confirmLabel={t('common.unsaved.close')}
        onClose={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onClose();
        }}
      >
        {t('common.unsaved.body')}
      </ConfirmDialog>
    ),
  };
}

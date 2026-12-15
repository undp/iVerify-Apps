import * as RadixDialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';

const iconTones = {
  info: 'bg-ui-avatar text-primary',
  danger: 'bg-red-100 text-danger',
  warning: 'bg-amber-100 text-amber-600',
};

const widths = {
  md: 'max-w-[512px]',
  lg: 'max-w-[672px]',
  xl: 'max-w-[800px]',
};

/**
 * A window over the screen with a title bar (a round icon, the title, anything that belongs beside it, a close
 * button), a scrolling body and a footer for the buttons. Escape and a click outside close it unless `locked`. When it
 * closes, the focus goes back to what had it when it opened (a button the keyboard was on), if that is still there.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  icon,
  iconTone = 'info',
  meta,
  description,
  size = 'md',
  locked = false,
  footer,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** A line icon drawn in a round, tinted badge before the title */
  icon?: ReactNode;
  /** The badge is light blue, or red for a removal, or amber for an archive */
  iconTone?: 'info' | 'danger' | 'warning';
  /** Chips beside the title, such as the intake ID */
  meta?: ReactNode;
  /** Read by screen readers only; the visible help belongs in the body */
  description?: string;
  size?: keyof typeof widths;
  /** Keeps it open on Escape and outside clicks, while a request is running */
  locked?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const keep = (event: Event) => locked && event.preventDefault();
  // Radix has no trigger to give the focus back to here, so it is remembered when the dialog opens
  const opener = useRef<HTMLElement | null>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <RadixDialog.Content
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
          }}
          onCloseAutoFocus={(event) => {
            const back = opener.current;
            opener.current = null;
            // A menu item that opened it is gone by now: then Radix does what it did before. When another dialog has just
            // opened (Admit from the details window) the focus is in it, and is left there
            const now = document.activeElement;
            const nowhere = !now || now === document.body;
            if (back && back !== document.body && back.isConnected && nowhere) {
              event.preventDefault();
              back.focus();
            }
          }}
          onEscapeKeyDown={keep}
          onPointerDownOutside={keep}
          onInteractOutside={keep}
          // Without a description Radix would warn; the title is the dialog's whole description then
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cx(
            // Centred between two margins of the window it is in (not by a width taken from the screen, which a phone window shown
            // on a desktop screen gets wrong)
            'fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[calc(100dvh-4rem)] -translate-y-1/2 flex-col overflow-hidden rounded-2xl bg-white shadow-dialog',
            widths[size],
          )}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-4 sm:px-6">
            {icon && (
              <span
                aria-hidden="true"
                className={cx(
                  'flex size-8 shrink-0 items-center justify-center rounded-full [&>svg]:size-4',
                  iconTones[iconTone],
                )}
              >
                {icon}
              </span>
            )}
            <RadixDialog.Title className="text-lg leading-7 text-ink-soft">
              {title}
            </RadixDialog.Title>
            {meta && (
              // Under the title on a phone, where there is no room beside it
              <div className="order-last flex w-full flex-wrap items-center gap-2 sm:order-none sm:w-auto">
                {meta}
              </div>
            )}
            <RadixDialog.Close
              aria-label={t('common.close')}
              className="ml-auto rounded-md p-1 text-slate-500 hover:bg-surface hover:text-text"
            >
              <X aria-hidden="true" className="size-5" />
            </RadixDialog.Close>
          </div>
          {description && (
            <RadixDialog.Description className="sr-only">
              {description}
            </RadixDialog.Description>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            {children}
          </div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-3 border-t border-line bg-surface px-4 py-4 sm:px-6">
              {footer}
            </div>
          )}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

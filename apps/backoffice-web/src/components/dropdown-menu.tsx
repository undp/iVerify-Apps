import * as RadixMenu from '@radix-ui/react-dropdown-menu';
import { MoreVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  /** The red entry, such as Reject or Delete */
  danger?: boolean;
  disabled?: boolean;
}

/** The three dots at the end of a table row, opening a short list of what can be done with it. */
export function RowMenu({
  items,
  name,
}: {
  items: MenuItem[];
  /** What the row is, so a screen reader hears "Actions for INT-2026-0412" */
  name: string;
}) {
  const { t } = useTranslation();
  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger
        aria-label={t('common.rowActions', { name })}
        className="rounded-md p-2.5 text-primary sm:p-1.5 hover:bg-primary-soft data-[state=open]:bg-primary-soft"
      >
        <MoreVertical aria-hidden="true" className="size-4" />
      </RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-[140px] rounded-lg border border-line bg-white p-1 shadow-menu"
        >
          {items.map((item) => (
            <RadixMenu.Item
              key={item.label}
              disabled={item.disabled}
              onSelect={item.onSelect}
              className={cx(
                'flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-surface [&>svg]:size-4',
                item.danger ? 'text-danger' : 'text-text',
              )}
            >
              {item.icon}
              {item.label}
            </RadixMenu.Item>
          ))}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}

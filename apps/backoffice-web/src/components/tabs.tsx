import * as RadixTabs from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';
import { cx } from './cx';

export interface TabItem {
  value: string;
  label: string;
  content: ReactNode;
}

/**
 * Tabs with a line under them and a blue line under the open one (Configurations: Verdicts, Categories, ...; the
 * Add verdict dialog: Details, Language support). Each tab's content is drawn only while it is open.
 */
export function Tabs({
  tabs,
  value,
  onValueChange,
  label,
  className,
}: {
  tabs: TabItem[];
  value: string;
  onValueChange: (value: string) => void;
  /** Names the set of tabs for screen readers */
  label: string;
  className?: string;
}) {
  return (
    <RadixTabs.Root
      value={value}
      onValueChange={onValueChange}
      className={className}
    >
      <RadixTabs.List
        aria-label={label}
        // More tabs than a phone is wide: the row scrolls sideways, with the open tab kept in sight. The line under the row is
        // drawn inside it (not as a border the tabs overlap), which would make the row scroll up and down as well
        className="flex gap-6 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-line)] sm:gap-8"
      >
        {tabs.map((tab) => (
          <RadixTabs.Trigger
            key={tab.value}
            value={tab.value}
            ref={
              tab.value === value
                ? (item) =>
                    item?.scrollIntoView?.({
                      inline: 'nearest',
                      block: 'nearest',
                    })
                : undefined
            }
            className="border-b-2 whitespace-nowrap border-transparent py-3 text-[15px] text-ink-soft transition-colors hover:text-text data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-primary"
          >
            {tab.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {tabs.map((tab) => (
        <RadixTabs.Content
          key={tab.value}
          value={tab.value}
          className={cx('pt-6 focus-visible:outline-none')}
        >
          {tab.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}

import * as RadixTabs from '@radix-ui/react-tabs';
import { useEffect, useRef, type ReactNode } from 'react';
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
  const list = useRef<HTMLDivElement>(null);
  // When the open tab changes, the row slides sideways just enough to show it. Only the row moves: scrolling the tab
  // itself into view would also move the page or dialog the tabs are in, and did so on every key typed under them
  useEffect(() => {
    const row = list.current;
    const open = row?.querySelector<HTMLElement>('[data-state=active]');
    if (!row || !open) return;
    const edge = row.getBoundingClientRect();
    const tab = open.getBoundingClientRect();
    if (tab.left < edge.left) row.scrollLeft += tab.left - edge.left;
    else if (tab.right > edge.right) row.scrollLeft += tab.right - edge.right;
  }, [value]);
  return (
    <RadixTabs.Root
      value={value}
      onValueChange={onValueChange}
      // A tab opens when it is clicked, or chosen with Enter or Space, not just by having the focus. With the focus alone
      // opening it, "Leave without saving?" came back after Cancel: the focus returns to the tab that was clicked and
      // opened it again
      activationMode="manual"
      className={className}
    >
      <RadixTabs.List
        ref={list}
        aria-label={label}
        // A tab chosen with the mouse takes no focus ring (the browser draws one when the person was typing a moment
        // before); one reached with the keyboard keeps it
        onPointerDown={(event) => {
          event.currentTarget.dataset.pointer = 'true';
        }}
        onKeyDown={(event) => {
          delete event.currentTarget.dataset.pointer;
        }}
        // More tabs than a phone is wide: the row scrolls sideways, with the open tab kept in sight. The line under the row is
        // drawn inside it (not as a border the tabs overlap), which would make the row scroll up and down as well
        className="group/tabs flex gap-6 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-line)] sm:gap-8"
      >
        {tabs.map((tab) => (
          <RadixTabs.Trigger
            key={tab.value}
            value={tab.value}
            className="border-b-2 whitespace-nowrap border-transparent group-data-[pointer=true]/tabs:focus-visible:outline-none py-3 text-[15px] text-ink-soft transition-colors hover:text-text data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-primary"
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

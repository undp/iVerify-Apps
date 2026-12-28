import * as RadixMenu from '@radix-ui/react-dropdown-menu';
import { PanelLeftOpen, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, NavLink, useLocation } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { cx } from '../components/cx';
import { FolderIcon } from '../features/saved-filters/folder-icon';
import { SavedFilterCount } from '../features/saved-filters/saved-filter-count';
import {
  useSavedFilters,
  type SavedFilterScope,
} from '../features/saved-filters/saved-filters-api';
import { addressOf, isApplied, type FilterValue } from '../lib/saved-filters';
import { useNavCount } from './nav-count';
import {
  MAIN_LINKS,
  SAVED_FILTER_LISTS,
  SETTINGS,
  TRASH,
  visible,
  type NavGroup,
  type NavLinkItem,
} from './navigation';

const tile =
  'group/tile relative flex size-11 shrink-0 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary [&>svg]:size-5';
const idle = 'text-ink-soft hover:bg-surface data-[state=open]:bg-surface';
const active = 'bg-primary-soft text-primary';

/** What the icon is, beside it while the pointer or the keyboard focus is on it. The icon has its name for screen readers. */
function Label({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none invisible absolute left-full z-50 ml-2 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-menu transition-opacity group-hover/tile:visible group-hover/tile:opacity-100 group-focus-visible/tile:visible group-focus-visible/tile:opacity-100"
    >
      {children}
    </span>
  );
}

/** The number of new intakes or live stories, on the corner of the icon. */
function Badge({ item }: { item: NavLinkItem }) {
  const total = useNavCount(item);
  if (!total) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-white"
    >
      {total > 99 ? '99+' : total}
    </span>
  );
}

function Icon({ icon: Glyph }: { icon?: LucideIcon }) {
  return Glyph ? <Glyph aria-hidden="true" /> : null;
}

function RailLink({ item }: { item: NavLinkItem }) {
  const { t } = useTranslation();
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      aria-label={t(item.label)}
      className={({ isActive }) => cx(tile, isActive ? active : idle)}
    >
      <Icon icon={item.icon} />
      <Badge item={item} />
      <Label>{t(item.label)}</Label>
    </NavLink>
  );
}

interface Entry {
  key: string;
  to: string;
  label: string;
  scope?: SavedFilterScope;
  colour?: string;
  filters?: FilterValue[];
  current: boolean;
}

/**
 * An icon that opens a short list beside it: the pages of Settings or Trash, or a list with its saved filters under it
 * (the list itself first). They cannot be icons of their own, and a tap opens them as well as a hover.
 */
function RailMenu({
  icon,
  label,
  item,
  entries,
  danger = false,
}: {
  icon?: LucideIcon;
  label: string;
  item?: NavLinkItem;
  entries: Entry[];
  danger?: boolean;
}) {
  const here = entries.some((entry) => entry.current);
  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger
        aria-label={label}
        className={cx(
          tile,
          danger ? 'text-red-600 hover:bg-red-50' : idle,
          here && !danger && active,
        )}
      >
        <Icon icon={icon} />
        {item && <Badge item={item} />}
        <Label>{label}</Label>
      </RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content
          side="right"
          align="start"
          sideOffset={8}
          aria-label={label}
          className="z-50 min-w-48 rounded-lg border border-line bg-white p-1 shadow-menu"
        >
          {entries.map((entry) => (
            <RadixMenu.Item key={entry.key} asChild>
              <RouterLink
                to={entry.to}
                aria-current={entry.current ? 'page' : undefined}
                className={cx(
                  'flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-surface',
                  entry.current ? 'text-primary' : 'text-text',
                )}
              >
                {entry.scope && entry.colour && (
                  <FolderIcon scope={entry.scope} colour={entry.colour} />
                )}
                <span className="truncate">{entry.label}</span>{' '}
                {entry.scope && entry.filters && (
                  <SavedFilterCount
                    scope={entry.scope}
                    filters={entry.filters}
                  />
                )}
              </RouterLink>
            </RadixMenu.Item>
          ))}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}

/** Intake or Stories: a plain icon, or one with a list of its saved filters when there are some. */
function RailList({ item }: { item: NavLinkItem }) {
  const { t } = useTranslation();
  const scope = SAVED_FILTER_LISTS[item.to];
  const location = useLocation();
  const saved = useSavedFilters(scope ?? 'INTAKE', { enabled: !!scope });
  const filters = scope ? (saved.data ?? []) : [];
  if (!filters.length) return <RailLink item={item} />;
  const params = new URLSearchParams(location.search);
  const here = location.pathname === item.to;
  const applied = here
    ? filters.find((one) => isApplied(one.filters, params))?.id
    : undefined;
  return (
    <RailMenu
      icon={item.icon}
      label={t(item.label)}
      item={item}
      entries={[
        {
          key: 'all',
          to: item.to,
          label: t(item.label),
          current: here && !applied,
        },
        ...filters.map((one) => ({
          key: one.id,
          to: addressOf(item.to, one.filters),
          label: one.name,
          scope,
          colour: one.colour,
          filters: one.filters,
          current: applied === one.id,
        })),
      ]}
    />
  );
}

function RailGroup({ group }: { group: NavGroup }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { pathname } = useLocation();
  const items = group.items.filter((item) => visible(item, can));
  if (!items.length) return null;
  return (
    <RailMenu
      icon={group.icon}
      label={t(group.label)}
      danger={group.danger}
      entries={items.map((item) => ({
        key: item.to,
        to: item.to,
        label: t(item.label),
        current: pathname === item.to,
      }))}
    />
  );
}

/**
 * The navigation folded to a ribbon of square icons: each page one icon with its name on hover or focus, the counts on
 * the corner, and the groups (Settings, Trash, a list with saved filters) opening a short list beside them.
 */
export function SidebarRail({ onExpand }: { onExpand: () => void }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  return (
    <aside className="sticky top-header flex h-[calc(100dvh-var(--spacing-header))] w-rail shrink-0 flex-col items-center justify-between gap-4 self-start border-r border-gray-200 bg-white py-6">
      <nav
        aria-label={t('nav.label')}
        // No scrolling: there are only a few icons, and a scrolling box would cut off the names beside them
        className="flex flex-col items-center gap-1 px-2"
      >
        {MAIN_LINKS.filter((item) => visible(item, can)).map((item) => (
          <RailList key={item.to} item={item} />
        ))}
        <RailGroup group={SETTINGS} />
      </nav>
      <div className="flex shrink-0 flex-col items-center gap-1 px-2">
        <nav aria-label={t('nav.trashLabel')}>
          <RailGroup group={TRASH} />
        </nav>
        <button
          type="button"
          onClick={onExpand}
          aria-label={t('nav.expand')}
          className={cx(tile, idle)}
        >
          <PanelLeftOpen aria-hidden="true" />
          <Label>{t('nav.expand')}</Label>
        </button>
      </div>
    </aside>
  );
}

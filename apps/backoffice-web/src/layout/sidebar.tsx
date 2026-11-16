import { PanelLeftClose } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, NavLink, useLocation } from 'react-router';
import chevron from '../assets/chevron-up.svg';
import { useAuth } from '../auth/auth-context';
import { FolderIcon } from '../features/saved-filters/folder-icon';
import { SavedFilterCount } from '../features/saved-filters/saved-filter-count';
import {
  useSavedFilters,
  type SavedFilterItem,
  type SavedFilterScope,
} from '../features/saved-filters/saved-filters-api';
import { addressOf, isApplied } from '../lib/saved-filters';
import {
  MAIN_LINKS,
  SAVED_FILTER_LISTS,
  SETTINGS,
  TRASH,
  visible,
  type NavGroup,
  type NavLinkItem,
} from './navigation';
import { useNavCount } from './nav-count';

const row =
  'flex items-center justify-between rounded-md px-3 text-sm transition-colors';
const idle = 'text-ink-soft hover:bg-surface';
const active = 'bg-primary-soft text-primary';

/** The number beside Intake (the new ones) or Stories (the live ones). */
function Count({ item }: { item: NavLinkItem }) {
  const total = useNavCount(item);
  if (total === undefined) return null;
  return <span className="text-xs font-semibold text-gray-500">{total}</span>;
}

function Link({
  item,
  nested = false,
  quiet = false,
}: {
  item: NavLinkItem;
  nested?: boolean;
  /** Not shown as the current page, because a saved filter under it is */
  quiet?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      // A folder under it is the page the person is on
      aria-current={quiet ? 'false' : 'page'}
      className={({ isActive }) =>
        `${row} ${nested ? 'py-1.5' : 'py-2'} ${isActive && !quiet ? active : idle}`
      }
    >
      {t(item.label)}
      <Count item={item} />
    </NavLink>
  );
}

/**
 * The saved filters of a list, as links under it with the colour they were given: one click opens the list with those
 * filters applied. The one whose filters are the ones in the address shows as the current page.
 */
function SavedFilterLinks({
  scope,
  list,
  saved,
  applied,
}: {
  scope: SavedFilterScope;
  list: string;
  saved: SavedFilterItem[];
  applied: string | undefined;
}) {
  const { t } = useTranslation();
  if (!saved.length) return null;
  return (
    <div
      role="group"
      aria-label={t('savedFilters.navLabel', {
        list: t(`savedFilters.lists.${scope}`),
      })}
      className="flex flex-col gap-1 pl-4"
    >
      {saved.map((item) => (
        <RouterLink
          key={item.id}
          to={addressOf(list, item.filters)}
          aria-current={applied === item.id ? 'page' : undefined}
          title={item.name}
          className={`${row} justify-start gap-2.5 py-1.5 ${applied === item.id ? active : idle}`}
        >
          <FolderIcon scope={scope} colour={item.colour} />
          <span className="truncate">{item.name}</span>{' '}
          <SavedFilterCount scope={scope} filters={item.filters} />
        </RouterLink>
      ))}
    </div>
  );
}

/** A main link of the navigation; Intake and Stories bring the saved filters of their list. */
function MainLink({ item }: { item: NavLinkItem }) {
  const scope = SAVED_FILTER_LISTS[item.to];
  const location = useLocation();
  const saved = useSavedFilters(scope ?? 'INTAKE', { enabled: !!scope });
  if (!scope) return <Link item={item} />;
  const items = saved.data ?? [];
  const params = new URLSearchParams(location.search);
  const applied =
    location.pathname === item.to
      ? items.find((one) => isApplied(one.filters, params))?.id
      : undefined;
  return (
    <>
      <Link item={item} quiet={!!applied} />
      <SavedFilterLinks
        scope={scope}
        list={item.to}
        saved={items}
        applied={applied}
      />
    </>
  );
}

function Group({ group }: { group: NavGroup }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { pathname } = useLocation();
  const items = group.items.filter((item) => visible(item, can));
  // Closed when the person arrives, unless they are on one of its pages, which then stays in sight
  const [open, setOpen] = useState(() =>
    items.some(
      (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
    ),
  );
  if (!items.length) return null;
  const panel = `nav-${group.id}`;
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((value) => !value)}
        className={`${row} py-2 ${group.danger ? 'text-red-600 hover:bg-red-50' : idle}`}
      >
        {t(group.label)}
        <img
          src={chevron}
          alt=""
          width={16}
          height={16}
          className={open ? '' : 'rotate-180'}
        />
      </button>
      {open && (
        <div id={panel} className="flex flex-col gap-1 pr-1 pl-4">
          {items.map((item) => (
            <Link key={item.to} item={item} nested />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The links of the navigation, the same in the sidebar and in the drawer of a phone: the main links and Settings, and
 * Trash at the bottom, in sight, with what else belongs down there (`footer`) under it.
 */
export function NavigationLinks({ footer }: { footer?: ReactNode }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  return (
    <>
      <nav
        aria-label={t('nav.label')}
        className="flex min-h-0 flex-col gap-1 overflow-y-auto"
      >
        {MAIN_LINKS.filter((item) => visible(item, can)).map((item) => (
          <MainLink key={item.to} item={item} />
        ))}
        <div className="pt-1">
          <Group group={SETTINGS} />
        </div>
      </nav>
      <div className="flex shrink-0 flex-col gap-1">
        <nav aria-label={t('nav.trashLabel')}>
          <Group group={TRASH} />
        </nav>
        {footer}
      </div>
    </>
  );
}

/** The left navigation. What the signed-in person has no permission for is left out. */
export function Sidebar({ onCollapse }: { onCollapse?: () => void }) {
  const { t } = useTranslation();
  return (
    // As tall as the window under the top bar, however long the page is: the navigation scrolls inside it and Trash stays
    // at the bottom, in sight, instead of being pushed below the fold
    <aside className="sticky top-header flex h-[calc(100dvh-var(--spacing-header))] w-sidebar shrink-0 flex-col justify-between gap-4 self-start border-r border-gray-200 bg-white px-3 py-6">
      <NavigationLinks
        footer={
          onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              className={`${row} justify-start gap-2.5 py-2 ${idle}`}
            >
              <PanelLeftClose aria-hidden="true" className="size-4" />
              {t('nav.collapse')}
            </button>
          )
        }
      />
    </aside>
  );
}

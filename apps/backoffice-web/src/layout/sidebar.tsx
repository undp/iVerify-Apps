import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink, NavLink, useLocation } from 'react-router';
import chevron from '../assets/chevron-up.svg';
import { useAuth } from '../auth/auth-context';
import { graphql } from '../gql';
import { execute } from '../graphql/execute';
import { FolderIcon } from '../features/saved-filters/folder-icon';
import {
  useSavedFilters,
  type SavedFilterItem,
  type SavedFilterScope,
} from '../features/saved-filters/saved-filters-api';
import { useStoryCounts } from '../features/stories/stories-api';
import { addressOf, isApplied } from '../lib/saved-filters';
import {
  MAIN_LINKS,
  SETTINGS,
  TRASH,
  visible,
  type NavGroup,
  type NavLinkItem,
} from './navigation';

const IntakeCountQuery = graphql(`
  query IntakeCount {
    intakes(filter: { state: NEW }, page: { limit: 1 }) {
      total
    }
  }
`);

const row =
  'flex items-center justify-between rounded-md px-3 text-sm transition-colors';
const idle = 'text-ink-soft hover:bg-surface';
const active = 'bg-primary-soft text-primary';

/** The number beside Intake (the new ones) or Stories (the live ones), kept roughly current. */
function Count({ item }: { item: NavLinkItem }) {
  const { can } = useAuth();
  const intakes = useQuery({
    queryKey: ['intake-count'],
    queryFn: () => execute(IntakeCountQuery),
    enabled: !!item.intakeCount && can('intake.view'),
    // A supervisor leaves the app open all day: keep the number roughly current
    refetchInterval: 60_000,
  });
  const stories = useStoryCounts({
    enabled: !!item.storyCount && can('story.view'),
  });
  const total = item.intakeCount
    ? intakes.data?.intakes.total
    : item.storyCount && stories.data
      ? stories.data.pending +
        stories.data.inProgress +
        stories.data.readyForReview +
        stories.data.finalApproval +
        stories.data.published +
        stories.data.unpublished
      : undefined;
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

/** The lists that have saved filters under them in the navigation. */
const SAVED_FILTER_LISTS: Record<string, SavedFilterScope> = {
  '/intake': 'INTAKE',
  '/stories': 'STORY',
};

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
          className={`${row} justify-start gap-2.5 py-1.5 ${applied === item.id ? active : idle}`}
        >
          <FolderIcon scope={scope} colour={item.colour} />
          <span className="truncate">{item.name}</span>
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
  const [open, setOpen] = useState(true);
  const items = group.items.filter((item) => visible(item, can));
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

/** The left navigation. What the signed-in person has no permission for is left out. */
export function Sidebar() {
  const { t } = useTranslation();
  const { can } = useAuth();
  return (
    // As tall as the window under the top bar, however long the page is: the navigation scrolls inside it and Trash stays
    // at the bottom, in sight, instead of being pushed below the fold
    <aside className="sticky top-header flex h-[calc(100dvh-var(--spacing-header))] w-sidebar shrink-0 flex-col justify-between gap-4 self-start border-r border-gray-200 bg-white px-3 py-6">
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
      <nav aria-label={t('nav.trashLabel')} className="shrink-0">
        <Group group={TRASH} />
      </nav>
    </aside>
  );
}

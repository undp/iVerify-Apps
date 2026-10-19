import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import chevron from '../assets/chevron-up.svg';
import { useAuth } from '../auth/auth-context';
import { graphql } from '../gql';
import { execute } from '../graphql/execute';
import { useStoryCounts } from '../features/stories/stories-api';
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
}: {
  item: NavLinkItem;
  nested?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        `${row} ${nested ? 'py-1.5' : 'py-2'} ${isActive ? active : idle}`
      }
    >
      {t(item.label)}
      <Count item={item} />
    </NavLink>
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
    <aside className="flex w-sidebar shrink-0 flex-col justify-between border-r border-gray-200 bg-white px-3 py-6">
      <nav aria-label={t('nav.label')} className="flex flex-col gap-1">
        {MAIN_LINKS.filter((item) => visible(item, can)).map((item) => (
          <Link key={item.to} item={item} />
        ))}
        <div className="pt-1">
          <Group group={SETTINGS} />
        </div>
      </nav>
      <nav aria-label={t('nav.trashLabel')}>
        <Group group={TRASH} />
      </nav>
    </aside>
  );
}

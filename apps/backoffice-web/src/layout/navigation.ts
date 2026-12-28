import {
  FileText,
  Inbox,
  LayoutDashboard,
  Settings,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import type { SavedFilterScope } from '../features/saved-filters/saved-filters-api';

/**
 * The side navigation, as the design lays it out: Dashboard, Intake, Stories, a Settings group and, at the bottom,
 * a Trash group. Each entry can ask for a permission; what the signed-in person may not use is not shown (the
 * API still checks every request itself), and a group with nothing left in it is not shown either.
 */
export interface NavLinkItem {
  to: string;
  /** The square icon it has when the navigation is folded to a ribbon */
  icon?: LucideIcon;
  /** The key of its label in the locale files */
  label: string;
  permission?: string;
  /** Shows the number of new intakes beside it */
  intakeCount?: boolean;
  /** Shows the number of stories beside it */
  storyCount?: boolean;
}

export interface NavGroup {
  id: string;
  icon: LucideIcon;
  label: string;
  items: NavLinkItem[];
  /** The Trash group is red in the design */
  danger?: boolean;
}

export const MAIN_LINKS: NavLinkItem[] = [
  { to: '/', label: 'nav.dashboard', icon: LayoutDashboard },
  {
    to: '/intake',
    icon: Inbox,
    label: 'nav.intake',
    permission: 'intake.view',
    intakeCount: true,
  },
  {
    to: '/stories',
    icon: FileText,
    label: 'nav.stories',
    permission: 'story.view',
    storyCount: true,
  },
];

/** The lists that have saved filters under them in the navigation. */
export const SAVED_FILTER_LISTS: Record<string, SavedFilterScope> = {
  '/intake': 'INTAKE',
  '/stories': 'STORY',
};

export const SETTINGS: NavGroup = {
  id: 'settings',
  icon: Settings,
  label: 'nav.settings',
  items: [
    { to: '/settings/users', label: 'nav.users', permission: 'user.manage' },
    { to: '/settings/roles', label: 'nav.roles', permission: 'role.manage' },
    {
      to: '/settings/permissions',
      label: 'nav.permissions',
      permission: 'role.manage',
    },
    {
      to: '/settings/configurations',
      label: 'nav.configurations',
      permission: 'config.manage',
    },
  ],
};

export const TRASH: NavGroup = {
  id: 'trash',
  icon: Trash2,
  label: 'nav.trash',
  danger: true,
  items: [
    {
      to: '/trash/intakes',
      label: 'nav.rejectedIntakes',
      permission: 'intake.view',
    },
    {
      to: '/trash/stories',
      label: 'nav.archivedStories',
      permission: 'story.view',
    },
  ],
};

export const visible = (
  item: NavLinkItem,
  can: (permission: string) => boolean,
): boolean => !item.permission || can(item.permission);

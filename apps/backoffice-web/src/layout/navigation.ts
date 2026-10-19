/**
 * The side navigation, as the design lays it out: Dashboard, Intake, Stories, a Settings group and, at the bottom,
 * a Trash group. Each entry can ask for a permission; what the signed-in person may not use is not shown (the
 * API still checks every request itself), and a group with nothing left in it is not shown either.
 */
export interface NavLinkItem {
  to: string;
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
  label: string;
  items: NavLinkItem[];
  /** The Trash group is red in the design */
  danger?: boolean;
}

export const MAIN_LINKS: NavLinkItem[] = [
  { to: '/', label: 'nav.dashboard' },
  {
    to: '/intake',
    label: 'nav.intake',
    permission: 'intake.view',
    intakeCount: true,
  },
  {
    to: '/stories',
    label: 'nav.stories',
    permission: 'story.view',
    storyCount: true,
  },
];

export const SETTINGS: NavGroup = {
  id: 'settings',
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

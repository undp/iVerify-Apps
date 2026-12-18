/**
 * The columns of the permission grid, and the permissions of the API each one stands for. A role has a column ticked
 * when it holds all of them; ticking it gives the role all of them, clearing it takes them all away. Permissions that
 * no column names (such as the API keys or the logs) are never changed from the grid.
 */
export const PERMISSION_COLUMNS = [
  { key: 'unowned', permissions: ['story.view_all'] },
  { key: 'users', permissions: ['user.manage', 'role.manage'] },
  {
    key: 'intake',
    permissions: ['intake.view', 'intake.manage', 'intake.view_contact'],
  },
  { key: 'factcheck', permissions: ['story.view', 'story.edit'] },
  { key: 'review', permissions: ['story.review', 'story.set_verdict'] },
  { key: 'sensitive', permissions: ['story.handle_sensitive'] },
  {
    key: 'reports',
    permissions: ['story.assign', 'story.publish', 'story.archive'],
  },
  { key: 'unpublish', permissions: ['story.unpublish'] },
] as const;

export type ColumnKey = (typeof PERMISSION_COLUMNS)[number]['key'];

/** Whether the role holds every permission of the column. */
export const holds = (
  rolePermissions: readonly string[],
  column: (typeof PERMISSION_COLUMNS)[number],
): boolean =>
  column.permissions.every((permission) =>
    rolePermissions.includes(permission),
  );

/** The role's permissions after the column is ticked or cleared; the rest are left as they are. */
export const withColumn = (
  rolePermissions: readonly string[],
  column: (typeof PERMISSION_COLUMNS)[number],
  on: boolean,
): string[] => {
  const others = rolePermissions.filter(
    (permission) =>
      !(column.permissions as readonly string[]).includes(permission),
  );
  return on ? [...others, ...column.permissions] : others;
};

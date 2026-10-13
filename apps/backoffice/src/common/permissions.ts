/**
 * Every action the API can check. The list lives in code; roles and which
 * permissions they hold are data, managed by admins in the permission grid.
 */
export const PERMISSIONS = [
  'intake.view',
  'intake.admit',
  'intake.reject',
  'story.view',
  'story.assign',
  'story.edit',
  'story.review',
  'story.set_verdict',
  'story.publish',
  'story.unpublish',
  'story.archive',
  'user.manage',
  'role.manage',
  'config.manage',
  'apikey.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const isPermission = (value: string): value is Permission =>
  (PERMISSIONS as readonly string[]).includes(value);

/** The permission that decides who can manage users; the lock-out guard keeps at least one active user holding it. */
export const MANAGE_USERS_PERMISSION: Permission = 'user.manage';

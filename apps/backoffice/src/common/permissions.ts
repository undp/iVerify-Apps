/**
 * Every action the API can check. The list lives in code; roles and which
 * permissions they hold are data, managed by admins in the permission grid.
 */
export const PERMISSIONS = [
  'intake.view',
  'intake.manage',
  'intake.view_contact',
  'story.view',
  'story.view_all',
  'story.assign',
  'story.edit',
  'story.review',
  'story.set_verdict',
  'story.handle_sensitive',
  'story.publish',
  'story.unpublish',
  'story.archive',
  'story.import',
  'user.manage',
  'role.manage',
  'config.manage',
  'apikey.manage',
  'audit.view',
  'security.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const isPermission = (value: string): value is Permission =>
  (PERMISSIONS as readonly string[]).includes(value);

/** What each permission lets a user do, in words the permission grid can show. */
export const PERMISSION_DESCRIPTIONS: Record<Permission, string> = {
  'intake.view': 'See incoming intakes',
  'intake.manage': 'Admit, reject and restore intakes',
  'intake.view_contact': 'See who sent an intake (their email)',
  'story.view': 'See stories',
  'story.view_all':
    'See stories that are not assigned to you (without it, only your own)',
  'story.assign': 'Assign a story to a user',
  'story.edit': 'Research a story and write its report',
  'story.review': 'Review a story in editorial review',
  'story.set_verdict': 'Set the verdict of a story',
  'story.handle_sensitive':
    'Work on, review and publish stories flagged as Sensitive (together with fact-check, review or publish), and set or take off that flag',
  'story.publish': 'Give final approval and publish a story',
  'story.unpublish': 'Take a published story down',
  'story.archive': 'Archive and restore stories',
  'story.import': 'Import stories from another system (Meedan Check)',
  'user.manage': 'Add, edit, deactivate and reset users',
  'role.manage': 'Add, edit and remove roles and their permissions',
  'config.manage': 'Change the system configuration',
  'apikey.manage': 'Approve and manage API keys',
  'audit.view': 'Read the audit log of changes to users, roles and stories',
  'security.view':
    'Read the security log of logins, blocks and password changes',
};

/**
 * Permissions that at least one active user must always hold, or nobody could repair a mistake.
 * The value says what the holders can do, for the error message.
 */
export const PROTECTED_PERMISSIONS: Partial<Record<Permission, string>> = {
  'user.manage': 'manage users',
  'role.manage': 'manage roles',
};

export const lockoutMessage = (permission: Permission): string =>
  `There must always be at least one active user who can ${PROTECTED_PERMISSIONS[permission]}`;

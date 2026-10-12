import { Permission, PERMISSIONS } from '../../../shared/security/permissions';

export interface DefaultRole {
  name: string;
  description: string;
  permissions: Permission[];
}

/**
 * The roles a new country starts with, matching the ToR. Admins can change or
 * remove them afterwards; they are only created when no role of that name exists.
 */
export const DEFAULT_ROLES: DefaultRole[] = [
  {
    name: 'Admin',
    description:
      'Full control, including users, roles, configuration and unpublishing',
    permissions: [...PERMISSIONS],
  },
  {
    name: 'Supervisor',
    description:
      'Admits intakes, assigns stories, gives final approval and publishes',
    permissions: [
      'intake.view',
      'intake.admit',
      'intake.reject',
      'story.view',
      'story.assign',
      'story.edit',
      'story.review',
      'story.set_verdict',
      'story.publish',
      'story.archive',
    ],
  },
  {
    name: 'Editor',
    description: 'Reviews stories and sets the verdict',
    permissions: [
      'intake.view',
      'story.view',
      'story.edit',
      'story.review',
      'story.set_verdict',
    ],
  },
  {
    name: 'Fact-Checker',
    description: 'Researches claims and writes the report',
    permissions: ['story.view', 'story.edit'],
  },
];

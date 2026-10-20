import { Permission, PERMISSIONS } from '../common/permissions';

export interface DefaultRole {
  key: string;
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
    key: 'ADMIN',
    name: 'Admin',
    description:
      'Full control, including users, roles, configuration and unpublishing',
    permissions: [...PERMISSIONS],
  },
  {
    key: 'SUPERVISOR',
    name: 'Supervisor',
    description:
      'Admits intakes, assigns stories, gives final approval and publishes',
    permissions: [
      'intake.view',
      'intake.manage',
      'intake.view_contact',
      'story.view',
      'story.view_all',
      'story.assign',
      'story.edit',
      'story.review',
      'story.set_verdict',
      'story.publish',
      'story.archive',
    ],
  },
  {
    key: 'EDITOR',
    name: 'Editor',
    description: 'Reviews stories and sets the verdict',
    permissions: [
      'intake.view',
      'story.view',
      'story.view_all',
      'story.edit',
      'story.review',
      'story.set_verdict',
    ],
  },
  {
    key: 'FACT_CHECKER',
    name: 'Fact-Checker',
    description: 'Researches claims and writes the report',
    permissions: ['story.view', 'story.edit'],
  },
];

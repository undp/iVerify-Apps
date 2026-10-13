import { MigrationInterface } from 'typeorm';
import { InitialSchema1791869055142 } from './1791869055142-InitialSchema';
import { AddMustChangePassword1791872752833 } from './1791872752833-AddMustChangePassword';
import { AddFailedAttempts1791878435632 } from './1791878435632-AddFailedAttempts';
import { AddAuditLogs1791880558254 } from './1791880558254-AddAuditLogs';

/** Every migration, oldest first. Add new ones to this list. */
export const MIGRATIONS: (new () => MigrationInterface)[] = [
  InitialSchema1791869055142,
  AddMustChangePassword1791872752833,
  AddFailedAttempts1791878435632,
  AddAuditLogs1791880558254,
];

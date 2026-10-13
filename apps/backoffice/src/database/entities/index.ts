import { AuditEvent } from './audit-event.entity';
import { FailedAttempt } from './failed-attempt.entity';
import { RefreshToken } from './refresh-token.entity';
import { Role } from './role.entity';
import { SecurityEvent } from './security-event.entity';
import { User } from './user.entity';

/** Every entity, listed explicitly because the app is bundled with webpack. Add new ones here. */
export const ENTITIES = [
  User,
  Role,
  RefreshToken,
  FailedAttempt,
  AuditEvent,
  SecurityEvent,
];

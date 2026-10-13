import { FailedAttempt } from './failed-attempt.entity';
import { RefreshToken } from './refresh-token.entity';
import { Role } from './role.entity';
import { User } from './user.entity';

/** Every entity, listed explicitly because the app is bundled with webpack. Add new ones here. */
export const ENTITIES = [User, Role, RefreshToken, FailedAttempt];

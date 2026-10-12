import { RefreshToken } from './authentication/refresh-token.entity';
import { Role } from './roles/role.entity';
import { User } from './users/user.entity';

/** Every entity the auth module owns. Registered by AuthModule and listed for the TypeORM CLI in data-source.ts. */
export const AUTH_ENTITIES = [User, Role, RefreshToken];

import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Permission } from './permissions';
import { AuthUser } from './auth-user';
import { Caller } from './caller';
import { getRequest } from './request';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const PERMISSIONS_KEY = 'auth:permissions';
export const ANY_PERMISSION_KEY = 'auth:anyPermission';
export const RATE_LIMIT_SCOPE_KEY = 'rateLimit:scope';
export const SKIP_RATE_LIMIT_KEY = 'rateLimit:skip';
export const ALLOW_PENDING_PASSWORD_CHANGE_KEY =
  'auth:allowPendingPasswordChange';

/** Lets a route or resolver be called without signing in. Everything else needs a valid access token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Lets a route be called while the user still has to change a temporary password.
 * Everything else is refused until they have.
 */
export const AllowPendingPasswordChange = () =>
  SetMetadata(ALLOW_PENDING_PASSWORD_CHANGE_KEY, true);

/** The caller must hold every listed permission. */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/** The caller must hold at least one of the listed permissions. */
export const RequireAnyPermission = (...permissions: Permission[]) =>
  SetMetadata(ANY_PERMISSION_KEY, permissions);

/** Applies the stricter login limit (requests per IP address) to this route, on top of the general one. */
export const LimitLoginRequests = () =>
  SetMetadata(RATE_LIMIT_SCOPE_KEY, 'login');

/** Leaves this route out of the per IP request limits, for example the health check that load balancers poll. */
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);

/** The address the request came from. */
export const ClientIp = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string =>
    getRequest(context).ip ?? 'unknown',
);

/** Who is making the request (the signed-in user) and their IP address, for the audit log. */
export const CurrentCaller = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Caller => {
    const request = getRequest(context);
    return { user: request.user, ip: request.ip ?? 'unknown' };
  },
);

/** The signed-in user, as resolved by the auth guard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    getRequest(context).user,
);

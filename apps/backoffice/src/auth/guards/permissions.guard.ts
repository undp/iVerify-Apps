import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Permission } from '../../common/permissions';
import { ANY_PERMISSION_KEY, PERMISSIONS_KEY } from '../../common/decorators';
import { getRequest } from '../../common/request';

/**
 * Enforces @RequirePermissions() (all of them) and @RequireAnyPermission() (at least one).
 * Permissions are read from the user's current role, so grid changes apply at once.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const all = this.reflector.getAllAndOverride<Permission[] | undefined>(
      PERMISSIONS_KEY,
      targets,
    );
    const any = this.reflector.getAllAndOverride<Permission[] | undefined>(
      ANY_PERMISSION_KEY,
      targets,
    );
    if (!all?.length && !any?.length) return true;

    const held = getRequest(context).user?.permissions;
    const allowed =
      !!held &&
      (!all?.length || all.every((permission) => held.includes(permission))) &&
      (!any?.length || any.some((permission) => held.includes(permission)));

    if (!allowed) {
      throw new ForbiddenException('You do not have permission to do this');
    }
    return true;
  }
}

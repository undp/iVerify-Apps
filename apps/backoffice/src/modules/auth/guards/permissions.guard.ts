import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Permission } from '../../../shared/security/permissions';
import { PERMISSIONS_KEY } from '../../../shared/security/decorators';
import { getRequest } from '../../../shared/security/request';

/** Enforces @RequirePermissions(). Permissions are read from the user's current role, so grid changes apply at once. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required?.length) return true;

    const user = getRequest(context).user;
    if (
      !user ||
      !required.every((permission) => user.permissions.includes(permission))
    ) {
      throw new ForbiddenException('You do not have permission to do this');
    }
    return true;
  }
}

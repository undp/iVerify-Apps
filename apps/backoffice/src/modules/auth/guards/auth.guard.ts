import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from '../authentication/auth.service';
import { IS_PUBLIC_KEY } from '../../../shared/security/decorators';
import { getRequest } from '../../../shared/security/request';

/** Runs on every route: requires a valid access token unless the route is marked @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = getRequest(context);
    const [scheme, token] = String(request.headers.authorization ?? '').split(
      ' ',
    );
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Missing access token');
    }

    request.user = await this.auth.authenticate(token);
    return true;
  }
}

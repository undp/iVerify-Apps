import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlContextType } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import { AuthService } from '../auth.service';
import {
  ALLOW_PENDING_PASSWORD_CHANGE_KEY,
  IS_PUBLIC_KEY,
} from '../../common/decorators';
import { getRequest } from '../../common/request';

export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED';
const PASSWORD_CHANGE_MESSAGE =
  'You must change your temporary password before you can continue';

/**
 * Runs on every route: requires a valid access token unless the route is marked @Public().
 * While the user still has a temporary password, only routes marked @AllowPendingPasswordChange()
 * are open to them.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    const request = getRequest(context);
    const [scheme, token] = String(request.headers.authorization ?? '').split(
      ' ',
    );
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Missing access token');
    }

    const user = await this.auth.authenticate(token);
    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(
        ALLOW_PENDING_PASSWORD_CHANGE_KEY,
        targets,
      )
    ) {
      throw this.passwordChangeRequired(context);
    }

    request.user = user;
    return true;
  }

  private passwordChangeRequired(context: ExecutionContext): Error {
    // A GraphQL client looks for this code to send the user to the change-password screen
    return context.getType<GqlContextType>() === 'graphql'
      ? new GraphQLError(PASSWORD_CHANGE_MESSAGE, {
          extensions: { code: PASSWORD_CHANGE_REQUIRED },
        })
      : new ForbiddenException(PASSWORD_CHANGE_MESSAGE);
  }
}

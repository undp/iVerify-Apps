import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { GqlContextType } from '@nestjs/graphql';
import {
  RATE_LIMIT_SCOPE_KEY,
  SKIP_RATE_LIMIT_KEY,
} from '../common/decorators';
import { getRequest } from '../common/request';
import { AppConfig } from '../config/configuration';
import { RequestRateLimiter } from './request-rate-limiter';
import { TooManyRequestsError } from './too-many-requests.error';

/**
 * Limits requests per IP address: every request counts towards the general limit, and routes marked
 * @LimitLoginRequests() also count towards the stricter login limit. Runs before the sign-in check, so
 * a flood of requests without a token is limited too. A GraphQL request is counted once for each
 * field it asks for, so putting many logins into one request does not get around the limit.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: RequestRateLimiter,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, targets)
    ) {
      return true;
    }

    const ip = getRequest(context).ip ?? 'unknown';
    const { apiIp, loginIp } = this.config.get('rateLimit', { infer: true });

    let wait = this.limiter.consume('api', ip, apiIp);
    if (
      !wait &&
      this.reflector.getAllAndOverride<string>(
        RATE_LIMIT_SCOPE_KEY,
        targets,
      ) === 'login'
    ) {
      wait = this.limiter.consume('login', ip, loginIp);
    }

    if (wait) throw this.tooManyRequests(context, wait);
    return true;
  }

  private tooManyRequests(context: ExecutionContext, wait: number): Error {
    return context.getType<GqlContextType>() === 'graphql'
      ? new TooManyRequestsError(wait)
      : new HttpException(
          { message: 'Too many requests', retryAfterSeconds: wait },
          HttpStatus.TOO_MANY_REQUESTS,
        );
  }
}

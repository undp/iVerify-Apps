import { Provider } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { FailedAttemptsService } from './failed-attempts.service';
import { LoginAttemptsService } from './login-attempts.service';
import { RateLimitGuard } from './rate-limit.guard';
import { RequestRateLimiter } from './request-rate-limiter';

/** Request and failed login limits. Register these before the auth providers: the limit guard must run first. */
export const rateLimitProviders: Provider[] = [
  FailedAttemptsService,
  LoginAttemptsService,
  RequestRateLimiter,
  { provide: APP_GUARD, useClass: RateLimitGuard },
];

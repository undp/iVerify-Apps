import { ExecutionContext, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { LimitLoginRequests, SkipRateLimit } from '../common/decorators';
import { RateLimitGuard } from './rate-limit.guard';
import { RequestRateLimiter } from './request-rate-limiter';
import { TooManyRequestsError } from './too-many-requests.error';

class Sample {
  ordinary() {
    return 'ordinary';
  }

  @LimitLoginRequests()
  login() {
    return 'login';
  }

  @SkipRateLimit()
  health() {
    return 'health';
  }
}

const rateLimit = {
  loginIp: { maxRequests: 2, windowSeconds: 60 },
  apiIp: { maxRequests: 4, windowSeconds: 60 },
};

const contextFor = (
  handler: () => string,
  request: object,
  type: 'http' | 'graphql' = 'http',
): ExecutionContext =>
  ({
    getType: () => type,
    getHandler: () => handler,
    getClass: () => Sample,
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext;

describe('RateLimitGuard', () => {
  const buildGuard = () =>
    new RateLimitGuard(
      new Reflector(),
      new RequestRateLimiter(),
      new ConfigService({ rateLimit }) as never,
    );
  const from = (ip: string) => ({ ip, headers: {} });

  afterEach(() => jest.restoreAllMocks());

  it('allows requests up to the general limit and then blocks', () => {
    const guard = buildGuard();
    const context = contextFor(Sample.prototype.ordinary, from('203.0.113.7'));

    for (let i = 0; i < 4; i++) expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrow(HttpException);
  });

  it('answers a blocked REST request with status 429 and the time to wait', () => {
    const guard = buildGuard();
    const context = contextFor(Sample.prototype.ordinary, from('203.0.113.7'));
    for (let i = 0; i < 4; i++) guard.canActivate(context);

    const error = (() => {
      try {
        guard.canActivate(context);
      } catch (e) {
        return e as HttpException;
      }
    })();

    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toMatchObject({
      retryAfterSeconds: expect.any(Number),
    });
  });

  it('answers a blocked GraphQL request with the TOO_MANY_REQUESTS code and the time to wait', () => {
    const guard = buildGuard();
    const request = from('203.0.113.7');
    jest.spyOn(GqlExecutionContext, 'create').mockReturnValue({
      getContext: () => ({ req: request }),
    } as never);
    const context = contextFor(Sample.prototype.ordinary, request, 'graphql');
    for (let i = 0; i < 4; i++) guard.canActivate(context);

    const error = (() => {
      try {
        guard.canActivate(context);
      } catch (e) {
        return e as TooManyRequestsError;
      }
    })();

    expect(error).toBeInstanceOf(TooManyRequestsError);
    expect(error.extensions.code).toBe('TOO_MANY_REQUESTS');
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('applies the stricter login limit to routes marked for it', () => {
    const guard = buildGuard();
    const context = contextFor(Sample.prototype.login, from('203.0.113.7'));

    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrow(HttpException);
  });

  it('does not apply the login limit to ordinary routes', () => {
    const guard = buildGuard();
    const context = contextFor(Sample.prototype.ordinary, from('203.0.113.7'));

    for (let i = 0; i < 3; i++) expect(guard.canActivate(context)).toBe(true);
  });

  it('counts login requests towards the general limit too', () => {
    const guard = buildGuard();
    const address = from('203.0.113.7');
    guard.canActivate(contextFor(Sample.prototype.login, address));
    guard.canActivate(contextFor(Sample.prototype.login, address));

    // 2 of the 4 general requests are used; 2 ordinary ones are left
    expect(
      guard.canActivate(contextFor(Sample.prototype.ordinary, address)),
    ).toBe(true);
    expect(
      guard.canActivate(contextFor(Sample.prototype.ordinary, address)),
    ).toBe(true);
    expect(() =>
      guard.canActivate(contextFor(Sample.prototype.ordinary, address)),
    ).toThrow(HttpException);
  });

  it('counts each address on its own', () => {
    const guard = buildGuard();
    const busy = contextFor(Sample.prototype.login, from('203.0.113.7'));
    guard.canActivate(busy);
    guard.canActivate(busy);

    expect(() => guard.canActivate(busy)).toThrow(HttpException);
    expect(
      guard.canActivate(
        contextFor(Sample.prototype.login, from('198.51.100.9')),
      ),
    ).toBe(true);
  });

  it('leaves routes marked to skip the limits alone, however often they are called', () => {
    const guard = buildGuard();
    const context = contextFor(Sample.prototype.health, from('203.0.113.7'));

    for (let i = 0; i < 50; i++) expect(guard.canActivate(context)).toBe(true);
  });

  it('puts requests with no known address together instead of skipping the limit', () => {
    const guard = buildGuard();
    const context = contextFor(Sample.prototype.ordinary, { headers: {} });

    for (let i = 0; i < 4; i++) guard.canActivate(context);
    expect(() => guard.canActivate(context)).toThrow(HttpException);
  });
});

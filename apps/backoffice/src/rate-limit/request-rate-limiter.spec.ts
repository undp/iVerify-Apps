import { RequestRateLimiter } from './request-rate-limiter';

describe('RequestRateLimiter', () => {
  const limit = { maxRequests: 3, windowSeconds: 60 };
  let limiter: RequestRateLimiter;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-13T10:00:00Z'));
    limiter = new RequestRateLimiter();
  });

  afterEach(() => jest.useRealTimers());

  it('allows requests up to the limit', () => {
    expect(limiter.consume('api', '203.0.113.7', limit)).toBe(0);
    expect(limiter.consume('api', '203.0.113.7', limit)).toBe(0);
    expect(limiter.consume('api', '203.0.113.7', limit)).toBe(0);
  });

  it('blocks the request after the limit and says how long until the window ends', () => {
    for (let i = 0; i < 3; i++) limiter.consume('api', '203.0.113.7', limit);
    jest.advanceTimersByTime(20_000);

    expect(limiter.consume('api', '203.0.113.7', limit)).toBe(40);
  });

  it('allows requests again once the window has passed', () => {
    for (let i = 0; i < 4; i++) limiter.consume('api', '203.0.113.7', limit);
    jest.advanceTimersByTime(60_000);

    expect(limiter.consume('api', '203.0.113.7', limit)).toBe(0);
  });

  it('counts each address on its own', () => {
    for (let i = 0; i < 4; i++) limiter.consume('api', '203.0.113.7', limit);

    expect(limiter.consume('api', '203.0.113.7', limit)).toBeGreaterThan(0);
    expect(limiter.consume('api', '198.51.100.9', limit)).toBe(0);
  });

  it('counts each scope on its own', () => {
    for (let i = 0; i < 4; i++) limiter.consume('login', '203.0.113.7', limit);

    expect(limiter.consume('login', '203.0.113.7', limit)).toBeGreaterThan(0);
    expect(limiter.consume('api', '203.0.113.7', limit)).toBe(0);
  });

  it('keeps counting during the window, so a client that keeps trying stays blocked', () => {
    for (let i = 0; i < 10; i++) limiter.consume('api', '203.0.113.7', limit);
    jest.advanceTimersByTime(59_000);

    expect(limiter.consume('api', '203.0.113.7', limit)).toBe(1);
  });

  it('forgets windows that ended, so the memory does not grow without end', () => {
    for (let i = 0; i < 500; i++) limiter.consume('api', `10.0.0.${i}`, limit);
    jest.advanceTimersByTime(120_000);

    limiter.consume('api', '203.0.113.7', limit);

    expect(
      (limiter as unknown as { windows: Map<string, unknown> }).windows.size,
    ).toBe(1);
  });
});

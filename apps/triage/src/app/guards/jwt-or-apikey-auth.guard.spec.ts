import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { environment } from '../../environments/environment';
import { JwtOrApiKeyAuthGuard } from './jwt-or-apikey-auth.guard';

describe('JwtOrApiKeyAuthGuard', () => {
  const originalApiKey = environment.apiKey;
  let jwtService: { verify: jest.Mock };
  let guard: JwtOrApiKeyAuthGuard;

  const contextWith = (headers: Record<string, string>) => {
    const request: { headers: Record<string, string>; user?: unknown } = {
      headers,
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { context, request };
  };

  beforeEach(() => {
    jwtService = { verify: jest.fn() };
    guard = new JwtOrApiKeyAuthGuard(jwtService as unknown as JwtService);
  });

  afterEach(() => {
    environment.apiKey = originalApiKey;
  });

  it('accepts a matching API key', () => {
    environment.apiKey = 'secret-key-123';
    const { context } = contextWith({ 'x-api-key': 'secret-key-123' });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects a wrong API key with 401', () => {
    environment.apiKey = 'secret-key-123';
    const { context } = contextWith({ 'x-api-key': 'wrong-key' });
    expect(() => guard.canActivate(context)).toThrow(
      new HttpException('Invalid API key', HttpStatus.UNAUTHORIZED),
    );
  });

  it('fails closed with 500 when API_KEY is not configured', () => {
    environment.apiKey = undefined;
    const { context } = contextWith({ 'x-api-key': 'any-key' });
    expect(() => guard.canActivate(context)).toThrow(
      new HttpException(
        'API key validation is not configured',
        HttpStatus.INTERNAL_SERVER_ERROR,
      ),
    );
  });

  it('accepts a valid Bearer JWT and attaches user', () => {
    jwtService.verify.mockReturnValue({ sub: 'wp-form' });
    const { context, request } = contextWith({
      authorization: 'Bearer good-token',
    });
    expect(guard.canActivate(context)).toBe(true);
    expect(request.user).toEqual({ sub: 'wp-form' });
  });

  it('rejects missing credentials or invalid JWT with 401', () => {
    expect(() => guard.canActivate(contextWith({}).context)).toThrow(
      HttpException,
    );
    jwtService.verify.mockImplementation(() => {
      throw new Error('bad');
    });
    expect(() =>
      guard.canActivate(contextWith({ authorization: 'Bearer bad' }).context),
    ).toThrow(new HttpException('Invalid JWT token', HttpStatus.UNAUTHORIZED));
  });
});

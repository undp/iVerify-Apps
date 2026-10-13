import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from './token.service';

const jwtConfig = {
  accessSecret: 'a'.repeat(32),
  refreshSecret: 'b'.repeat(32),
  accessTtl: '15m',
  refreshTtl: '7d',
};

const buildService = (overrides: Partial<typeof jwtConfig> = {}) =>
  new TokenService(
    new JwtService(),
    new ConfigService({ jwt: { ...jwtConfig, ...overrides } }) as never,
  );

describe('TokenService', () => {
  const tokens = buildService();

  it('issues an access token that verifies back to the user', async () => {
    const token = await tokens.signAccessToken('user-1');
    expect(await tokens.verifyAccessToken(token)).toMatchObject({
      sub: 'user-1',
      typ: 'access',
    });
  });

  it('issues a refresh token carrying its id and expiry', async () => {
    const { token, expiresAt } = await tokens.signRefreshToken(
      'user-1',
      'token-id',
    );

    expect(await tokens.verifyRefreshToken(token)).toMatchObject({
      sub: 'user-1',
      typ: 'refresh',
      jti: 'token-id',
    });
    const days = (expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
  });

  it('does not accept a refresh token as an access token, or the other way round', async () => {
    const access = await tokens.signAccessToken('user-1');
    const { token: refresh } = await tokens.signRefreshToken(
      'user-1',
      'token-id',
    );

    await expect(tokens.verifyAccessToken(refresh)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(tokens.verifyRefreshToken(access)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a token signed with another secret', async () => {
    const forged = await buildService({
      accessSecret: 'c'.repeat(32),
    }).signAccessToken('user-1');
    await expect(tokens.verifyAccessToken(forged)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an expired token', async () => {
    const expired = await buildService({ accessTtl: '-10s' }).signAccessToken(
      'user-1',
    );
    await expect(tokens.verifyAccessToken(expired)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects text that is not a token', async () => {
    await expect(
      tokens.verifyAccessToken('not-a-token'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

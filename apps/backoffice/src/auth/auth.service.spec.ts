import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CredentialsVerifier } from './credentials-verifier';
import { TokenService } from './token.service';
import { User } from '../database/entities/user.entity';

const buildUser = (overrides: Partial<User> = {}): User =>
  ({
    id: 'user-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'role-1',
    role: { id: 'role-1', name: 'Admin', permissions: ['user.manage'] },
    isActive: true,
    ...overrides,
  }) as User;

describe('AuthService', () => {
  const user = buildUser();
  let credentials: jest.Mocked<CredentialsVerifier>;
  let users: { findById: jest.Mock; markLoggedIn: jest.Mock };
  let tokens: jest.Mocked<
    Pick<
      TokenService,
      | 'signAccessToken'
      | 'signRefreshToken'
      | 'verifyRefreshToken'
      | 'verifyAccessToken'
    >
  >;
  let refreshTokens: { update: jest.Mock; insert: jest.Mock };
  let service: AuthService;

  beforeEach(() => {
    credentials = { verify: jest.fn() };
    users = {
      findById: jest.fn().mockResolvedValue(user),
      markLoggedIn: jest.fn(),
    };
    tokens = {
      signAccessToken: jest.fn().mockResolvedValue('access-token'),
      signRefreshToken: jest.fn().mockResolvedValue({
        token: 'refresh-token',
        expiresAt: new Date('2030-01-01'),
      }),
      verifyRefreshToken: jest
        .fn()
        .mockResolvedValue({ sub: 'user-1', typ: 'refresh', jti: 'old-id' }),
      verifyAccessToken: jest
        .fn()
        .mockResolvedValue({ sub: 'user-1', typ: 'access' }),
    };
    refreshTokens = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      insert: jest.fn(),
    };
    service = new AuthService(
      credentials,
      users as never,
      tokens as never,
      refreshTokens as never,
    );
  });

  describe('login', () => {
    it('returns tokens and the user with their permissions', async () => {
      credentials.verify.mockResolvedValue(user);

      const result = await service.login('admin@example.org', 'password');

      expect(result).toMatchObject({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        user: { id: 'user-1', roleName: 'Admin', permissions: ['user.manage'] },
      });
      expect(users.markLoggedIn).toHaveBeenCalledWith('user-1');
      expect(refreshTokens.insert).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-1' }),
      );
    });

    it('rejects credentials the verifier does not accept, without issuing anything', async () => {
      credentials.verify.mockResolvedValue(null);

      await expect(
        service.login('admin@example.org', 'wrong'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(tokens.signAccessToken).not.toHaveBeenCalled();
      expect(refreshTokens.insert).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('swaps a valid refresh token for a new pair and revokes the old one', async () => {
      const result = await service.refresh('old-refresh-token');

      expect(result.refreshToken).toBe('refresh-token');
      expect(refreshTokens.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'old-id', userId: 'user-1' }),
        expect.objectContaining({ revokedAt: expect.any(Date) }),
      );
      expect(refreshTokens.insert).toHaveBeenCalledTimes(1);
    });

    it('treats a token that was already used as theft and revokes every session of that user', async () => {
      refreshTokens.update
        .mockResolvedValueOnce({ affected: 0 })
        .mockResolvedValueOnce({ affected: 3 });

      await expect(service.refresh('old-refresh-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );

      expect(refreshTokens.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ userId: 'user-1' }),
        expect.objectContaining({ revokedAt: expect.any(Date) }),
      );
      expect(refreshTokens.insert).not.toHaveBeenCalled();
    });

    it('refuses to refresh for a user who has been deactivated', async () => {
      users.findById.mockResolvedValue(buildUser({ isActive: false }));

      await expect(service.refresh('old-refresh-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(refreshTokens.insert).not.toHaveBeenCalled();
    });
  });

  describe('authenticate', () => {
    it('returns the current role and permissions of the user in the token', async () => {
      users.findById.mockResolvedValue(
        buildUser({
          role: {
            id: 'role-1',
            name: 'Editor',
            permissions: ['story.edit'],
          } as never,
        }),
      );

      expect(await service.authenticate('access-token')).toMatchObject({
        roleName: 'Editor',
        permissions: ['story.edit'],
      });
    });

    it('rejects a token for a user who no longer exists or is inactive', async () => {
      users.findById
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(buildUser({ isActive: false }));

      await expect(service.authenticate('access-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.authenticate('access-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  it('logout revokes only the given refresh token', async () => {
    expect(await service.logout('old-refresh-token')).toBe(true);
    expect(refreshTokens.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'old-id', userId: 'user-1' }),
      expect.objectContaining({ revokedAt: expect.any(Date) }),
    );
  });
});

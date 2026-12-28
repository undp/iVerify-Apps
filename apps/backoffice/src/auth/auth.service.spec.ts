import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { TooManyRequestsError } from '../rate-limit/too-many-requests.error';
import { AuthService } from './auth.service';
import { CredentialsVerifier } from './credentials-verifier';
import { TokenService } from './token.service';
import { User } from '@iverify/backoffice-db';

const buildUser = (overrides: Partial<User> = {}): User =>
  ({
    id: 'user-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'role-1',
    role: { id: 'role-1', name: 'Admin', permissions: ['user.manage'] },
    isActive: true,
    mustChangePassword: false,
    passwordHash: 'stored-hash',
    ...overrides,
  }) as User;

describe('AuthService', () => {
  const user = buildUser();
  let credentials: jest.Mocked<CredentialsVerifier>;
  let users: {
    findById: jest.Mock;
    markLoggedIn: jest.Mock;
    setPassword: jest.Mock;
    findByEmail: jest.Mock;
    getById: jest.Mock;
  };
  let passwords: { verify: jest.Mock; hash: jest.Mock };
  let tokens: jest.Mocked<
    Pick<
      TokenService,
      | 'signAccessToken'
      | 'signRefreshToken'
      | 'verifyRefreshToken'
      | 'verifyAccessToken'
    >
  >;
  let refreshTokens: {
    store: jest.Mock;
    revoke: jest.Mock;
    revokeAllForUser: jest.Mock;
  };
  let loginAttempts: {
    consumeLogin: jest.Mock;
    clearLogin: jest.Mock;
    consumePasswordChange: jest.Mock;
    clearPasswordChange: jest.Mock;
    clearForUser: jest.Mock;
  };
  let securityLog: { record: jest.Mock };
  let invitations: { consume: jest.Mock };
  let changePassword: (
    userId: string,
    current: string,
    next: string,
  ) => ReturnType<AuthService['changePassword']>;
  let service: AuthService;

  beforeEach(() => {
    credentials = { verify: jest.fn() };
    users = {
      findById: jest.fn().mockResolvedValue(user),
      markLoggedIn: jest.fn(),
      setPassword: jest.fn(),
      findByEmail: jest.fn().mockResolvedValue(null),
      getById: jest.fn().mockResolvedValue(user),
    };
    passwords = {
      verify: jest.fn().mockResolvedValue(true),
      hash: jest.fn().mockResolvedValue('new-hash'),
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
      store: jest.fn(),
      revoke: jest.fn().mockResolvedValue(true),
      revokeAllForUser: jest.fn(),
    };
    loginAttempts = {
      consumeLogin: jest.fn(),
      clearLogin: jest.fn(),
      consumePasswordChange: jest.fn(),
      clearPasswordChange: jest.fn(),
      clearForUser: jest.fn(),
    };
    securityLog = { record: jest.fn() };
    invitations = { consume: jest.fn().mockResolvedValue(user) };
    service = new AuthService(
      credentials,
      users as never,
      passwords as never,
      tokens as never,
      refreshTokens as never,
      loginAttempts as never,
      securityLog as never,
      invitations as never,
    );
    changePassword = (userId, current, next) =>
      service.changePassword(userId, current, next, '203.0.113.7');
  });

  describe('login', () => {
    it('returns tokens and the user with their permissions', async () => {
      credentials.verify.mockResolvedValue(user);

      const result = await service.login(
        'admin@example.org',
        'password',
        '203.0.113.7',
      );

      expect(result).toMatchObject({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        user: { id: 'user-1', roleName: 'Admin', permissions: ['user.manage'] },
      });
      expect(users.markLoggedIn).toHaveBeenCalledWith('user-1');
      expect(refreshTokens.store).toHaveBeenCalledWith(
        expect.any(String),
        'user-1',
        expect.any(Date),
      );
    });

    it('tells the client when the user still has a temporary password', async () => {
      credentials.verify.mockResolvedValue(
        buildUser({ mustChangePassword: true }),
      );

      const result = await service.login(
        'admin@example.org',
        'password',
        '203.0.113.7',
      );

      expect(result.user.mustChangePassword).toBe(true);
    });

    describe('rate limiting', () => {
      it('counts the attempt for this email and address before the password is checked', async () => {
        credentials.verify.mockResolvedValue(user);

        await service.login('Admin@Example.org', 'password', '203.0.113.7');

        expect(loginAttempts.consumeLogin).toHaveBeenCalledWith(
          'Admin@Example.org',
          '203.0.113.7',
        );
        expect(
          loginAttempts.consumeLogin.mock.invocationCallOrder[0],
        ).toBeLessThan(credentials.verify.mock.invocationCallOrder[0]);
      });

      it('never looks at the password when the attempt is blocked', async () => {
        loginAttempts.consumeLogin.mockRejectedValue(
          new TooManyRequestsError(600),
        );

        await expect(
          service.login('admin@example.org', 'password', '203.0.113.7'),
        ).rejects.toBeInstanceOf(TooManyRequestsError);
        expect(credentials.verify).not.toHaveBeenCalled();
        expect(refreshTokens.store).not.toHaveBeenCalled();
      });

      it('clears the counters after a successful login', async () => {
        credentials.verify.mockResolvedValue(user);

        await service.login('admin@example.org', 'password', '203.0.113.7');

        expect(loginAttempts.clearLogin).toHaveBeenCalledWith(
          'admin@example.org',
          '203.0.113.7',
        );
      });

      it('keeps the counters after a failed login', async () => {
        credentials.verify.mockResolvedValue(null);

        await expect(
          service.login('admin@example.org', 'wrong', '203.0.113.7'),
        ).rejects.toBeInstanceOf(UnauthorizedException);
        expect(loginAttempts.clearLogin).not.toHaveBeenCalled();
      });
    });

    it('rejects credentials the verifier does not accept, without issuing anything', async () => {
      credentials.verify.mockResolvedValue(null);

      await expect(
        service.login('admin@example.org', 'wrong', '203.0.113.7'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(tokens.signAccessToken).not.toHaveBeenCalled();
      expect(refreshTokens.store).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('swaps a valid refresh token for a new pair and revokes the old one', async () => {
      const result = await service.refresh('old-refresh-token', '203.0.113.7');

      expect(result.refreshToken).toBe('refresh-token');
      expect(refreshTokens.revoke).toHaveBeenCalledWith('old-id', 'user-1');
      expect(refreshTokens.store).toHaveBeenCalledTimes(1);
    });

    it('treats a token that was already used as theft and revokes every session of that user', async () => {
      refreshTokens.revoke.mockResolvedValue(false);

      await expect(
        service.refresh('old-refresh-token', '203.0.113.7'),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
      expect(refreshTokens.store).not.toHaveBeenCalled();
    });

    it('refuses to refresh for a user who has been deactivated', async () => {
      users.findById.mockResolvedValue(buildUser({ isActive: false }));

      await expect(
        service.refresh('old-refresh-token', '203.0.113.7'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(refreshTokens.store).not.toHaveBeenCalled();
    });
  });

  describe('changePassword rate limiting', () => {
    it('counts the attempt for the user before the current password is checked', async () => {
      await changePassword('user-1', 'old-password', 'a-brand-new-password');

      expect(loginAttempts.consumePasswordChange).toHaveBeenCalledWith(
        'user-1',
      );
      expect(
        loginAttempts.consumePasswordChange.mock.invocationCallOrder[0],
      ).toBeLessThan(passwords.verify.mock.invocationCallOrder[0]);
    });

    it('stops without checking anything when the user is blocked', async () => {
      loginAttempts.consumePasswordChange.mockRejectedValue(
        new TooManyRequestsError(300),
      );

      await expect(
        changePassword('user-1', 'old-password', 'a-brand-new-password'),
      ).rejects.toBeInstanceOf(TooManyRequestsError);
      expect(passwords.verify).not.toHaveBeenCalled();
      expect(users.setPassword).not.toHaveBeenCalled();
    });

    it('clears the counter once the password has been changed, and not when the current password was wrong', async () => {
      await changePassword('user-1', 'old-password', 'a-brand-new-password');
      expect(loginAttempts.clearPasswordChange).toHaveBeenCalledWith('user-1');

      loginAttempts.clearPasswordChange.mockClear();
      passwords.verify.mockResolvedValue(false);
      await expect(
        changePassword('user-1', 'wrong', 'a-brand-new-password'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(loginAttempts.clearPasswordChange).not.toHaveBeenCalled();
    });
  });

  describe('acceptInvitation', () => {
    const accept = () =>
      service.acceptInvitation('the-secret', 'My own passw0rd!', '203.0.113.7');

    it('uses the link up first, then sets the password the person chose and signs them in', async () => {
      const result = await accept();

      expect(invitations.consume).toHaveBeenCalledWith('the-secret');
      expect(invitations.consume.mock.invocationCallOrder[0]).toBeLessThan(
        users.setPassword.mock.invocationCallOrder[0],
      );
      expect(passwords.hash).toHaveBeenCalledWith('My own passw0rd!');
      expect(users.setPassword).toHaveBeenCalledWith('user-1', 'new-hash', {
        mustChangePassword: false,
      });
      expect(result).toMatchObject({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      });
    });

    it('ends every other session of the person and lifts any block on them', async () => {
      await accept();
      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
      expect(loginAttempts.clearForUser).toHaveBeenCalledWith(
        user.email,
        'user-1',
      );
      expect(users.markLoggedIn).toHaveBeenCalledWith('user-1');
    });

    it('records that the password was set and that they signed in by the link, never the secret', async () => {
      await accept();
      const events = securityLog.record.mock.calls.map(([event]) => event);
      expect(events).toEqual([
        expect.objectContaining({ type: 'password.changed', userId: 'user-1' }),
        expect.objectContaining({
          type: 'login.succeeded',
          userId: 'user-1',
          details: { via: 'invitation' },
        }),
      ]);
      expect(JSON.stringify(events)).not.toContain('the-secret');
    });

    it('sets nothing when the link is no good', async () => {
      invitations.consume.mockRejectedValue(new BadRequestException('expired'));
      await expect(accept()).rejects.toBeInstanceOf(BadRequestException);
      expect(users.setPassword).not.toHaveBeenCalled();
      expect(tokens.signAccessToken).not.toHaveBeenCalled();
    });
  });

  describe('changePassword', () => {
    it('stores the new password hash, clears the temporary flag and signs the user in again', async () => {
      users.findById
        .mockResolvedValueOnce(buildUser({ mustChangePassword: true }))
        .mockResolvedValueOnce(buildUser({ mustChangePassword: false }));

      const result = await changePassword(
        'user-1',
        'temporary-password',
        'a-brand-new-password',
      );

      expect(passwords.verify).toHaveBeenCalledWith(
        'temporary-password',
        'stored-hash',
      );
      expect(passwords.hash).toHaveBeenCalledWith('a-brand-new-password');
      expect(users.setPassword).toHaveBeenCalledWith('user-1', 'new-hash', {
        mustChangePassword: false,
      });
      expect(result.user.mustChangePassword).toBe(false);
      expect(result.refreshToken).toBe('refresh-token');
    });

    it('ends every other session of the user', async () => {
      await changePassword('user-1', 'old-password', 'a-brand-new-password');

      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
      // the sessions are ended before the new refresh token is stored
      expect(
        refreshTokens.revokeAllForUser.mock.invocationCallOrder[0],
      ).toBeLessThan(refreshTokens.store.mock.invocationCallOrder[0]);
    });

    it('refuses when the current password is wrong, and changes nothing', async () => {
      passwords.verify.mockResolvedValue(false);

      await expect(
        changePassword('user-1', 'wrong', 'a-brand-new-password'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(users.setPassword).not.toHaveBeenCalled();
      expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
    });

    it('refuses to keep the same password', async () => {
      await expect(
        changePassword('user-1', 'same-password-1', 'same-password-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(users.setPassword).not.toHaveBeenCalled();
    });
  });

  describe('security log', () => {
    const ip = '203.0.113.7';
    const blocked = (started: boolean, scope = 'ip-email') =>
      new TooManyRequestsError(900, { started, scope });

    it('records a successful login', async () => {
      credentials.verify.mockResolvedValue(user);

      await service.login('admin@example.org', 'password', ip);

      expect(securityLog.record).toHaveBeenCalledWith({
        type: 'login.succeeded',
        userId: 'user-1',
        ip,
        details: null,
      });
    });

    it('notes when the login was made with a temporary password', async () => {
      credentials.verify.mockResolvedValue(
        buildUser({ mustChangePassword: true }),
      );

      await service.login('admin@example.org', 'password', ip);

      expect(securityLog.record).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'login.succeeded',
          details: { mustChangePassword: true },
        }),
      );
    });

    it('records a failed login for an account that exists, with the account', async () => {
      credentials.verify.mockResolvedValue(null);
      users.findByEmail.mockResolvedValue(user);

      await expect(
        service.login('admin@example.org', 'wrong', ip),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(securityLog.record).toHaveBeenCalledWith({
        type: 'login.failed',
        userId: 'user-1',
        ip,
        details: { accountKnown: true },
      });
    });

    it('records a failed login for an unknown email without storing what was typed', async () => {
      credentials.verify.mockResolvedValue(null);

      await expect(
        service.login('typed-by-mistake@example.org', 'wrong', ip),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      const event = securityLog.record.mock.calls[0][0];
      expect(event).toEqual({
        type: 'login.failed',
        userId: null,
        ip,
        details: { accountKnown: false },
      });
      expect(JSON.stringify(event)).not.toContain('typed-by-mistake');
    });

    it('records a login block once, when it starts', async () => {
      loginAttempts.consumeLogin.mockRejectedValue(blocked(true));
      users.findByEmail.mockResolvedValue(user);

      await expect(
        service.login('admin@example.org', 'password', ip),
      ).rejects.toBeInstanceOf(TooManyRequestsError);

      expect(securityLog.record).toHaveBeenCalledTimes(1);
      expect(securityLog.record).toHaveBeenCalledWith({
        type: 'login.blocked',
        userId: 'user-1',
        ip,
        details: {
          scope: 'ip-email',
          retryAfterSeconds: 900,
          accountKnown: true,
        },
      });
    });

    it('does not record the attempts that are refused while a block is already in place', async () => {
      loginAttempts.consumeLogin.mockRejectedValue(blocked(false));

      await expect(
        service.login('admin@example.org', 'password', ip),
      ).rejects.toBeInstanceOf(TooManyRequestsError);

      expect(securityLog.record).not.toHaveBeenCalled();
      expect(users.findByEmail).not.toHaveBeenCalled();
    });

    it('records the reuse of a refresh token', async () => {
      refreshTokens.revoke.mockResolvedValue(false);

      await expect(
        service.refresh('old-refresh-token', ip),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(securityLog.record).toHaveBeenCalledWith({
        type: 'token.reuse_detected',
        userId: 'user-1',
        ip,
      });
    });

    it('records a logout, but not a logout of a token that was already finished', async () => {
      await service.logout('old-refresh-token', ip);
      expect(securityLog.record).toHaveBeenCalledWith({
        type: 'logout',
        userId: 'user-1',
        ip,
      });

      securityLog.record.mockClear();
      refreshTokens.revoke.mockResolvedValue(false);
      await service.logout('old-refresh-token', ip);
      expect(securityLog.record).not.toHaveBeenCalled();
    });

    it('records a password change', async () => {
      await changePassword('user-1', 'old-password', 'a-brand-new-password');

      expect(securityLog.record).toHaveBeenCalledWith({
        type: 'password.changed',
        userId: 'user-1',
        ip,
      });
    });

    it('records a wrong current password', async () => {
      passwords.verify.mockResolvedValue(false);

      await expect(
        changePassword('user-1', 'wrong', 'a-brand-new-password'),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(securityLog.record).toHaveBeenCalledWith({
        type: 'password.change_failed',
        userId: 'user-1',
        ip,
      });
      expect(securityLog.record).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: 'password.changed' }),
      );
    });

    it('records when password changes get blocked', async () => {
      loginAttempts.consumePasswordChange.mockRejectedValue(
        blocked(true, 'password-change'),
      );

      await expect(
        changePassword('user-1', 'old-password', 'a-brand-new-password'),
      ).rejects.toBeInstanceOf(TooManyRequestsError);

      expect(securityLog.record).toHaveBeenCalledWith({
        type: 'password.change_blocked',
        userId: 'user-1',
        ip,
        details: { retryAfterSeconds: 900 },
      });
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
    expect(await service.logout('old-refresh-token', '203.0.113.7')).toBe(true);
    expect(refreshTokens.revoke).toHaveBeenCalledWith('old-id', 'user-1');
    expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
  });
});
